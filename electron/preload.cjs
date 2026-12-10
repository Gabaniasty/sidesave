// The only things the app page can ask the desktop shell for: update status, restarting into an update, and the
// player's theme (System, Light or Dark), which the shell remembers and the window follows.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('sidesave', {
  version: () => ipcRenderer.invoke('app:version'),
  pcName: () => ipcRenderer.invoke('app:host'),
  onUpdate: (cb) => {
    const fn = (_e, info) => cb(info);
    ipcRenderer.on('update:status', fn);
    ipcRenderer.send('update:ready-for-status');
    return () => ipcRenderer.removeListener('update:status', fn);
  },
  restartToUpdate: () => ipcRenderer.send('update:restart'),
  checkForUpdates: () => ipcRenderer.send('update:check'),
  // After an update fails: try again, run the downloaded installer the ordinary way, or open the release page.
  retryUpdate: () => ipcRenderer.send('update:retry'),
  runInstaller: () => ipcRenderer.invoke('update:runInstaller'),
  manualUpdate: () => ipcRenderer.send('update:manual'),
  // The connection check, and its fix (one Windows permission prompt; nothing changes without "Yes").
  netCheck: () => ipcRenderer.invoke('net:check'),
  netFix: () => ipcRenderer.invoke('net:fix'),
  // The support report: a text file saved where the user picks; and its findings alone, for the Help page.
  saveReport: () => ipcRenderer.invoke('report:save'),
  reportFindings: () => ipcRenderer.invoke('report:findings'),
  // The page's own events (watchdog steps, page errors) go into logs\app.log.
  log: (area, msg, data) => ipcRenderer.send('log:app', String(area), String(msg), data === undefined ? undefined : JSON.parse(JSON.stringify(data))),
  showLogFile: (which) => ipcRenderer.send('log:openFile', which === 'app' ? 'app' : 'engine'),
  // The engine stopped and the shell is starting it again ('restarting'), or it's back ('running').
  onEngine: (cb) => {
    const fn = (_e, s) => cb(s);
    ipcRenderer.on('engine:status', fn);
    return () => ipcRenderer.removeListener('engine:status', fn);
  },
  // The window is frameless, so the app draws its own minimise / maximise / close buttons and drives them from here.
  win: {
    minimize: () => ipcRenderer.send('win:minimize'),
    toggleMaximize: () => ipcRenderer.send('win:toggleMax'),
    close: () => ipcRenderer.send('win:close'),
    isMaximized: () => ipcRenderer.invoke('win:isMax'),
    onMaximizeChange: (cb) => {
      const fn = (_e, v) => cb(v);
      ipcRenderer.on('win:maxchange', fn);
      return () => ipcRenderer.removeListener('win:maxchange', fn);
    },
  },
  // The theme: 'system', 'light' or 'dark'. The shell remembers it (theme.json) and the window follows it. themePref is
  // the remembered choice, read once here so the page can paint in the right theme before anything shows.
  setTheme: (t) => ipcRenderer.send('app:theme', t === 'dark' || t === 'light' ? t : 'system'),
  themePref: (() => {
    try {
      return ipcRenderer.sendSync('app:themePref');
    } catch {
      return 'system';
    }
  })(),
  // 'light' while something dark fills the window (the intro), 'theme' to go back to the theme's symbols.
  setOverlay: (s) => ipcRenderer.send('app:overlay', s === 'light' ? 'light' : 'theme'),
  // The engine log, for the in-app Logs console and for a user to send when something goes wrong.
  readLog: () => ipcRenderer.invoke('log:read'),
  openLogFolder: () => ipcRenderer.send('log:open'),
  // Where every copy of the saves and its backup is kept on this computer (the My saves screen).
  savesFolder: () => ipcRenderer.invoke('saves:folder'),
  openSavesFolder: () => ipcRenderer.send('saves:open'),
  saveLog: () => ipcRenderer.invoke('log:save'),
  // Write a dated snapshot of the log for a task that just failed, under logs\errors; returns the path.
  saveErrorLog: (info) => ipcRenderer.invoke('log:saveError', info),
  // Write a dated receipt of a save edit (or a restore) every time one is applied, under logs\edits; returns the path.
  saveEditLog: (info) => ipcRenderer.invoke('log:saveEdit', info),
});
