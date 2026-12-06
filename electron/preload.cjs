// The only things the app page can ask the desktop shell for: update status, restarting into an update, and matching
// the window's own buttons to the light or dark theme.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('sidesave', {
  version: () => ipcRenderer.invoke('app:version'),
  onUpdate: (cb) => {
    const fn = (_e, info) => cb(info);
    ipcRenderer.on('update:status', fn);
    ipcRenderer.send('update:ready-for-status');
    return () => ipcRenderer.removeListener('update:status', fn);
  },
  restartToUpdate: () => ipcRenderer.send('update:restart'),
  checkForUpdates: () => ipcRenderer.send('update:check'),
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
  setTheme: (t) => ipcRenderer.send('app:theme', t === 'dark' ? 'dark' : 'light'),
  // 'light' while something dark fills the window (the intro), 'theme' to go back to the theme's symbols.
  setOverlay: (s) => ipcRenderer.send('app:overlay', s === 'light' ? 'light' : 'theme'),
  // The engine log, for the in-app Logs console and for a user to send when something goes wrong.
  readLog: () => ipcRenderer.invoke('log:read'),
  openLogFolder: () => ipcRenderer.send('log:open'),
  saveLog: () => ipcRenderer.invoke('log:save'),
  // Write a dated snapshot of the log for a task that just failed, under logs\errors; returns the path.
  saveErrorLog: (info) => ipcRenderer.invoke('log:saveError', info),
  // Write a dated receipt of a save edit (or a restore) every time one is applied, under logs\edits; returns the path.
  saveEditLog: (info) => ipcRenderer.invoke('log:saveEdit', info),
});
