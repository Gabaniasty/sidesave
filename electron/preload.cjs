// The only things the app page can ask the desktop shell for: update status, and restarting into an update.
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
});
