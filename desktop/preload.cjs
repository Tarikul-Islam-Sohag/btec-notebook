const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('btecDesktop', {
  isDesktop: true,
  openExternalLogin: () => ipcRenderer.invoke('desktop-open-login'),
  onAuthToken: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('desktop-auth-token', listener);
    return () => ipcRenderer.removeListener('desktop-auth-token', listener);
  },
});
