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
  setTheme: (t) => ipcRenderer.send('app:theme', t === 'dark' ? 'dark' : 'light'),
});
