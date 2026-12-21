const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('avenquisDesktop', {
  isDesktop: true,
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  partition: 'persist:avenquis-mail',
});

