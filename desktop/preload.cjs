const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('btecDesktop', {
  isDesktop: true,
  openExternalLogin: () => ipcRenderer.invoke('desktop-open-login'),
  openExternalUrl: (url) => ipcRenderer.invoke('desktop-open-external', url),
  downloadFile: (payload) => ipcRenderer.invoke('desktop-download-file', payload),
  fetchPdfBytes: (payload) => ipcRenderer.invoke('desktop-fetch-pdf-bytes', payload),
  getPdfPageCount: (payload) => ipcRenderer.invoke('desktop-get-pdf-page-count', payload),
  onAuthToken: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('desktop-auth-token', listener);
    return () => ipcRenderer.removeListener('desktop-auth-token', listener);
  },
  consumePendingAuth: () => ipcRenderer.invoke('desktop-consume-pending-auth'),
  onUpdateAvailable: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('desktop-update-available', listener);
    return () => ipcRenderer.removeListener('desktop-update-available', listener);
  },
});
