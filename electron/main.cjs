// GTA 6 Unlocks desktop shell (formerly Sidesave): starts the save engine hidden in the background, opens the app in
// its own frameless window,
// and stops the engine when the window closes. The engine serves the app and its API on 127.0.0.1 only,
// on a random port, and only answers requests that carry this session's token.
const { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, net: electronNet, Notification, screen, shell } = require('electron');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const UPDATES = require('./updates.cjs');
const applog = require('./applog.cjs');
const updater = require('./updater.cjs');
const netcheck = require('./netcheck.cjs');
const diag = require('./diag.cjs');

const APP_NAME = 'GTA 6 Unlocks';
// The app's settings folder stays %APPDATA%\Sidesave from before the rename, so picks, teleport spots, the map and the
// theme carry over. (Saves, backups, the PS5 pairing and the GarlicSaves sign-in are the engine's, in
// %LOCALAPPDATA%\SaveGarage, and never depended on the app's name.)
app.setPath('userData', path.join(app.getPath('appData'), 'Sidesave'));
// Windows shows notifications only for an app that names itself like its Start-menu shortcut (the installer's appId).
if (process.platform === 'win32') app.setAppUserModelId('app.sidesave.desktop');
const MAC = process.platform === 'darwin';
const LINUX = process.platform === 'linux';

// The environment for programs the app starts (the engine, curl, pkexec, osascript). Inside an AppImage, AppRun puts
// the image's own folders first in PATH and LD_LIBRARY_PATH; system programs started with those can load the wrong
// libraries, so they are taken out again. Elsewhere it's the app's own environment, unchanged.
function childEnv(extra) {
  const env = { ...process.env, ...extra };
  const dir = LINUX && process.env.APPDIR;
  if (dir) {
    for (const k of ['LD_LIBRARY_PATH', 'PATH']) {
      if (!env[k]) continue;
      const kept = env[k].split(':').filter((p) => p && !p.startsWith(dir));
      if (kept.length) env[k] = kept.join(':');
      else delete env[k];
    }
    if (!env.PATH) env.PATH = '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin';
  }
  return env;
}

// macOS keeps a menu bar for every app: the usual app and Edit menus (so Cmd+C / Cmd+V / Cmd+Q work), without the
// default View menu, whose zoom shortcuts would undo the window's own fit-to-size zoom (fitZoom below).
if (MAC) {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: 'appMenu' },
      { role: 'editMenu' },
      { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }, { role: 'close' }, { type: 'separator' }, { role: 'togglefullscreen' }, { role: 'front' }] },
    ]),
  );
}

// The theme (0.5.1): the player's choice, System, Light or Dark (kept in theme.json, sent by the page from the profile
// menu). Electron's own theme follows it (nativeTheme.themeSource), so with "System" the page's prefers-color-scheme
// is the computer's, and with Light or Dark the window, its menus and dialogs match the choice. The window's ground
// and the loading screen use it too, so a launch in dark never flashes white. (0.4.x kept {theme: 'light'|'dark'} here.)
const THEME_FILE = path.join(app.getPath('userData'), 'theme.json');
const PREFS = ['system', 'light', 'dark'];
function themePref() {
  try {
    const t = JSON.parse(fs.readFileSync(THEME_FILE, 'utf8'));
    if (PREFS.includes(t.pref)) return t.pref;
  } catch {
    /* no choice yet */
  }
  return 'system';
}
nativeTheme.themeSource = themePref();
/** The theme on screen right now: the choice, or the computer's with "System". */
const savedTheme = () => (nativeTheme.shouldUseDarkColors ? 'dark' : 'light');
// The window's ground in each theme (behind the page while it loads), and the window's own minimise / maximise /
// close buttons, drawn by Windows over the app's top bar. Their background is see-through, so they sit on whatever
// the app shows there (the bar, or the intro's full-window artwork); only the symbols follow the theme.
const CHROME = {
  dark: { color: '#0c111d', symbolColor: '#f5f5f6' },
  light: { color: '#f2f4f7', symbolColor: '#101828' },
};
const overlay = (symbols) => ({ color: '#00000000', symbolColor: CHROME[symbols].symbolColor, height: 44 });
function setOverlay(symbols) {
  if (!win || win.isDestroyed()) return;
  try {
    win.setTitleBarOverlay(overlay(symbols));
  } catch {
    /* no overlay on this system */
  }
}
// The page asks for light symbols while something dark fills the whole window (the intro), whatever the theme.
ipcMain.on('app:overlay', (_e, symbols) => {
  if (symbols === 'light') setOverlay('dark');
  else if (symbols === 'theme') setOverlay(savedTheme());
});
ipcMain.on('app:themePref', (e) => {
  e.returnValue = themePref();
});
ipcMain.on('app:theme', (_e, pref) => {
  if (!PREFS.includes(pref)) return;
  try {
    fs.mkdirSync(path.dirname(THEME_FILE), { recursive: true });
    fs.writeFileSync(THEME_FILE, JSON.stringify({ pref }));
  } catch {
    /* used until the app closes */
  }
  nativeTheme.themeSource = pref;
  applog.log('theme', `theme: ${pref} (${savedTheme()})`);
});
// The choice changed, or the computer switched with "System": the window's ground and buttons follow.
nativeTheme.on('updated', () => {
  if (!win || win.isDestroyed()) return;
  const t = savedTheme();
  win.setBackgroundColor(CHROME[t].color);
  setOverlay(t);
});

// The app's own window buttons (the page draws them in its top bar; the window is frameless). Minimise, toggle
// maximise/restore, and close. The page also asks whether the window is maximised (to show the right icon) and is
// told whenever that changes, so a double-click or a drag-to-top keeps the button in step.
ipcMain.on('win:minimize', () => {
  if (win && !win.isDestroyed()) win.minimize();
});
ipcMain.on('win:toggleMax', () => {
  if (win && !win.isDestroyed()) (win.isMaximized() ? win.unmaximize() : win.maximize());
});
ipcMain.on('win:close', () => {
  if (win && !win.isDestroyed()) win.close();
});
ipcMain.handle('win:isMax', () => !!win && !win.isDestroyed() && win.isMaximized());

// The engine's output goes to a log next to the app's settings, for troubleshooting:
// %APPDATA%\Sidesave\logs\engine.log (the previous run's is kept as engine.old.log). On a Mac that's
// ~/Library/Application Support/Sidesave/logs, on Linux ~/.config/Sidesave/logs.
const LOG_DIR = path.join(app.getPath('userData'), 'logs');
const LOG = path.join(LOG_DIR, 'engine.log');
applog.init(LOG_DIR, `${APP_NAME} ${app.getVersion()} on ${os.type()} ${os.release()} ${os.arch()}${app.isPackaged ? '' : ' (dev)'}`);
process.on('uncaughtException', (e) => applog.log('main', 'uncaught exception', String((e && e.stack) || e)));
process.on('unhandledRejection', (e) => applog.log('main', 'unhandled rejection', String((e && e.stack) || e)));
function openLog() {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  try {
    fs.renameSync(LOG, path.join(LOG_DIR, 'engine.old.log'));
  } catch {
    /* first run */
  }
  const out = fs.createWriteStream(LOG, { flags: 'a' });
  out.write(`${APP_NAME} ${app.getVersion()} · ${new Date().toISOString()}\n`);
  return out;
}

// ---------------------------------------------------------------- updates (electron/updater.cjs)
let updates = null;
function startUpdater() {
  updates = updater.start({
    app,
    ipcMain,
    shell,
    net: electronNet,
    UPDATES,
    log: applog.log,
    send: (s) => {
      if (win && !win.isDestroyed()) win.webContents.send('update:status', s);
    },
    notify,
    appPath: APP_BUNDLE,
    getWin: () => win,
    beforeInstall: () => {
      quitting = true;
      stopEngine();
    },
  });
}
function notify(title, body) {
  if (!win || win.isDestroyed() || win.isFocused() || !Notification.isSupported()) return;
  const n = new Notification({ title, body, silent: true });
  n.on('click', () => {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });
  n.show();
}
ipcMain.handle('app:version', () => app.getVersion());

// The engine log (electron pipes the engine's output to it) feeds the in-app Logs console and the support copy, so a
// user who hits an error can read what happened and send it. The file stays open for append while the engine runs; a
// plain read of it alongside that is fine. Only the tail is returned, so a long session doesn't flood the window.
function readLogTail(p, cap) {
  try {
    const b = fs.readFileSync(p);
    if (b.length <= cap) return b.toString('utf8');
    return `…(${b.length - cap} earlier bytes trimmed)…\n` + b.subarray(b.length - cap).toString('utf8');
  } catch {
    return '';
  }
}
const OLD_LOG = () => path.join(LOG_DIR, 'engine.old.log');
ipcMain.handle('log:read', () => ({
  appVersion: app.getVersion(),
  dir: LOG_DIR,
  platform: `${os.type()} ${os.release()} ${os.arch()}`,
  current: readLogTail(LOG, 400 * 1024),
  previous: readLogTail(OLD_LOG(), 400 * 1024),
}));
// Where the engine keeps every copy of the saves and its backups: the engine's own rule (app.py, DATA). The "My saves"
// screen shows it and opens it, so a player never has to wonder where their saves went when a send-back stops.
function savesDir() {
  const base =
    process.platform === 'win32'
      ? process.env.LOCALAPPDATA || os.homedir()
      : MAC
        ? path.join(os.homedir(), 'Library', 'Application Support')
        : process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
  return path.join(base, 'SaveGarage');
}
ipcMain.handle('saves:folder', () => savesDir());
// The profile in the top bar shows this computer's name.
ipcMain.handle('app:host', () => os.hostname());
ipcMain.on('saves:open', () => {
  const dir = savesDir();
  const consoles = path.join(dir, 'consoles');
  void shell.openPath(fs.existsSync(consoles) ? consoles : dir);
});
ipcMain.on('log:open', () => {
  void shell.openPath(LOG_DIR);
});
ipcMain.handle('log:save', async () => {
  const r = await dialog.showSaveDialog(win, {
    title: `Save ${APP_NAME} log`,
    defaultPath: path.join(app.getPath('desktop'), `gta6unlocks-log-${app.getVersion()}.txt`),
    filters: [{ name: 'Text file', extensions: ['txt'] }],
  });
  if (r.canceled || !r.filePath) return null;
  const body = [
    `${APP_NAME} ${app.getVersion()} · ${new Date().toISOString()}`,
    `${os.type()} ${os.release()} ${os.arch()}`,
    '',
    '=== this run (engine.log) ===',
    readLogTail(LOG, 4 * 1024 * 1024),
    '',
    '=== previous run (engine.old.log) ===',
    readLogTail(OLD_LOG(), 4 * 1024 * 1024),
  ].join('\n');
  fs.writeFileSync(r.filePath, body, 'utf8');
  return r.filePath;
});
// Called by the app the moment a task fails: it writes a dated snapshot of this run's log, with what failed, under
// logs\errors, so there is always a precise record on the PC for a user to send — no copying needed. Returns the path.
ipcMain.handle('log:saveError', (_e, info) => {
  try {
    const dir = path.join(LOG_DIR, 'errors');
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = path.join(dir, `error-${stamp}.txt`);
    const head = [
      `${APP_NAME} ${app.getVersion()} · ${new Date().toISOString()}`,
      `${os.type()} ${os.release()} ${os.arch()}`,
      info && info.kind ? `Task: ${info.kind}` : '',
      info && info.stage ? `Stage: ${info.stage}` : '',
      info && info.code ? `Error code: ${info.code}` : '',
      info && info.message ? `Shown to the user: ${info.message}` : '',
      '',
      '=== engine.log (this run) ===',
      readLogTail(LOG, 2 * 1024 * 1024),
    ]
      .filter((l) => l !== '')
      .join('\n');
    fs.writeFileSync(file, head, 'utf8');
    return file;
  } catch {
    return null;
  }
});
// Called by the app every time a save edit is applied (written into the spare copy) or the originals are put back —
// whether it worked or failed. It writes a dated, human-readable receipt under logs\edits: exactly what the user
// changed, whether it was written, the exact request sent to the engine (item/model hashes and values only, never any
// account data), and this run's engine log. Always on, so there is a precise record on the PC to send when something
// looks wrong in-game later. Returns the path.
ipcMain.handle('log:saveEdit', (_e, info) => {
  try {
    const dir = path.join(LOG_DIR, 'edits');
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const file = path.join(dir, `edit-${stamp}.txt`);
    const i = info || {};
    const changes = Array.isArray(i.changes) ? i.changes : [];
    const changeLines = changes.length
      ? changes.map((c) => `  · [${c.group || '—'}] ${c.label || ''}${c.value ? `: ${c.value}` : ''}`)
      : ['  (no individual changes listed)'];
    const result =
      i.status === 'error' ? 'FAILED — nothing was written to the save' : i.status === 'done' ? 'saved into the spare copy' : i.status || 'unknown';
    const head = [
      `${APP_NAME} ${app.getVersion()} · ${new Date().toISOString()}`,
      `${os.type()} ${os.release()} ${os.arch()}`,
      i.kind === 'restore' ? 'Action: put the original saves back' : 'Action: apply changes to the save',
      i.save || i.file ? `Save: ${i.save || ''}${i.file ? ` (${i.file})` : ''}`.trim() : '',
      `Result: ${result}`,
      i.code ? `Error code: ${i.code}` : '',
      i.message ? `Shown to the user: ${i.message}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    const body = [
      head,
      '=== changes applied ===\n' + changeLines.join('\n'),
      '=== exact request sent to the engine (no account data) ===\n' + (i.payload ? JSON.stringify(i.payload, null, 2) : '(none)'),
      '=== engine.log (this run) ===\n' + readLogTail(LOG, 2 * 1024 * 1024),
    ].join('\n\n');
    fs.writeFileSync(file, body, 'utf8');
    return file;
  } catch {
    return null;
  }
});

// ---------------------------------------------------------------- connection check, fix, support report
function engineGet(p) {
  return new Promise((resolve) => {
    if (!engineUrl) return resolve(null);
    const req = http.get(`${engineUrl}${p}`, { headers: { 'X-SaveGarage-Token': engineToken }, timeout: 4000 }, (res) => {
      let body = '';
      res.on('data', (d) => (body += d));
      res.on('end', () => {
        try {
          resolve(JSON.parse(body));
        } catch {
          resolve(null);
        }
      });
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
  });
}
let lastNet = null;
function systemProxy() {
  const v = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy || '';
  return v && !v.includes('://') ? `http://${v}` : v;
}
async function runNetCheck() {
  // The engine's own proxy setting (config.json "proxy", else Windows' proxy) is what curl uses there; the check
  // reads Windows' proxy the same way.
  lastNet = await netcheck.check({ exe: ENGINE_EXE, proxy: systemProxy(), log: applog.log, env: childEnv(), appPath: APP_BUNDLE });
  return lastNet;
}
ipcMain.handle('net:check', () => runNetCheck());
ipcMain.handle('net:fix', async () => {
  const r = await netcheck.fix({ exe: ENGINE_EXE, workDir: path.join(app.getPath('userData'), 'fix'), log: applog.log, env: childEnv(), appPath: APP_BUNDLE });
  return { ...r, check: await runNetCheck() };
});
async function buildReport() {
  return diag.build({
    app,
    engineState: () => engineGet('/api/state'),
    netCheck: () => runNetCheck(),
    logDir: LOG_DIR,
    engineLog: LOG,
    engineOldLog: path.join(LOG_DIR, 'engine.old.log'),
    updateStatus: updates && updates.status(),
    installDir: MAC ? APP_BUNDLE : path.dirname(process.execPath),
    engineExe: ENGINE_EXE,
  });
}
// "Save a report for support": one text file (to the Desktop by default) that says what probably went wrong.
ipcMain.handle('report:save', async () => {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const r = await dialog.showSaveDialog(win, {
    title: 'Save a report for support',
    defaultPath: path.join(app.getPath('desktop'), `GTA6Unlocks-report-${stamp}.txt`),
    filters: [{ name: 'Text file', extensions: ['txt'] }],
  });
  if (r.canceled || !r.filePath) return null;
  const text = await buildReport();
  fs.writeFileSync(r.filePath, text, 'utf8');
  applog.log('report', 'saved a support report', { file: r.filePath });
  shell.showItemInFolder(r.filePath);
  return r.filePath;
});
// The findings alone, for the Help page ("What probably went wrong").
ipcMain.handle('report:findings', async () => {
  const text = await buildReport();
  const a = text.indexOf('=== What probably went wrong ===');
  const b = text.indexOf('=== This PC ===');
  return text.slice(a + 33, b).trim().split('\n').map((l) => l.replace(/^\d+\.\s*/, '')).filter(Boolean);
});
// The page reports its own events here (watchdog steps, errors in the page), so they land in app.log too.
let pageLogs = 0;
setInterval(() => (pageLogs = 0), 60_000).unref();
ipcMain.on('log:app', (_e, area, msg, data) => {
  if (++pageLogs > 120) return;
  applog.log(`page:${String(area).slice(0, 20)}`, String(msg).slice(0, 500), data);
});
ipcMain.on('log:openFile', (_e, which) => {
  const f = which === 'app' ? applog.path() : LOG;
  if (f) shell.showItemInFolder(f);
});

const ENGINE_BIN = process.platform === 'win32' ? 'SidesaveEngine.exe' : 'SidesaveEngine';
// From a checkout (npm run app) it's the engine scripts/build-engine.* made: build/engine on Windows and Linux,
// build/engine-<x64|arm64> on a Mac (one per CPU, see scripts/build-engine.sh).
const ENGINE_EXE = app.isPackaged
  ? path.join(process.resourcesPath, 'engine', ENGINE_BIN)
  : path.join(__dirname, '..', 'build', MAC ? `engine-${process.arch}` : 'engine', 'SidesaveEngine', ENGINE_BIN);
// On a Mac: the .app folder this copy runs from (…/GTA 6 Unlocks.app), for the firewall check and the updater.
const APP_BUNDLE = MAC ? path.resolve(process.execPath, '..', '..', '..') : null;

let engine = null;
let win = null;
let quitting = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(() => {
    startUpdater();
    return start();
  });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.unref();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

// The page's settings (theme, the passed connection check, the intro, picks kept across a restart) live in the
// browser storage of http://127.0.0.1:<port>, and that storage belongs to the port. A new random port every launch
// meant all of it was forgotten each time, so the engine keeps one port: the last one used, else a fixed default,
// and only if both are taken a free one (remembered for next time).
const DEFAULT_PORT = 47613;
const PORT_FILE = () => path.join(app.getPath('userData'), 'engine-port.json');

function portFree(port) {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.unref();
    s.once('error', () => resolve(false));
    s.listen(port, '127.0.0.1', () => s.close(() => resolve(true)));
  });
}

async function stablePort() {
  let saved = null;
  try {
    saved = JSON.parse(fs.readFileSync(PORT_FILE(), 'utf8')).port;
  } catch {
    /* first start */
  }
  for (const p of [saved, DEFAULT_PORT]) {
    if (Number.isInteger(p) && p > 1024 && p < 65536 && (await portFree(p))) return rememberPort(p);
  }
  return rememberPort(await freePort());
}

function rememberPort(port) {
  try {
    fs.writeFileSync(PORT_FILE(), JSON.stringify({ port }));
  } catch {
    /* used for this launch only */
  }
  return port;
}

function ping(port, token) {
  return new Promise((resolve) => {
    const req = http.get(
      { host: '127.0.0.1', port, path: '/api/state', headers: { 'X-SaveGarage-Token': token }, timeout: 1500 },
      (res) => {
        res.resume();
        resolve(res.statusCode === 200);
      },
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitReady(port, token, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (engine && engine.exitCode !== null) return false;
    if (await ping(port, token)) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

// The app's display face (Archivo, SIL OFL 1.1, electron/archivo.woff2), so the loading screen's name is set
// exactly like the app's own. Read once into a data URL: the screen is a data: page and can't load files.
let FONT = '';
try {
  FONT = `data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, 'archivo.woff2')).toString('base64')}`;
} catch {
  /* no font file: the name falls back to Segoe UI */
}

// The window's first screen while the engine starts, in the theme the player picked: the name rising in letter by
// letter, a pink-to-sun light sweeping a thin line under it, and what is happening right now (setLoading() updates the
// line). It looks the same as the app's own boot screen (src/components/Boot.tsx), and leaveLoading() plays its exit
// before the app is loaded, so the hand-over is one smooth movement. The whole screen drags the window.
function loadingPage(theme) {
  const d = theme === 'dark';
  const [bg, fg, mute, glow, track] = d
    ? ['#0c111d', '#f5f5f6', '#94969c', 'rgba(82,139,255,.16)', 'rgba(255,255,255,.06)']
    : ['#f2f4f7', '#101828', '#475467', 'rgba(21,94,239,.08)', 'rgba(16,24,40,.08)'];
  const accent = d ? '#ff6b9a' : '#d42a62';
  const sun = d ? '#ffb088' : '#e2763f';
  const letters = [...'GTA 6 UNLOCKS']
    .map((c, i) => `<span${c === '6' ? ' class="six"' : ''} style="animation-delay:${0.15 + i * 0.035}s">${c === ' ' ? '&nbsp;' : c}</span>`)
    .join('');
  return `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><html><head><meta charset="utf-8"><title>${APP_NAME}</title>
<style>
${FONT ? `@font-face{font-family:Archivo;src:url(${FONT}) format("woff2");font-weight:100 900;font-stretch:62% 125%;font-display:block}` : ''}
html,body{height:100%;margin:0}
body{display:grid;place-items:center;background:${bg};color:${fg};font:13px "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;-webkit-font-smoothing:antialiased;overflow:hidden;user-select:none;-webkit-app-region:drag}
.orb{position:fixed;width:70vmax;height:70vmax;border-radius:50%;background:radial-gradient(circle,${glow},transparent 62%);filter:blur(10px);animation:float 9s ease-in-out infinite alternate;transition:opacity .5s ease}
.orb.a{left:-25vmax;top:-30vmax}.orb.b{right:-30vmax;bottom:-35vmax;animation-duration:11s;animation-direction:alternate-reverse;opacity:.75}
main{position:relative;display:flex;flex-direction:column;align-items:center;gap:28px;transition:opacity .4s ease,transform .4s ease,filter .4s ease}
h1{margin:0;font:850 32px/1 Archivo,"Segoe UI Black","Segoe UI",sans-serif;font-stretch:125%;letter-spacing:-.03em;display:flex}
h1 span{opacity:0;transform:translateY(10px);filter:blur(6px);animation:letter .6s cubic-bezier(.2,.7,.2,1) forwards}
h1 .six{color:${accent}}
.bar{position:relative;width:220px;height:3px;border-radius:3px;background:${track};overflow:hidden;opacity:0;transform:scaleX(.6);animation:grow .6s .5s cubic-bezier(.2,.7,.2,1) forwards}
.bar i{position:absolute;top:0;bottom:0;width:38%;border-radius:3px;background:linear-gradient(90deg,transparent,${accent},${sun},transparent);box-shadow:0 0 14px ${accent};animation:sweep 1.3s cubic-bezier(.6,0,.3,1) infinite}
.bar b{position:absolute;inset:0;width:0;border-radius:3px;background:${accent};box-shadow:0 0 14px ${accent};transition:width .35s cubic-bezier(.4,0,.2,1)}
#status{color:${mute};min-height:20px;text-align:center;max-width:380px;line-height:1.5;opacity:0;animation:fade .6s .7s forwards}
small{position:fixed;bottom:24px;color:${mute};opacity:0;font-size:11.5px;animation:fade .6s .9s forwards;transition:opacity .3s}
.winctl{position:fixed;top:0;right:0;display:flex;-webkit-app-region:no-drag;z-index:10}
.winctl button{width:46px;height:40px;border:0;background:transparent;color:${mute};font:12px "Segoe UI",system-ui,sans-serif;cursor:pointer;display:grid;place-items:center;line-height:1}
.winctl button:hover{background:${track};color:${fg}}
.winctl button.x:hover{background:#e81123;color:#fff}
body.out main{opacity:0;transform:translateY(-10px);filter:blur(6px)}
body.out .bar b{width:100%}
body.out small{opacity:0!important}
body.out .orb{opacity:0!important}
@keyframes letter{to{opacity:1;transform:none;filter:none}}
@keyframes grow{to{opacity:1;transform:none}}
@keyframes fade{to{opacity:.85}}
@keyframes sweep{from{left:-40%}to{left:100%}}
@keyframes float{from{transform:translate3d(0,0,0) scale(1)}to{transform:translate3d(6vmax,4vmax,0) scale(1.12)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;opacity:1!important;transform:none!important;filter:none!important}}
</style></head><body><div class="winctl"><button title="Minimise" onclick="window.sidesave&&window.sidesave.win&&window.sidesave.win.minimize()">&#x2013;</button><button class="x" title="Close" onclick="window.sidesave&&window.sidesave.win&&window.sidesave.win.close()">&#x2715;</button></div><div class="orb a"></div><div class="orb b"></div><main>
<h1 aria-label="${APP_NAME}">${letters}</h1><div class="bar"><i></i><b></b></div><div id="status" role="status">Opening…</div>
</main><small>Edits a spare copy of your GTA VI story save · by JTA2K</small></body></html>`)}`;
}

/** Plays the loading screen's exit (the line fills, the name lifts away) and waits for it, before the app loads. */
async function leaveLoading() {
  if (!win || win.isDestroyed() || !win.webContents.getURL().startsWith('data:')) return;
  await win.webContents
    .executeJavaScript(`(() => { const b = document.querySelector('.bar b'); if (b) b.style.width = '100%'; setTimeout(() => document.body.classList.add('out'), 300); })()`)
    .catch(() => {});
  await new Promise((r) => setTimeout(r, 720));
}

/** Change the loading screen's line (the phase that's starting). Ignored once the app itself has loaded. */
function setLoading(text) {
  if (!win || win.isDestroyed()) return;
  const url = win.webContents.getURL();
  if (!url.startsWith('data:')) return;
  win.webContents.executeJavaScript(`(() => { const s = document.getElementById('status'); if (s) s.textContent = ${JSON.stringify(text)}; })()`).catch(() => {});
}

// The layout is designed for a 1280 x 800 view. Window sizes are in Windows' scaled pixels, so on a laptop at 150-175 %
// display scaling (a 1920 x 1080 screen is only ~1100 x 620 of them) a fixed-size window didn't fit and everything
// looked zoomed in. Instead the window opens at a size that fits the screen it's on, and the page is scaled to fit
// the window whenever it changes (resize, maximise, full screen, snap, moving to another monitor, scaling changed).
const DESIGN_W = 1280;
const DESIGN_H = 800;
const MIN_ZOOM = 0.55;
// Big windows (a maximised 1080p screen at 100 % scaling, 1440p, 4K) scale up a little too, so the app keeps its
// proportions instead of sitting small in an empty frame.
const MAX_ZOOM = 1.25;

function startBounds() {
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const width = Math.round(Math.min(DESIGN_W, area.width * 0.9));
  const height = Math.round(Math.min(DESIGN_H + 40, area.height * 0.9));
  return { width, height, x: Math.round(area.x + (area.width - width) / 2), y: Math.round(area.y + (area.height - height) / 2) };
}

let lastZoom = 0;
function fitZoom() {
  if (!win || win.isDestroyed()) return;
  const [w, h] = win.getContentSize();
  if (!w || !h) return;
  const z = Math.round(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, w / DESIGN_W, h / DESIGN_H)) * 100) / 100;
  win.webContents.setZoomFactor(z);
  if (z !== lastZoom) {
    lastZoom = z;
    const d = screen.getDisplayMatching(win.getBounds());
    applog.log('window', `content ${w}x${h} at ${Math.round(d.scaleFactor * 100)} % scaling: page zoom ${z}`);
  }
}

let fitTimer = null;
function fitSoon() {
  clearTimeout(fitTimer);
  fitTimer = setTimeout(fitZoom, 60);
}

async function start() {
  const theme = savedTheme();
  win = new BrowserWindow({
    ...startBounds(),
    // At the smallest zoom (0.55) this is still the full 1280 x 800 layout, and it fits a 1280 x 720 laptop at 150 %.
    minWidth: 704,
    minHeight: 440,
    title: APP_NAME,
    backgroundColor: CHROME[theme].color,
    // Fully frameless: the app draws its own window buttons (minimise / maximise / close) in the top bar, so they're
    // always clickable at any size — the old native overlay could sit under the launcher's drag strip and go dead.
    frame: false,
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      // Let the app's background music start on launch without a click (the app has a visible mute button).
      autoplayPolicy: 'no-user-gesture-required',
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });
  win.setMenu(null);
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => {
    win = null;
  });
  // Keep the page's maximise/restore button in step when the window is maximised by other means (drag to the top,
  // the Windows shortcut, Snap).
  const sendMax = () => {
    if (win && !win.isDestroyed()) win.webContents.send('win:maxchange', win.isMaximized());
  };
  win.on('maximize', sendMax);
  win.on('unmaximize', sendMax);
  // Scale the page to the window (see fitZoom). Pinch and Ctrl+wheel zoom are off, so the fit is never undone by accident.
  for (const ev of ['resize', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen', 'moved']) win.on(ev, fitSoon);
  win.webContents.on('did-finish-load', fitZoom);
  win.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});
  screen.on('display-metrics-changed', fitSoon);
  screen.on('display-added', fitSoon);
  screen.on('display-removed', fitSoon);
  // F11 toggles full screen, like any app; Esc leaves it.
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      e.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    } else if (input.key === 'Escape' && win.isFullScreen()) {
      win.setFullScreen(false);
    } else if (input.control && ['+', '=', '-', '0'].includes(input.key)) {
      e.preventDefault();
    }
  });
  await win.loadURL(loadingPage(theme));
  setLoading('Starting the save engine…');

  let port = await stablePort();
  const token = crypto.randomBytes(32).toString('base64url');
  engineToken = token;

  // Say so when the engine takes a while (the first start after an install unpacks it), with the real time waited.
  const began = Date.now();
  const slow = setInterval(() => {
    const secs = Math.round((Date.now() - began) / 1000);
    if (secs >= 4) setLoading(`Waiting for the save engine to answer (${secs} s). The first start after an update takes longest.`);
  }, 1000);
  spawnEngine(port, token, true);
  let ready = await waitReady(port, token, 30_000);
  if (!ready && !quitting) {
    // Self-recovery: one more go on a fresh port (another program may have taken the port, or the first start after
    // an update was slowed by antivirus scanning the engine).
    applog.log('engine', 'no answer in 30 s: restarting it on a new port');
    setLoading('The save engine is slow to start. Trying once more…');
    killEngine();
    await new Promise((r) => setTimeout(r, 1500));
    port = rememberPort(await freePort());
    spawnEngine(port, token, false);
    ready = await waitReady(port, token, 45_000);
  }
  clearInterval(slow);
  if (!ready) {
    applog.log('engine', 'no answer after the second start: giving up');
    return fail(`The save engine didn’t answer in time.\n\nCheck that ${process.platform === 'win32' ? 'your antivirus isn’t blocking SidesaveEngine.exe' : 'no security tool is blocking SidesaveEngine'}, then open ${APP_NAME} again.\n\nDetails: ${LOG_DIR}`);
  }
  applog.log('engine', `answering on port ${port} after ${Math.round((Date.now() - began) / 100) / 10} s`);
  const origin = `http://127.0.0.1:${port}`;

  // Links (GarlicSaves sign-in, GitHub, support pages) open in the normal browser; the window only shows the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(origin)) {
      e.preventDefault();
      if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    }
  });

  setLoading('Ready');
  await leaveLoading();
  // ?sg_token sets the session cookie, then the engine redirects to the app.
  await win.loadURL(`${origin}/?sg_token=${token}`);
}

function fail(message) {
  if (quitting) return;
  quitting = true;
  dialog.showErrorBox(APP_NAME, message);
  stopEngine();
  app.quit();
}

let engineUrl = null;
let engineToken = null;
let engineLog = null;
let enginePort = 0;
const restarts = [];

/** Starts the engine on a port with this session's token. The first start of a run moves the last run's log aside. */
function spawnEngine(port, token, first) {
  enginePort = port;
  engineUrl = `http://127.0.0.1:${port}`;
  const child = spawn(ENGINE_EXE, [], {
    env: childEnv({
      SAVEGARAGE_DESKTOP: '1',
      SAVEGARAGE_NO_BROWSER: '1',
      SAVEGARAGE_PORT: String(port),
      SAVEGARAGE_TOKEN: token,
      SAVEGARAGE_SHELL: `${process.platform === 'win32' ? 'windows' : process.platform}/gta6unlocks-${app.getVersion()}`,
    }),
    // No stdin pipe: the engine's helper processes (PS5 search, transfer) inherit the engine's stdin, and an open
    // pipe there made them hang on Windows until the engine's 30 s timeout. Without it the engine ends itself
    // 10 minutes after the window is gone (its own idle watch), and stopEngine() below ends it at once on quit.
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  engine = child;
  if (first || !engineLog) engineLog = openLog();
  else engineLog.write(`
=== engine restarted · ${new Date().toISOString()} ===
`);
  child.stdout.pipe(engineLog, { end: false });
  child.stderr.pipe(engineLog, { end: false });
  applog.log('engine', `started (pid ${child.pid}, port ${port})`);
  child.on('error', (e) => {
    applog.log('engine', 'could not start', String(e));
    fail(`The save engine couldn't start.

${e.message}

${process.platform === 'win32' ? `Reinstalling ${APP_NAME} usually fixes this; check that antivirus hasn't quarantined SidesaveEngine.exe.` : `Downloading ${APP_NAME} again and replacing this copy usually fixes this.`}`);
  });
  child.on('exit', (code) => {
    if (quitting || child !== engine) return;
    applog.log('engine', `stopped unexpectedly (code ${code})`);
    void recoverEngine(code);
  });
}

function killEngine() {
  const e = engine;
  engine = null;
  if (e && e.exitCode === null) {
    try {
      e.kill();
    } catch {
      /* gone */
    }
  }
}

/**
 * Self-recovery: the engine stopped while the app was open. Start it again on the same port and token (the page keeps
 * its session cookie and simply reconnects), up to 3 times in 10 minutes; the page shows "Reconnecting…" meanwhile.
 * Saves are safe: the engine writes edits to a spare copy and keeps the originals.
 */
async function recoverEngine(code) {
  const now = Date.now();
  while (restarts.length && now - restarts[0] > 10 * 60_000) restarts.shift();
  if (restarts.length >= 3) {
    return fail(`The save engine keeps stopping (code ${code}).

Open ${APP_NAME} again. Your saves and backups are safe.
Details: ${LOG_DIR}`);
  }
  restarts.push(now);
  if (win && !win.isDestroyed()) win.webContents.send('engine:status', { state: 'restarting', code });
  await new Promise((r) => setTimeout(r, 1000));
  if (quitting) return;
  spawnEngine(enginePort, engineToken, false);
  const ok = await waitReady(enginePort, engineToken, 30_000);
  applog.log('engine', ok ? 'restarted and answering' : 'restart did not answer');
  if (!ok) return recoverEngine(code);
  if (win && !win.isDestroyed()) win.webContents.send('engine:status', { state: 'running', restarted: true });
}

function stopEngine() {
  if (!engine || engine.exitCode !== null) return;
  const e = engine;
  // Ask the engine to quit cleanly (it stops its helpers); end it outright if it doesn't within 3 s.
  if (engineUrl) {
    const req = http.request(`${engineUrl}/api/quit`, { method: 'POST', headers: { 'X-SaveGarage-Token': engineToken, 'Content-Type': 'application/json' }, timeout: 2000 });
    req.on('error', () => {});
    req.end('{}');
  }
  setTimeout(() => {
    if (e.exitCode === null) e.kill();
  }, 3000).unref();
}

app.on('window-all-closed', () => {
  quitting = true;
  stopEngine();
  app.quit();
});
app.on('before-quit', () => {
  quitting = true;
  stopEngine();
});
