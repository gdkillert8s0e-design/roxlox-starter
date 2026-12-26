'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('rbxDesktop', {
  isElectron: true,
  getInfo: () => ipcRenderer.invoke('rbx:get-info'),
  pickLogFolder: () => ipcRenderer.invoke('rbx:pick-log-folder'),
  openLogFolder: () => ipcRenderer.invoke('rbx:open-log-folder'),
  saveErrorLog: (fileName, content) => ipcRenderer.invoke('rbx:save-error-log', { fileName, content }),
  listLogs: () => ipcRenderer.invoke('rbx:list-logs'),
  deleteLog: (fileName) => ipcRenderer.invoke('rbx:delete-log', fileName),
  cleanCache: () => ipcRenderer.invoke('rbx:clean-cache'),
  killRoblox: () => ipcRenderer.invoke('rbx:kill-roblox'),
  flushDns: () => ipcRenderer.invoke('rbx:flush-dns'),
  applyFFlags: (jsonString) => ipcRenderer.invoke('rbx:apply-fflags', jsonString),
  checkWritable: () => ipcRenderer.invoke('rbx:check-writable'),
  checkUpdate: () => ipcRenderer.invoke('rbx:check-update'),
  openRobloxDownload: () => ipcRenderer.invoke('rbx:open-roblox-download'),
  launchRoblox: (payload) => ipcRenderer.invoke('rbx:launch-roblox', payload),
});
