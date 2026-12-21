const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('farmagestorDesktop', {
  platform: process.platform,
  ...(process.isMainFrame ? {
    recipeFiles: {
      save: (scope, bytes, details) => ipcRenderer.invoke('recipe-files:save', scope, bytes, details),
      read: (scope, details) => ipcRenderer.invoke('recipe-files:read', scope, details),
    },
  } : {}),
  ...(process.platform === 'win32' && process.isMainFrame ? {
    updates: {
      status: () => ipcRenderer.invoke('updates:status'),
      check: () => ipcRenderer.invoke('updates:check'),
      download: () => ipcRenderer.invoke('updates:download'),
      install: () => ipcRenderer.invoke('updates:install'),
    },
    dailyWhatsApp: {
      status: uid => ipcRenderer.invoke('daily-whatsapp:status', uid),
      configure: (uid, input) => ipcRenderer.invoke('daily-whatsapp:configure', uid, input),
      test: (uid, recipient) => ipcRenderer.invoke('daily-whatsapp:test', uid, recipient),
      send: (uid, input) => ipcRenderer.invoke('daily-whatsapp:send', uid, input),
    },
    scanner: {
      list: () => ipcRenderer.invoke('scanner:list'),
      capture: deviceId => ipcRenderer.invoke('scanner:capture', deviceId),
      cancel: () => ipcRenderer.invoke('scanner:cancel'),
    },
  } : {}),
  versions: {
    node: process.versions.node,
    chrome: process.versions.chrome,
    electron: process.versions.electron,
  },
});
