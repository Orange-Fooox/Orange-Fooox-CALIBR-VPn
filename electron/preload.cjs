const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('calibrNative', {
  isDesktop: true,
  getServers: () => ipcRenderer.invoke('vpn:get-servers'),
  connect: server => ipcRenderer.invoke('vpn:connect', server),
  disconnect: () => ipcRenderer.invoke('vpn:disconnect'),
  status: () => ipcRenderer.invoke('vpn:status'),
  onStatus: callback => ipcRenderer.on('vpn:status-event', (_event, value) => callback(value))
});
