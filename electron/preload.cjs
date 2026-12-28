const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('electronAPI', {
  http: (req) => ipcRenderer.invoke('http', req),
  httpCancel: (id) => ipcRenderer.invoke('httpCancel', id),
  saveFile: (name, content) => ipcRenderer.invoke('saveFile', name, content),
  findFiles: (exts) => ipcRenderer.invoke('findFiles', exts),
  readFound: (p) => ipcRenderer.invoke('readFound', p),
  addSearchFolder: () => ipcRenderer.invoke('addSearchFolder'),
  discover: () => ipcRenderer.invoke('discover'),
  bambu: (op, args) => ipcRenderer.invoke('bambu', op, args),
});
