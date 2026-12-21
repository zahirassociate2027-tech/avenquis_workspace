const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('avenquisDesktop', {
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  partition: 'persist:avenquis-mail',
});
