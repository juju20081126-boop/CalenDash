/**
 * Sandboxed CommonJS preload script for CalenDash.
 */
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("calendashDesktop", {
  isDesktop: true,
  version: ipcRenderer.sendSync("calendash:get-version"),
  appDataDir: ipcRenderer.sendSync("calendash:get-app-data"),
  openExternal: (url) => ipcRenderer.invoke("calendash:open-external", url),
  // In-app updates: plain requests to the main process, nothing else exposed.
  updates: {
    supported: ipcRenderer.sendSync("calendash:update-supported"),
    getState: () => ipcRenderer.invoke("calendash:update-get"),
    check: () => ipcRenderer.invoke("calendash:update-check"),
    download: () => ipcRenderer.invoke("calendash:update-download"),
    install: () => ipcRenderer.invoke("calendash:update-install"),
    onState: (callback) => {
      const listener = (_event, state) => callback(state);
      ipcRenderer.on("calendash:update-state", listener);
      return () => ipcRenderer.removeListener("calendash:update-state", listener);
    },
  },
});
