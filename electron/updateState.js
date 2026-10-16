/**
 * Update states for the desktop app. No Electron imports, so they can be unit-tested;
 * electron/updater.js turns electron-updater events into the events handled here.
 */

export const CHECK_ERROR = "Couldn't check for updates. Check your internet connection and try again.";
export const DOWNLOAD_ERROR = "The update didn't download. Try again.";

export const IDLE = Object.freeze({ status: "idle" });
export const UNSUPPORTED = Object.freeze({ status: "unsupported" });

// Once a download has started, a new check must not throw its progress away.
const BUSY = new Set(["downloading", "ready", "installing"]);

export function nextState(state, event) {
  // Restarting into the new version is final: nothing (not even a second click) undoes it.
  if (state.status === "unsupported" || state.status === "installing") return state;
  switch (event.type) {
    case "checking":
      return BUSY.has(state.status) ? state : { status: "checking" };
    case "available":
      return BUSY.has(state.status) ? state : { status: "available", version: event.version };
    case "not-available":
      return BUSY.has(state.status) ? state : { status: "up-to-date" };
    case "download-start":
      return state.version ? { status: "downloading", version: state.version, percent: 0 } : state;
    case "progress": {
      if (state.status !== "downloading") return state;
      const raw = Number(event.percent);
      if (!Number.isFinite(raw)) return state;
      const percent = Math.min(100, Math.max(0, Math.floor(raw)));
      return percent > state.percent ? { ...state, percent } : state;
    }
    case "downloaded":
      return { status: "ready", version: event.version || state.version };
    case "install":
      return state.status === "ready" ? { status: "installing", version: state.version } : state;
    case "error":
      if (state.status === "ready" || state.status === "error") return state;
      return state.status === "downloading"
        ? { status: "error", during: "download", version: state.version, message: DOWNLOAD_ERROR }
        : { status: "error", during: "check", message: CHECK_ERROR };
    default:
      return state;
  }
}

export function canCheck(state) {
  return !BUSY.has(state.status) && state.status !== "checking" && state.status !== "unsupported";
}

export function canInstall(state) {
  return state.status === "ready";
}

export function canDownload(state) {
  return state.status === "available" || (state.status === "error" && state.during === "download" && !!state.version);
}

/** A test-only update feed: accepted only on this computer, so it can't point real installs elsewhere. */
export function feedOverride(value) {
  if (!value) return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (url.hostname !== "localhost" && url.hostname !== "127.0.0.1") return null;
  return url.href;
}
