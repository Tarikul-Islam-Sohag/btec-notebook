const { contextBridge, ipcRenderer } = require('electron');

const authSubscribers = new Set();
let bufferedUpdatePayload = null;
const updateSubscribers = new Set();

ipcRenderer.on('desktop-auth-token', (_event, payload) => {
  for (const cb of authSubscribers) {
    try {
      cb(payload);
    } catch {
      // ignore subscriber errors
    }
  }
});

ipcRenderer.on('desktop-update-available', (_event, payload) => {
  if (updateSubscribers.size === 0) {
    bufferedUpdatePayload = payload;
    return;
  }
  for (const cb of updateSubscribers) {
    try {
      cb(payload);
    } catch {
      // ignore subscriber errors
    }
  }
});

contextBridge.exposeInMainWorld('btecDesktop', {
  isDesktop: true,
  openExternalLogin: () => ipcRenderer.invoke('desktop-open-login'),
  openExternalUrl: (url) => ipcRenderer.invoke('desktop-open-external', url),
  downloadFile: (payload) => ipcRenderer.invoke('desktop-download-file', payload),
  fetchPdfBytes: (payload) => ipcRenderer.invoke('desktop-fetch-pdf-bytes', payload),
  getPdfPageCount: (payload) => ipcRenderer.invoke('desktop-get-pdf-page-count', payload),
  onAuthToken: (callback) => {
    if (typeof callback !== 'function') return () => {};
    authSubscribers.add(callback);
    return () => {
      authSubscribers.delete(callback);
    };
  },
  consumePendingAuth: () => ipcRenderer.invoke('desktop-consume-pending-auth'),
  onUpdateAvailable: (callback) => {
    if (typeof callback !== 'function') return () => {};
    updateSubscribers.add(callback);
    if (bufferedUpdatePayload !== null) {
      queueMicrotask(() => {
        if (updateSubscribers.has(callback) && bufferedUpdatePayload !== null) {
          const pending = bufferedUpdatePayload;
          bufferedUpdatePayload = null;
          try {
            callback(pending);
          } catch {
            // ignore subscriber errors
          }
        }
      });
    }
    return () => {
      updateSubscribers.delete(callback);
    };
  },
});
