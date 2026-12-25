const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('avenquisDesktop', {
  isDesktop: true,
  saveConvertedFile: (url) =>
    ipcRenderer.invoke('save-converted-file', url),

  onOpenInAppTab: callback => {
    const listener = (_event, url) => {
      if (typeof url === 'string') callback(url);
    };

    ipcRenderer.on('open-in-app-tab', listener);

    return () => {
      ipcRenderer.removeListener(
        'open-in-app-tab',
        listener
      );
    };
  },

  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  partition: 'persist:avenquis-mail',
});

