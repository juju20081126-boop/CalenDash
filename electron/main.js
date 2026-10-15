/**
 * Electron main process for CalenDash.
 */
import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync } from "node:fs";
import { startServer, DEFAULT_PORT, DEFAULT_HOST } from "./server.js";
import { setupUpdates } from "./updater.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let mainWindow = null;
let runningServer = null;

// Allow only one copy to run; a second launch focuses the existing window.
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  // Registered before the window opens: the preload asks for update support synchronously.
  const updates = setupUpdates(() => mainWindow);

  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  ipcMain.on("calendash:get-version", (event) => {
    event.returnValue = process.env.CALENDASH_OVERRIDE_VERSION || app.getVersion();
  });

  ipcMain.on("calendash:get-app-data", (event) => {
    event.returnValue = app.getPath("userData");
  });

  ipcMain.handle("calendash:open-external", async (_event, targetUrl) => {
    if (typeof targetUrl !== "string") return false;
    try {
      const parsed = new URL(targetUrl);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        await shell.openExternal(targetUrl);
        return true;
      }
    } catch {
      /* ignore invalid target url */
    }
    return false;
  });

  app.whenReady().then(async () => {
    // Load the built-in key from electron/google-client.json when that file exists.
    let builtinCredentials = null;
    const clientFile = path.join(app.getAppPath(), "electron", "google-client.json");
    if (existsSync(clientFile)) {
      try {
        const json = JSON.parse(readFileSync(clientFile, "utf8"));
        const c = json.installed || json.web || json;
        const id = c.client_id || c.id;
        const secret = c.client_secret || c.secret;
        if (id && secret) {
          builtinCredentials = { id, secret };
        }
      } catch (err) {
        console.warn("Failed to parse electron/google-client.json:", err.message);
      }
    }

    // Start the server. If the port is in use, show a plain-English error dialog.
    const userData = app.getPath("userData");
    try {
      runningServer = await startServer({
        port: DEFAULT_PORT,
        host: DEFAULT_HOST,
        distDir: path.join(app.getAppPath(), "dist"),
        googleOptions: {
          root: userData,
          tokenDir: userData,
          builtinCredentials,
        },
      });
    } catch (err) {
      if (err.code === "EADDRINUSE") {
        dialog.showErrorBox(
          "CalenDash port is in use",
          `Port ${DEFAULT_PORT} is already in use by another program.\n\nPlease close any other instance of CalenDash or the application using port ${DEFAULT_PORT}, then try opening CalenDash again.`
        );
      } else {
        dialog.showErrorBox(
          "Could not start CalenDash server",
          `Failed to start local desktop server: ${err.message}`
        );
      }
      app.quit();
      return;
    }

    createWindow();
    updates.checkSoon();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });

  app.on("before-quit", async () => {
    if (runningServer) {
      await runningServer.close().catch(() => {});
      runningServer = null;
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 840,
    minHeight: 580,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  // setWindowOpenHandler opens http(s) URLs with shell.openExternal and denies everything else.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        shell.openExternal(url);
      }
    } catch {
      /* ignore invalid url */
    }
    return { action: "deny" };
  });

  // Block navigation away from the app's own address.
  const appOrigin = `http://127.0.0.1:${DEFAULT_PORT}`;
  mainWindow.webContents.on("will-navigate", (event, navigationUrl) => {
    try {
      const parsed = new URL(navigationUrl);
      if (parsed.origin !== appOrigin) {
        event.preventDefault();
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
          shell.openExternal(navigationUrl);
        }
      }
    } catch {
      event.preventDefault();
    }
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });

  mainWindow.loadURL(appOrigin);
}
