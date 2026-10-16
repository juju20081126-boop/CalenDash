/**
 * In-app updates (Windows, installed app only): electron-updater checks the GitHub
 * release, downloads only when the user clicks Update, and installs on restart.
 * The window follows along through the "calendash:update-*" IPC channels.
 */
import { app, ipcMain } from "electron";
import process from "node:process";
import electronUpdater from "electron-updater";
import { IDLE, UNSUPPORTED, nextState, canCheck, canDownload, canInstall, feedOverride } from "./updateState.js";

const CHECK_DELAY_MS = 10_000;

export function setupUpdates(getWindow) {
  const supported = app.isPackaged && process.platform === "win32";
  let state = supported ? IDLE : UNSUPPORTED;

  const send = () => {
    const win = getWindow();
    if (win && !win.isDestroyed()) win.webContents.send("calendash:update-state", state);
  };
  const apply = (event) => {
    state = nextState(state, event);
    send();
  };

  ipcMain.on("calendash:update-supported", (event) => {
    event.returnValue = supported;
  });
  ipcMain.handle("calendash:update-get", () => state);

  if (!supported) {
    for (const channel of ["check", "download", "install"]) {
      ipcMain.handle(`calendash:update-${channel}`, () => state);
    }
    return { checkSoon() {} };
  }

  const { autoUpdater } = electronUpdater;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  const testFeed = process.env.CALENDASH_UPDATE_URL;
  const feed = feedOverride(testFeed);
  if (feed) autoUpdater.setFeedURL({ provider: "generic", url: feed });
  else if (testFeed) console.warn("Ignoring CALENDASH_UPDATE_URL: only localhost addresses are allowed.");

  autoUpdater.on("checking-for-update", () => apply({ type: "checking" }));
  autoUpdater.on("update-available", (info) => apply({ type: "available", version: info.version }));
  autoUpdater.on("update-not-available", () => apply({ type: "not-available" }));
  autoUpdater.on("download-progress", (progress) => apply({ type: "progress", percent: progress.percent }));
  autoUpdater.on("update-downloaded", (info) => apply({ type: "downloaded", version: info.version }));
  autoUpdater.on("error", (err) => {
    console.warn("Update error:", err?.message || err);
    apply({ type: "error" });
  });

  const check = async () => {
    if (!canCheck(state)) return state;
    try {
      await autoUpdater.checkForUpdates();
    } catch {
      apply({ type: "error" }); // usually already reported by the "error" event; applying twice is harmless
    }
    return state;
  };

  const download = async () => {
    if (!canDownload(state)) return state; // also ignores a second click while downloading
    apply({ type: "download-start" });
    try {
      await autoUpdater.downloadUpdate();
    } catch {
      apply({ type: "error" });
    }
    return state;
  };

  const install = () => {
    // Only once: a second quitAndInstall can start a second installer that doesn't reopen the app.
    if (!canInstall(state)) return state;
    apply({ type: "install" });
    autoUpdater.quitAndInstall(true, true); // silent install, then reopen
    return state;
  };

  ipcMain.handle("calendash:update-check", check);
  ipcMain.handle("calendash:update-download", download);
  ipcMain.handle("calendash:update-install", install);

  return {
    checkSoon() {
      setTimeout(check, CHECK_DELAY_MS);
    },
  };
}
