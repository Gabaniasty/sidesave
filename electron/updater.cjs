// Updates: a new release downloads by itself while the app is open, then installs on "Restart now" or when the app
// is closed. Everything that happens is written to logs/app.log ([update] lines), and nothing fails silently any more:
//
//  - A check or download that keeps failing (3 times in a row, or once for a damaged or blocked download) turns into
//    a visible "The update couldn't download" card with "Try again" and "Download it yourself" (the release page).
//  - A second, independent check reads the release's update file (latest.yml, latest-mac.yml or latest-linux.yml)
//    straight from GitHub, so even when the updater's own feed is blocked or throttled the app still knows a newer
//    version exists and offers the manual download.
//  - Windows: the installer needs Windows' permission (the app is installed for all users). If that's declined, or
//    antivirus stops the installer, the app opens again on the old version: it notices (update-attempt.json says which
//    version it tried), says so, and offers to run the downloaded installer itself or to download it again.
//  - macOS: updates install by themselves only in a copy signed with a Developer ID (macOS checks the new version is
//    signed by the same developer) that runs from a folder it can write to (Applications, not the disk image or a
//    quarantined Downloads copy). Any other copy is told when a new version is out and offered the download instead.
//  - Linux: the AppImage replaces itself; the .deb is installed with the system's own password prompt (pkexec). A copy
//    that is neither (an unpacked folder) is offered the download.
//  - Checks every 5 minutes (and when the window comes back to the front after a while), backing off after errors, so a
//    busy network or GitHub's throttling can't block anyone for long.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const CHECK_EVERY = 5 * 60_000;
const ON_FOCUS_AFTER = 2 * 60_000;
const BACKOFF = [60_000, 3 * 60_000, 10 * 60_000, 30 * 60_000];
const FAILS_BEFORE_CARD = 3;
const WIN = process.platform === 'win32';
const MAC = process.platform === 'darwin';
const LINUX = process.platform === 'linux';
/** The update file electron-builder publishes for this system (package.json build.publish). */
const FEED_FILE = WIN ? 'latest.yml' : MAC ? 'latest-mac.yml' : process.arch === 'arm64' ? 'latest-linux-arm64.yml' : 'latest-linux.yml';

/** a.b.c compare: 1 when a is newer. */
function newer(a, b) {
  const pa = String(a || '').replace(/^v/, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '').replace(/^v/, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1;
  return 0;
}

/** What went wrong, in a few plain words, from an electron-updater error. */
function reasonOf(err) {
  const m = String((err && (err.message || err.code)) || err || '');
  if (MAC && /code signature|did not pass validation|code failed to satisfy|SQRLCodeSignatureErrorDomain|not signed/i.test(m)) return { kind: 'signature', text: 'macOS refused to install the update because this copy of the app isn’t signed by its developer.' };
  if (MAC && /read-only|translocat|SQRLInstallerErrorDomain|move.*Applications/i.test(m)) return { kind: 'location', text: 'macOS can’t update the app where it is. Move GTA 6 Unlocks into your Applications folder first.' };
  if (/sha512 checksum mismatch|checksum/i.test(m)) return { kind: 'damaged', text: 'The download arrived damaged (often antivirus scanning or a proxy changing it).' };
  if (/EPERM|EACCES|EBUSY|operation not permitted|access is denied/i.test(m)) {
    return { kind: 'blocked', text: WIN ? 'Windows or antivirus blocked the downloaded installer.' : 'The app isn’t allowed to replace itself where it is (the folder is read-only or owned by another user).' };
  }
  if (/ENOSPC|no space/i.test(m)) return { kind: 'disk', text: 'The disk is full.' };
  if (/\b429\b|rate limit|too many requests/i.test(m)) return { kind: 'throttled', text: 'GitHub asked the app to slow down. It will try again by itself.' };
  if (/\b40[34]\b/.test(m)) return { kind: 'feed', text: 'GitHub refused the update feed for now.' };
  if (/ENOTFOUND|EAI_AGAIN|ERR_NAME_NOT_RESOLVED/i.test(m)) return { kind: 'dns', text: 'This computer couldn’t look up github.com (DNS).' };
  if (/ETIMEDOUT|ECONNRESET|ECONNREFUSED|ERR_CONNECTION|ERR_TIMED_OUT|ERR_INTERNET_DISCONNECTED|net::/i.test(m)) return { kind: 'network', text: 'The connection to GitHub dropped.' };
  if (LINUX && /pkexec|sudo|dpkg|authentication|not authorized/i.test(m)) return { kind: 'install', text: 'Installing the new .deb needs your password, and that prompt was cancelled or failed.' };
  return { kind: 'other', text: m.slice(0, 160) || 'Unknown error.' };
}

/**
 * macOS: why this copy can't install updates by itself (null when it can). Squirrel.Mac, which electron-updater uses,
 * only installs an update signed by the same developer as the running app, so an ad-hoc signed (unsigned) build
 * can never update itself; and it has to replace the app where it is, which fails on a disk image or a quarantined
 * copy macOS runs from a random read-only folder (App Translocation).
 */
function macBlocker(appPath, log) {
  if (!MAC || !appPath) return null;
  if (/\/AppTranslocation\//.test(appPath) || appPath.startsWith('/Volumes/')) {
    return { kind: 'location', text: 'This copy runs from the disk image or Downloads, where macOS won’t let it update itself. Drag GTA 6 Unlocks into your Applications folder and open it from there.' };
  }
  try {
    const r = spawnSync('/usr/bin/codesign', ['-dv', '--verbose=2', appPath], { encoding: 'utf8', timeout: 8000 });
    const out = `${r.stdout || ''}${r.stderr || ''}`;
    const devId = /Authority=Developer ID Application/.test(out) && !/Signature=adhoc/.test(out);
    log('update', `code signature: ${devId ? 'Developer ID' : /Signature=adhoc/.test(out) ? 'ad-hoc' : 'none or unknown'}`);
    if (!devId) {
      return { kind: 'manual', text: 'This copy of the app isn’t signed by Apple’s developer program, so macOS won’t let it update itself. Download the new version and drag it into Applications over this one; your saves and picks stay.' };
    }
  } catch (e) {
    log('update', 'could not read the code signature', String(e));
  }
  return null;
}

/** Linux: the AppImage and the .deb update themselves; anything else (an unpacked folder, a .tar.gz) can't. */
function linuxBlocker(process_) {
  if (!LINUX) return null;
  if (process_.env.APPIMAGE) return null;
  try {
    if (fs.readFileSync(path.join(process_.resourcesPath, 'package-type'), 'utf8').trim() === 'deb') return null;
  } catch {
    /* not a package */
  }
  return { kind: 'manual', text: 'This copy isn’t the AppImage or the .deb, so it can’t update itself. Download the new version from the release page.' };
}

function start({ app, ipcMain, shell, net, UPDATES, log, send, notify, getWin, beforeInstall, appPath }) {
  const RELEASES = `https://github.com/${UPDATES.owner}/${UPDATES.repo}/releases/latest`;
  // Where "Download it myself" goes: the release page, or on a Mac straight to the disk image for this CPU (its name
  // never changes: package.json build.mac.artifactName).
  const MANUAL = MAC ? `${RELEASES}/download/GTA6Unlocks-mac-${process.arch === 'arm64' ? 'arm64' : 'x64'}.dmg` : RELEASES;
  const ATTEMPT = path.join(app.getPath('userData'), 'update-attempt.json');
  // The page words the install step for this system (src/lib/updates.ts installWords).
  const PKG = LINUX ? (process.env.APPIMAGE ? 'appimage' : linuxBlocker(process) ? undefined : 'deb') : undefined;
  let status = { state: 'idle', version: null };
  const set = (s) => {
    status = { manualUrl: MANUAL, platform: process.platform, package: PKG, ...s };
    send(status);
  };
  ipcMain.on('update:ready-for-status', (e) => e.sender.send('update:status', status));
  ipcMain.handle('update:status', () => status);
  ipcMain.on('update:manual', () => {
    log('update', 'opened the download for a manual update', MANUAL);
    void shell.openExternal(MANUAL);
  });

  // Did the last install attempt work?
  let lastAttempt = null;
  try {
    lastAttempt = JSON.parse(fs.readFileSync(ATTEMPT, 'utf8'));
  } catch {
    /* none */
  }
  if (lastAttempt && lastAttempt.to) {
    if (newer(lastAttempt.to, app.getVersion()) > 0) {
      log('update', `install of ${lastAttempt.to} didn't happen: still on ${app.getVersion()}`, lastAttempt);
    } else {
      log('update', `updated from ${lastAttempt.from} to ${app.getVersion()}`);
      lastAttempt = null;
      try {
        fs.unlinkSync(ATTEMPT);
      } catch {
        /* gone */
      }
    }
  }
  const remember = (o) => {
    try {
      fs.writeFileSync(ATTEMPT, JSON.stringify({ from: app.getVersion(), at: new Date().toISOString(), ...o }));
    } catch {
      /* not remembered */
    }
  };

  if (!app.isPackaged || !UPDATES.owner) {
    log('update', 'updates off (not an installed build)');
    return { status: () => status };
  }

  // The independent check: this system's update file straight from the release (one redirect, no feed parsing).
  async function latestFromGithub() {
    try {
      const r = await net.fetch(`https://github.com/${UPDATES.owner}/${UPDATES.repo}/releases/latest/download/${FEED_FILE}`, {
        cache: 'no-store',
      });
      if (!r.ok) return null;
      const m = /^version:\s*['"]?([0-9][^\s'"]*)/m.exec(await r.text());
      return m ? m[1] : null;
    } catch {
      return null;
    }
  }

  // A copy that can't install updates by itself (see macBlocker / linuxBlocker): it still checks, and when a newer
  // version is out it says so with the download (the "failed" card, kind "manual"), without downloading anything.
  const blocker = macBlocker(appPath, log) || linuxBlocker(process);
  if (blocker) {
    log('update', `manual updates only: ${blocker.kind}`);
    return startManual({ app, ipcMain, net, log, set, notify, getStatus: () => status, latestFromGithub, blocker, lastAttempt });
  }

  let autoUpdater;
  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch (e) {
    log('update', 'electron-updater missing', String(e));
    return { status: () => status };
  }
  autoUpdater.logger = {
    info: (m) => log('update', String(m)),
    warn: (m) => log('update', 'warn: ' + String(m)),
    error: (m) => log('update', 'error: ' + String(m)),
    debug: () => {},
  };
  autoUpdater.setFeedURL({ provider: UPDATES.provider, owner: UPDATES.owner, repo: UPDATES.repo });
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  let notes = [];
  let timer = null;
  let fails = 0;
  let lastCheck = 0;
  let downloaded = null; // { version, file }
  let manualFallback = null; // set when macOS refuses this copy's signature mid-session: from then on, manual only
  const busy = () => status.state === 'downloading' || status.state === 'ready' || status.state === 'installing';
  const next = (ms) => {
    clearTimeout(timer);
    timer = setTimeout(check, ms);
    timer.unref?.();
  };

  async function check(manual) {
    if (busy()) return next(CHECK_EVERY);
    lastCheck = Date.now();
    if (manualFallback) {
      const v = await latestFromGithub();
      if (v && newer(v, app.getVersion()) > 0) set({ state: 'failed', version: v, reason: manualFallback.text, kind: manualFallback.kind });
      return next(CHECK_EVERY);
    }
    if (manual) set({ ...status, state: 'checking' });
    try {
      await autoUpdater.checkForUpdates();
    } catch {
      /* reported through 'error' */
    }
    next(CHECK_EVERY);
  }

  autoUpdater.on('update-not-available', () => {
    fails = 0;
    if (!busy()) set({ state: 'latest', version: app.getVersion() });
  });
  autoUpdater.on('update-available', (i) => {
    fails = 0;
    notes = noteLines(i.releaseNotes);
    log('update', `found ${i.version}, downloading`);
    set({ state: 'downloading', version: i.version, percent: 0, notes });
    notify(`GTA 6 Unlocks ${i.version} is available`, 'Downloading it now. You can keep using the app.');
  });
  let lastPct = -1;
  autoUpdater.on('download-progress', (p) => {
    const pct = Math.round(p.percent);
    if (pct === lastPct) return;
    lastPct = pct;
    if (pct % 25 === 0) log('update', `download ${pct}% (${Math.round((p.bytesPerSecond || 0) / 1024)} KB/s)`);
    set({ state: 'downloading', version: status.version, percent: pct, notes, speed: p.bytesPerSecond || 0 });
  });
  autoUpdater.on('update-downloaded', (i) => {
    fails = 0;
    downloaded = { version: i.version, file: i.downloadedFile || null };
    log('update', `downloaded ${i.version}`, { file: downloaded.file });
    remember({ to: i.version, file: downloaded.file, how: 'pending' });
    const retry = !!(lastAttempt && lastAttempt.to === i.version);
    set({ state: 'ready', version: i.version, notes, retry });
    notify(`GTA 6 Unlocks ${i.version} is ready`, 'Restart the app to use it. Your saves and picks are kept.');
  });
  autoUpdater.on('error', async (err) => {
    fails++;
    const why = reasonOf(err);
    log('update', `failed (${fails} in a row): ${why.kind}`, String((err && err.stack) || err).slice(0, 1200));
    if (why.kind === 'signature' || why.kind === 'location') {
      // macOS won't take an update for this copy at all: stop downloading and offer the download instead.
      manualFallback = why;
      const v = (await latestFromGithub()) || status.version;
      if (v && newer(v, app.getVersion()) > 0) set({ state: 'failed', version: v, reason: why.text, kind: why.kind });
      return next(CHECK_EVERY);
    }
    if (status.state === 'ready') return; // a later check failing doesn't undo a finished download
    const hard = why.kind === 'damaged' || why.kind === 'blocked' || why.kind === 'disk';
    if (hard || fails >= FAILS_BEFORE_CARD) {
      const v = (await latestFromGithub()) || status.version;
      if (v && newer(v, app.getVersion()) > 0) {
        log('update', `newer version ${v} exists but the update can't get through; showing the manual option`);
        set({ state: 'failed', version: v, reason: why.text, kind: why.kind });
      } else if (!busy()) {
        set({ state: 'idle', version: null });
      }
    } else if (!busy()) {
      set({ state: 'idle', version: null });
    }
    next(BACKOFF[Math.min(fails - 1, BACKOFF.length - 1)]);
  });

  ipcMain.on('update:check', () => void check(true));
  ipcMain.on('update:retry', () => {
    fails = 0;
    log('update', 'retry asked by the user');
    set({ state: 'checking', version: status.version });
    void check(true);
  });
  // Install now. Windows asks for permission (the app is installed for all users), then the installer runs with its
  // progress shown and the app opens again; if permission is declined the app opens again on this version and says
  // so. macOS swaps the app in place and opens it again. Linux: the AppImage replaces itself; the .deb asks for the
  // password (pkexec) to install.
  ipcMain.on('update:restart', () => {
    if (status.state !== 'ready') return;
    log('update', `installing ${status.version} now (asked by the user)`);
    remember({ to: status.version, file: downloaded && downloaded.file, how: 'restart' });
    set({ ...status, state: 'installing' });
    beforeInstall();
    setImmediate(() => {
      try {
        autoUpdater.quitAndInstall(false, true);
      } catch (e) {
        log('update', 'quitAndInstall threw', String(e));
      }
    });
  });
  // Fallback after a failed install: run the downloaded installer the ordinary way (Windows: its own window and
  // permission prompt; Linux .deb: the system's software installer), or open the download when there's nothing to run.
  ipcMain.handle('update:runInstaller', async () => {
    const f = (downloaded && downloaded.file) || (lastAttempt && lastAttempt.file);
    const runnable = f && (WIN || /\.deb$/i.test(f));
    if (runnable && fs.existsSync(f)) {
      log('update', 'running the downloaded installer directly', { file: f });
      const err = await shell.openPath(f);
      if (!err) {
        if (WIN) {
          beforeInstall();
          setTimeout(() => app.quit(), 1500);
        }
        return true;
      }
      log('update', 'could not run the installer', err);
    }
    void shell.openExternal(MANUAL);
    return false;
  });

  app.on('browser-window-focus', () => {
    if (Date.now() - lastCheck > ON_FOCUS_AFTER && !busy()) void check(false);
  });
  if (lastAttempt && lastAttempt.to) {
    const reason = WIN
      ? 'The update didn’t install last time. Windows may have asked for permission and it was declined, or antivirus stopped the installer.'
      : MAC
        ? 'The update didn’t install last time. Download the new version and drag it into Applications over this one.'
        : 'The update didn’t install last time (the password prompt may have been cancelled, or the AppImage’s folder is read-only).';
    const canRun = !!(lastAttempt.file && (WIN || /\.deb$/i.test(lastAttempt.file)) && fs.existsSync(lastAttempt.file));
    set({ state: 'failed', version: lastAttempt.to, reason, kind: 'install', canRun });
  }
  log('update', `checking ${UPDATES.owner}/${UPDATES.repo} (this is ${app.getVersion()})`);
  next(4_000);
  return { status: () => status };
}

/** Manual-only updates: check the release's update file, and offer the download when a newer version is out. */
function startManual({ app, ipcMain, log, set, notify, getStatus, latestFromGithub, blocker, lastAttempt }) {
  let timer = null;
  let told = null;
  let lastCheck = 0;
  const next = (ms) => {
    clearTimeout(timer);
    timer = setTimeout(check, ms);
    timer.unref?.();
  };
  async function check(manual) {
    lastCheck = Date.now();
    if (manual) set({ ...getStatus(), state: 'checking' });
    const v = await latestFromGithub();
    if (v && newer(v, app.getVersion()) > 0) {
      set({ state: 'failed', version: v, reason: blocker.text, kind: blocker.kind });
      if (told !== v) {
        told = v;
        log('update', `${v} is out; this copy updates by hand (${blocker.kind})`);
        notify(`GTA 6 Unlocks ${v} is available`, 'Download the new version to update.');
      }
    } else if (v) {
      set({ state: 'latest', version: app.getVersion() });
    } else if (manual) {
      set({ state: 'idle', version: null });
    }
    next(CHECK_EVERY);
  }
  ipcMain.on('update:check', () => void check(true));
  ipcMain.on('update:retry', () => void check(true));
  ipcMain.on('update:restart', () => {});
  ipcMain.handle('update:runInstaller', () => false);
  app.on('browser-window-focus', () => {
    if (Date.now() - lastCheck > ON_FOCUS_AFTER) void check(false);
  });
  if (lastAttempt) log('update', 'an earlier install attempt is on record', lastAttempt);
  next(4_000);
  return { status: getStatus };
}

/** GitHub release notes arrive as HTML; the card shows them as plain lines. */
function noteLines(n) {
  const text = Array.isArray(n) ? n.map((x) => x.note || '').join('\n') : String(n || '');
  return text
    .replace(/<\/(li|p|h\d)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .split('\n')
    .map((l) => l.replace(/^\s*[-*•]\s*/, '').trim())
    .filter(Boolean)
    .slice(0, 8);
}

module.exports = { start, newer, reasonOf, FEED_FILE };
