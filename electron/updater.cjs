// Updates: a new release downloads by itself while the app is open, then installs on "Restart now" or when the app
// is closed. Everything that happens is written to logs\app.log ([update] lines), and nothing fails silently any more:
//
//  - A check or download that keeps failing (3 times in a row, or once for a damaged or blocked download) turns into
//    a visible "The update couldn't download" card with "Try again" and "Download it yourself" (the release page).
//  - A second, independent check reads the release's latest.yml straight from GitHub, so even when the updater's own
//    feed is blocked or throttled the app still knows a newer version exists and offers the manual download.
//  - The installer needs Windows' permission (the app is installed for all users). If that's declined, or antivirus
//    stops the installer, the app opens again on the old version: it notices (update-attempt.json says which version
//    it tried), says so, and offers to run the downloaded installer itself or to download it again.
//  - Checks every 5 minutes (and when the window comes back to the front after a while), backing off after errors, so a
//    busy network or GitHub's throttling can't block anyone for long.
const fs = require('node:fs');
const path = require('node:path');

const CHECK_EVERY = 5 * 60_000;
const ON_FOCUS_AFTER = 2 * 60_000;
const BACKOFF = [60_000, 3 * 60_000, 10 * 60_000, 30 * 60_000];
const FAILS_BEFORE_CARD = 3;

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
  if (/sha512 checksum mismatch|checksum/i.test(m)) return { kind: 'damaged', text: 'The download arrived damaged (often antivirus scanning or a proxy changing it).' };
  if (/EPERM|EACCES|EBUSY|operation not permitted|access is denied/i.test(m)) return { kind: 'blocked', text: 'Windows or antivirus blocked the downloaded installer.' };
  if (/ENOSPC|no space/i.test(m)) return { kind: 'disk', text: 'The disk is full.' };
  if (/\b429\b|rate limit|too many requests/i.test(m)) return { kind: 'throttled', text: 'GitHub asked the app to slow down. It will try again by itself.' };
  if (/\b40[34]\b/.test(m)) return { kind: 'feed', text: 'GitHub refused the update feed for now.' };
  if (/ENOTFOUND|EAI_AGAIN|ERR_NAME_NOT_RESOLVED/i.test(m)) return { kind: 'dns', text: 'This PC couldn’t look up github.com (DNS).' };
  if (/ETIMEDOUT|ECONNRESET|ECONNREFUSED|ERR_CONNECTION|ERR_TIMED_OUT|ERR_INTERNET_DISCONNECTED|net::/i.test(m)) return { kind: 'network', text: 'The connection to GitHub dropped.' };
  return { kind: 'other', text: m.slice(0, 160) || 'Unknown error.' };
}

function start({ app, ipcMain, shell, net, UPDATES, log, send, notify, getWin, beforeInstall }) {
  const RELEASES = `https://github.com/${UPDATES.owner}/${UPDATES.repo}/releases/latest`;
  const ATTEMPT = path.join(app.getPath('userData'), 'update-attempt.json');
  let status = { state: 'idle', version: null };
  const set = (s) => {
    status = { manualUrl: RELEASES, ...s };
    send(status);
  };
  ipcMain.on('update:ready-for-status', (e) => e.sender.send('update:status', status));
  ipcMain.handle('update:status', () => status);
  ipcMain.on('update:manual', () => {
    log('update', 'opened the release page for a manual download');
    void shell.openExternal(RELEASES);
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
  const busy = () => status.state === 'downloading' || status.state === 'ready' || status.state === 'installing';
  const next = (ms) => {
    clearTimeout(timer);
    timer = setTimeout(check, ms);
    timer.unref?.();
  };

  // The independent check: latest.yml straight from the release (one redirect, no feed parsing).
  async function latestFromGithub() {
    try {
      const r = await net.fetch(`https://github.com/${UPDATES.owner}/${UPDATES.repo}/releases/latest/download/latest.yml`, {
        cache: 'no-store',
      });
      if (!r.ok) return null;
      const m = /^version:\s*['"]?([0-9][^\s'"]*)/m.exec(await r.text());
      return m ? m[1] : null;
    } catch {
      return null;
    }
  }

  async function check(manual) {
    if (busy()) return next(CHECK_EVERY);
    lastCheck = Date.now();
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
  // Install now: Windows asks for permission (the app is installed for all users), then the installer runs with its
  // progress shown and the app opens again. If permission is declined the app opens again on this version and says so.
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
  // Fallback after a failed install: run the downloaded installer the ordinary way (its own window, Windows' own
  // permission prompt), or open the release page when that file is gone.
  ipcMain.handle('update:runInstaller', async () => {
    const f = (downloaded && downloaded.file) || (lastAttempt && lastAttempt.file);
    if (f && fs.existsSync(f)) {
      log('update', 'running the downloaded installer directly', { file: f });
      const err = await shell.openPath(f);
      if (!err) {
        beforeInstall();
        setTimeout(() => app.quit(), 1500);
        return true;
      }
      log('update', 'could not run the installer', err);
    }
    void shell.openExternal(RELEASES);
    return false;
  });

  app.on('browser-window-focus', () => {
    if (Date.now() - lastCheck > ON_FOCUS_AFTER && !busy()) void check(false);
  });
  if (lastAttempt && lastAttempt.to) {
    set({ state: 'failed', version: lastAttempt.to, reason: 'The update didn’t install last time. Windows may have asked for permission and it was declined, or antivirus stopped the installer.', kind: 'install', canRun: !!(lastAttempt.file && fs.existsSync(lastAttempt.file)) });
  }
  log('update', `checking ${UPDATES.owner}/${UPDATES.repo} (this is ${app.getVersion()})`);
  next(4_000);
  return { status: () => status };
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

module.exports = { start, newer, reasonOf };
