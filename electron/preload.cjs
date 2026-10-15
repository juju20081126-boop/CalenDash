/**
 * Sandboxed CommonJS preload script for CalenDash.
 */
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("calendashDesktop", {
  isDesktop: true,
  version: ipcRenderer.sendSync("calendash:get-version"),
  appDataDir: ipcRenderer.sendSync("calendash:get-app-data"),
  openExternal: (url) => ipcRenderer.invoke("calendash:open-external", url),
});
