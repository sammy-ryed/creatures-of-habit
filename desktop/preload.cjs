const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('companion', {
  getSnapshot: () => ipcRenderer.invoke('pet:get'),
  connectGroq: key => ipcRenderer.invoke('pet:connect-groq', key),
  disconnectChat: () => ipcRenderer.invoke('pet:disconnect-chat'),
  act: (type, payload = {}) => ipcRenderer.invoke('pet:act', type, payload),
  onSnapshot(callback) {
    const listener = (_event, snapshot) => callback(snapshot);
    ipcRenderer.on('pet:update', listener);
    return () => ipcRenderer.removeListener('pet:update', listener);
  },
  openStudio: () => ipcRenderer.send('pet:window', 'studio'),
  showMenu: () => ipcRenderer.send('pet:window', 'menu'),
  dragStart: () => ipcRenderer.send('pet:window', 'drag-start'),
  dragMove: () => ipcRenderer.send('pet:window', 'drag-move'),
  dragEnd: () => ipcRenderer.send('pet:window', 'drag-end'),
  setInteractive: value => ipcRenderer.send('pet:window', 'interactive', Boolean(value))
});
