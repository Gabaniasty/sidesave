// Sidesave desktop shell: starts the save engine hidden in the background, opens the app in its own window,
// and stops the engine when the window closes. The engine serves the app and its API on 127.0.0.1 only,
// on a random port, and only answers requests that carry this session's token.
const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const UPDATES = require('./updates.cjs');

// The engine's output goes to a log next to the app's settings, for troubleshooting:
// %APPDATA%\Sidesave\logs\engine.log (the previous run's is kept as engine.old.log).
const LOG_DIR = path.join(app.getPath('userData'), 'logs');
const LOG = path.join(LOG_DIR, 'engine.log');
function openLog() {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  try {
    fs.renameSync(LOG, path.join(LOG_DIR, 'engine.old.log'));
  } catch {
    /* first run */
  }
  const out = fs.createWriteStream(LOG, { flags: 'a' });
  out.write(`Sidesave ${app.getVersion()} · ${new Date().toISOString()}\n`);
  return out;
}

// ---------------------------------------------------------------- updates
let updateStatus = { state: 'idle', version: null };
function sendUpdate(s) {
  updateStatus = s;
  if (win && !win.isDestroyed()) win.webContents.send('update:status', s);
}
function startUpdater() {
  if (!app.isPackaged || !UPDATES.owner) return;
  let autoUpdater;
  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch {
    return;
  }
  autoUpdater.setFeedURL({ provider: UPDATES.provider, owner: UPDATES.owner, repo: UPDATES.repo });
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => sendUpdate({ state: 'checking', version: null }));
  autoUpdater.on('update-not-available', () => sendUpdate({ state: 'latest', version: app.getVersion() }));
  autoUpdater.on('update-available', (i) => sendUpdate({ state: 'downloading', version: i.version }));
  autoUpdater.on('download-progress', (p) => sendUpdate({ state: 'downloading', version: updateStatus.version, percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (i) => sendUpdate({ state: 'ready', version: i.version }));
  autoUpdater.on('error', () => sendUpdate({ state: 'idle', version: null }));
  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  ipcMain.on('update:check', check);
  ipcMain.on('update:restart', () => {
    if (updateStatus.state !== 'ready') return;
    quitting = true;
    stopEngine();
    // Silent install, then start the new version.
    setImmediate(() => autoUpdater.quitAndInstall(true, true));
  });
  setTimeout(check, 5_000);
  setInterval(check, 30 * 60_000).unref();
}
ipcMain.handle('app:version', () => app.getVersion());
ipcMain.on('update:ready-for-status', (e) => e.sender.send('update:status', updateStatus));

const ENGINE_EXE = app.isPackaged
  ? path.join(process.resourcesPath, 'engine', 'SidesaveEngine.exe')
  : path.join(__dirname, '..', 'build', 'engine', 'SidesaveEngine', 'SidesaveEngine.exe');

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

// The app's icon (electron/icon.png, a copy of build-resources/icon.png) as a data URL for the loading screen.
let ICON = '';
try {
  ICON = `data:image/png;base64,${fs.readFileSync(path.join(__dirname, 'icon.png')).toString('base64')}`;
} catch {
  /* no icon: the screen shows the name and status without it */
}

// The window's first screen while the engine starts: the app's icon, the name and what is
// happening right now (setLoading() below updates the line as each phase starts). Same colours as the app.
const LOADING = `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><html><head><meta charset="utf-8"><title>Sidesave</title>
<style>
html,body{height:100%;margin:0}
body{display:grid;place-items:center;background:#07080a;color:#f3f1ec;font:14px "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;-webkit-font-smoothing:antialiased;overflow:hidden;user-select:none}
body:before{content:"";position:fixed;inset:0;background:radial-gradient(60% 50% at 50% 42%,rgba(255,122,77,.11),transparent 70%)}
main{position:relative;display:flex;flex-direction:column;align-items:center;gap:22px}
img{width:64px;height:64px;border-radius:18px;box-shadow:0 0 0 1px rgba(255,255,255,.1),0 20px 50px -20px #000;opacity:0;transform:translateY(8px) scale(.92);animation:rise .7s cubic-bezier(.2,.7,.2,1) forwards}
h1{margin:0;font:600 21px "Segoe UI Variable Display","Segoe UI",system-ui,sans-serif;letter-spacing:-.02em}
#status{color:#a9a69e;font-size:13px;min-height:18px;text-align:center;max-width:340px;line-height:1.45}
.bar{position:relative;width:168px;height:2px;border-radius:2px;background:rgba(255,255,255,.08);overflow:hidden}
.bar i{position:absolute;top:0;bottom:0;width:34%;border-radius:2px;background:#ff7a4d;animation:sweep 1.3s cubic-bezier(.6,0,.3,1) infinite}
small{position:fixed;bottom:18px;color:rgba(169,166,158,.6);font-size:11.5px}
@keyframes rise{to{opacity:1;transform:none}}
@keyframes sweep{from{left:-35%}to{left:100%}}
@media (prefers-reduced-motion:reduce){img{animation:none;opacity:1;transform:none}.bar i{animation:none;left:33%}}
</style></head><body><main>
${ICON ? `<img src="${ICON}" alt="">` : ''}
<h1>Sidesave</h1><div id="status" role="status">Opening…</div><div class="bar"><i></i></div>
</main><small>Edits a spare copy of your GTA VI story save</small></body></html>`)}`;

/** Change the loading screen's line (the phase that's starting). Ignored once the app itself has loaded. */
function setLoading(text) {
  if (!win || win.isDestroyed()) return;
  const url = win.webContents.getURL();
  if (!url.startsWith('data:')) return;
  win.webContents.executeJavaScript(`(() => { const s = document.getElementById('status'); if (s) s.textContent = ${JSON.stringify(text)}; })()`).catch(() => {});
}

async function start() {
  win = new BrowserWindow({
    width: 1240,
    height: 840,
    minWidth: 900,
    minHeight: 640,
    title: 'Sidesave',
    backgroundColor: '#07080a',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      // The background music can start without a click; the speaker button in the app mutes it.
      autoplayPolicy: 'no-user-gesture-required',
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });
  win.setMenu(null);
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => {
    win = null;
  });
  await win.loadURL(LOADING);
  setLoading('Starting the save engine…');

  const port = await freePort();
  const token = crypto.randomBytes(32).toString('base64url');
  const origin = `http://127.0.0.1:${port}`;
  engineUrl = origin;
  engineToken = token;

  engine = spawn(ENGINE_EXE, [], {
    env: {
      ...process.env,
      SAVEGARAGE_DESKTOP: '1',
      SAVEGARAGE_NO_BROWSER: '1',
      SAVEGARAGE_PORT: String(port),
      SAVEGARAGE_TOKEN: token,
      SAVEGARAGE_SHELL: `windows/sidesave-${app.getVersion()}`,
    },
    // No stdin pipe: the engine's helper processes (PS5 search, transfer) inherit the engine's stdin, and an open
    // pipe there made them hang on Windows until the engine's 30 s timeout. Without it the engine ends itself
    // 10 minutes after the window is gone (its own idle watch), and stopEngine() below ends it at once on quit.
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  const log = openLog();
  engine.stdout.pipe(log, { end: false });
  engine.stderr.pipe(log, { end: false });
  engine.on('error', (e) => fail(`The save engine couldn't start.\n\n${e.message}\n\nReinstalling Sidesave usually fixes this.`));
  engine.on('exit', (code) => {
    if (!quitting) fail(`The save engine stopped unexpectedly (code ${code}).\n\nOpen Sidesave again. Your saves and backups are safe.\nDetails: ${LOG}`);
  });

  // Say so when the engine takes a while (the first start after an install unpacks it), with the real time waited.
  const began = Date.now();
  const slow = setInterval(() => {
    const secs = Math.round((Date.now() - began) / 1000);
    if (secs >= 4) setLoading(`Waiting for the save engine to answer (${secs} s). The first start after an update takes longest.`);
  }, 1000);
  const ready = await waitReady(port, token, 30_000);
  clearInterval(slow);
  if (!ready) {
    return fail('The save engine didn’t answer in time.\n\nCheck that your antivirus isn’t blocking SidesaveEngine.exe, then open Sidesave again.');
  }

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

  setLoading('Engine ready. Opening Sidesave…');
  // ?sg_token sets the session cookie, then the engine redirects to the app.
  await win.loadURL(`${origin}/?sg_token=${token}`);
}

function fail(message) {
  if (quitting) return;
  quitting = true;
  dialog.showErrorBox('Sidesave', message);
  stopEngine();
  app.quit();
}

let engineUrl = null;
let engineToken = null;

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
