# In-App Updates and Installer Wizard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Windows desktop app gets an **Update** button that downloads a newer GitHub release with an in-app progress bar and restarts into it, and the `.exe` becomes a Welcome → Installing → Finish wizard.

**Architecture:**
- A pure state module, `electron/updateState.js`, turns `electron-updater` events into a small set of update states. It's unit-tested with `node:test`.
- `electron/updater.js` connects `electron-updater` to those states and sends them to the window over IPC. The window reads them through `window.calendashDesktop.updates` (preload), via a `useUpdates()` hook. Two pure view helpers (`src/utils/updateView.js`) turn a state into what the banner and Settings show.
- The installer switches electron-builder's NSIS target from one-click to the assisted wizard. A small `build/installer.nsh` adds a Welcome page and forces per-user installs.

**Tech Stack:**
- Electron 44.5.1 and electron-builder 26.17.0 (NSIS);
- `electron-updater` 6.8.9;
- React 19 and Vite 8;
- `node:test` for unit tests;
- the Chrome DevTools Protocol (Node 24's built-in `WebSocket`) and Windows UI Automation (PowerShell) for end-to-end checks.

**Spec:** [`docs/superpowers/specs/2026-10-15-in-app-updates-design.md`](../specs/2026-10-15-in-app-updates-design.md). Read it first. If this plan and the spec disagree, stop and ask.

## Global Constraints

- **Updater version:** `electron-updater` is pinned to exactly `6.8.9`, with no `^`.
- **Supported platforms:** in-app updating is active only when `app.isPackaged && process.platform === "win32"`. Everywhere else the state is `{ status: "unsupported" }`.
- **Nothing auto-downloads:** `autoDownload = false`. Downloading starts only from the user's **Update** or **Try again** click. Keep `autoInstallOnAppQuit = true`.
- **Restart:** "Restart to update" calls `autoUpdater.quitAndInstall(true, true)`, which installs silently and reopens the app.
- **The test feed override** (`CALENDASH_UPDATE_URL`) is accepted only for `http:` or `https:` with the hostname exactly `localhost` or `127.0.0.1`, and with no username or password.
- **Error text, verbatim:**
  - check: `Couldn't check for updates. Check your internet connection and try again.`
  - download: `The update didn't download. Try again.`
- **Banner text:**
  - `CalenDash <version> is available` with **Update**;
  - `Downloading <version>` with a progress bar;
  - `Ready to install` with **Restart to update**;
  - a download error with **Try again**.
- **Installer:** always per-user, with no admin prompt, no folder page and no "just me / everyone" page. Silent (`/S`) installs skip every page.
- **What ships:** the packed app contains `dist/`, `electron/`, `server/`, `package.json`, and in `node_modules` only `electron-updater` and its dependencies.
- **Secrets and personal data:** never open, print or commit `google-oauth.json`, `calendash-key.txt`, `.env*`, `.calendash/` or `src/data/*.json`.
- **Git:** never push, tag or publish. Commit at the end of each task on branch `desktop-app`, ending every commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Check every commit:** `npm run lint` and `npm test` must pass first.
- **Test in the installed desktop app,** not the localhost browser version. The saved data in `%APPDATA%\calendash` must survive every install and update.
- **Running `.bat` files from a shell:** this machine sets `NoDefaultCurrentDirectoryInExePath=1`, so call them with an explicit path, `& cmd.exe /c ".\update.bat"`. The `timeout` at its end exits 1 when input is redirected; that's expected.

## Review Focus

1. **A check that starts while a download is running or ready**, from the launch check or a "Check for updates" click, keeps the progress or the ready state. It doesn't flip back to "Checking…". (Task 1 tests: `nextState` for `checking`, `available` and `not-available` during `downloading` or `ready`, and `canCheck`.)
2. **A double-click on Update** starts only one download. (Task 1 test: `canDownload` is false while downloading. Task 2: `download()` checks it first.)
3. **Out-of-order or junk progress:** a progress event after `downloaded`, a lower percentage, or `NaN`/`undefined` never moves the bar backwards and never leaves `ready`. (Task 1 tests.)
4. **The same failed download reported twice** (the `error` event plus the rejected promise) stays a download error with its version, so **Try again** still works. (Task 1 test.)
5. **Lookalike test-feed URLs** such as `http://127.0.0.1.evil.com`, `http://user@127.0.0.1`, `file:///…` or `http://evil.com#@127.0.0.1` are ignored. (Task 1 tests.)

---

## File Structure

| File | Responsibility |
|---|---|
| `electron/updateState.js` (new) | Pure update states and transitions, the feed-override check, and the error strings. No Electron imports. |
| `electron/updater.js` (new) | Connects `electron-updater` to the states, handles IPC, and schedules the launch check. |
| `electron/main.js` (modify) | Calls `setupUpdates()` before the window opens, then `checkSoon()` after it opens. |
| `electron/preload.cjs` (modify) | Exposes `calendashDesktop.updates`. |
| `src/utils/updateView.js` (new) | Pure: state → banner view, and state → Settings status. |
| `src/hooks/useUpdates.js` (new) | React hook that subscribes to the update state. |
| `src/components/ui.jsx` (modify) | Adds a `ProgressBar` component. |
| `src/components/ReleaseLinkBanner.jsx` (renamed from `UpdateBanner.jsx`) | The existing "new version, Download" banner, kept for Mac. |
| `src/components/UpdateBanner.jsx` (new content) | Picks the updater banner or `ReleaseLinkBanner`. |
| `src/components/SettingsPage.jsx` (modify) | Adds the **About & updates** section. |
| `src/styles/app.css` (modify) | Progress bar and update status styles. |
| `build/installer.nsh` (new) | Welcome page, and forces per-user installs. |
| `build/installerSidebar.svg` and `.bmp` (new) | Wizard sidebar artwork: SVG source, BMP for NSIS. |
| `package.json` (modify) | Dependencies, `build.files`, `build.publish`, `build.nsis`. |
| `tests/updateState.test.mjs`, `tests/updateView.test.mjs` (new) | Unit tests. |
| `tests/update-e2e/cdp.mjs`, `drive-app.mjs`, `serve-feed.mjs`, `installer-wizard.ps1` (new) | End-to-end tools. They aren't matched by the `tests/*.test.mjs` glob, so `npm test` never runs them. |
| `.gitignore`, `vite.config.js`, `README.md`, `HANDOFF.md` (modify) | Ignore `release-test/`, and document the update flow. |

---

### Task 1: Update states (pure module)

**Files:**
- Create: `electron/updateState.js`
- Test: `tests/updateState.test.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - **Constants:** `CHECK_ERROR: string`, `DOWNLOAD_ERROR: string`, `IDLE`, `UNSUPPORTED`.
  - **`nextState(state, event) → state`**
    - **Events:** `{type:"checking"}`, `{type:"available", version}`, `{type:"not-available"}`, `{type:"download-start"}`, `{type:"progress", percent}`, `{type:"downloaded", version}`, `{type:"error"}`.
    - **States:** `{status:"unsupported"}`, `{status:"idle"}`, `{status:"checking"}`, `{status:"available", version}`, `{status:"up-to-date"}`, `{status:"downloading", version, percent}`, `{status:"ready", version}`, `{status:"error", during:"check"|"download", message, version?}`.
  - **`canCheck(state) → boolean`**
  - **`canDownload(state) → boolean`**
  - **`feedOverride(value) → string|null`**

- [ ] **Step 1: Write the failing tests**

Create `tests/updateState.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CHECK_ERROR, DOWNLOAD_ERROR, IDLE, UNSUPPORTED,
  nextState, canCheck, canDownload, feedOverride,
} from "../electron/updateState.js";

const run = (events, start = IDLE) => events.reduce(nextState, start);

test("a check that finds a new version becomes 'available' with that version", () => {
  assert.deepEqual(run([{ type: "checking" }, { type: "available", version: "2.1.0" }]), { status: "available", version: "2.1.0" });
});

test("a check that finds nothing becomes 'up-to-date'", () => {
  assert.deepEqual(run([{ type: "checking" }, { type: "not-available" }]), { status: "up-to-date" });
});

test("download goes from 0% through progress to ready", () => {
  const s = run([
    { type: "available", version: "2.1.0" },
    { type: "download-start" },
    { type: "progress", percent: 12.7 },
    { type: "progress", percent: 64.2 },
  ]);
  assert.deepEqual(s, { status: "downloading", version: "2.1.0", percent: 64 });
  assert.deepEqual(nextState(s, { type: "downloaded", version: "2.1.0" }), { status: "ready", version: "2.1.0" });
});

test("progress never goes backwards and ignores junk values", () => {
  const s = run([{ type: "available", version: "2.1.0" }, { type: "download-start" }, { type: "progress", percent: 50 }]);
  assert.equal(nextState(s, { type: "progress", percent: 30 }).percent, 50);
  assert.equal(nextState(s, { type: "progress", percent: Number.NaN }).percent, 50);
  assert.equal(nextState(s, { type: "progress" }).percent, 50);
  assert.equal(nextState(s, { type: "progress", percent: 140 }).percent, 100);
});

test("a late progress event after 'downloaded' keeps it ready", () => {
  const ready = { status: "ready", version: "2.1.0" };
  assert.deepEqual(nextState(ready, { type: "progress", percent: 99 }), ready);
});

test("a check during a download or after it keeps the download state", () => {
  const downloading = { status: "downloading", version: "2.1.0", percent: 40 };
  const ready = { status: "ready", version: "2.1.0" };
  for (const s of [downloading, ready]) {
    assert.deepEqual(nextState(s, { type: "checking" }), s);
    assert.deepEqual(nextState(s, { type: "available", version: "2.2.0" }), s);
    assert.deepEqual(nextState(s, { type: "not-available" }), s);
    assert.equal(canCheck(s), false);
  }
});

test("a failed check is a check error with the plain-English message", () => {
  assert.deepEqual(run([{ type: "checking" }, { type: "error" }]), { status: "error", during: "check", message: CHECK_ERROR });
});

test("a failed download keeps its version so Try again can download it", () => {
  const s = run([{ type: "available", version: "2.1.0" }, { type: "download-start" }, { type: "error" }]);
  assert.deepEqual(s, { status: "error", during: "download", version: "2.1.0", message: DOWNLOAD_ERROR });
  assert.equal(canDownload(s), true);
});

test("the same failure reported twice stays a download error", () => {
  const s = run([{ type: "available", version: "2.1.0" }, { type: "download-start" }, { type: "error" }, { type: "error" }]);
  assert.equal(s.during, "download");
  assert.equal(s.version, "2.1.0");
});

test("an error after the download finished keeps it ready", () => {
  const ready = { status: "ready", version: "2.1.0" };
  assert.deepEqual(nextState(ready, { type: "error" }), ready);
});

test("download is allowed only when available or after a failed download", () => {
  assert.equal(canDownload({ status: "available", version: "2.1.0" }), true);
  assert.equal(canDownload({ status: "downloading", version: "2.1.0", percent: 3 }), false);
  assert.equal(canDownload({ status: "ready", version: "2.1.0" }), false);
  assert.equal(canDownload({ status: "error", during: "check", message: CHECK_ERROR }), false);
  assert.equal(canDownload(IDLE), false);
});

test("download-start without a known version changes nothing", () => {
  assert.deepEqual(nextState(IDLE, { type: "download-start" }), IDLE);
});

test("checking is allowed from idle, up-to-date, available and errors, never while checking or unsupported", () => {
  assert.equal(canCheck(IDLE), true);
  assert.equal(canCheck({ status: "up-to-date" }), true);
  assert.equal(canCheck({ status: "available", version: "2.1.0" }), true);
  assert.equal(canCheck({ status: "error", during: "check", message: CHECK_ERROR }), true);
  assert.equal(canCheck({ status: "checking" }), false);
  assert.equal(canCheck(UNSUPPORTED), false);
});

test("unsupported never changes", () => {
  assert.deepEqual(run([{ type: "checking" }, { type: "available", version: "9.9.9" }], UNSUPPORTED), UNSUPPORTED);
});

test("feedOverride accepts only localhost and 127.0.0.1 over http(s)", () => {
  assert.equal(feedOverride("http://127.0.0.1:47400/"), "http://127.0.0.1:47400/");
  assert.equal(feedOverride("http://localhost:47400/feed/"), "http://localhost:47400/feed/");
  assert.equal(feedOverride("https://localhost/"), "https://localhost/");
});

test("feedOverride rejects lookalikes, credentials, other protocols and junk", () => {
  for (const bad of [
    undefined, "", "not a url", "file:///C:/feed/", "ftp://127.0.0.1/",
    "http://127.0.0.1.evil.com/", "http://localhost.evil.com/", "http://evil.com#@127.0.0.1/",
    "http://user@127.0.0.1/", "http://user:pw@localhost/", "http://[::1]/", "https://github.com/",
  ]) {
    assert.equal(feedOverride(bad), null, `should reject ${bad}`);
  }
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test 2>&1 | grep -E "updateState|ERR_MODULE_NOT_FOUND|^ℹ (pass|fail)"`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `electron/updateState.js`.

- [ ] **Step 3: Write the implementation**

Create `electron/updateState.js`:

```js
/**
 * Update states for the desktop app. No Electron imports, so they can be unit-tested;
 * electron/updater.js turns electron-updater events into the events handled here.
 */

export const CHECK_ERROR = "Couldn't check for updates. Check your internet connection and try again.";
export const DOWNLOAD_ERROR = "The update didn't download. Try again.";

export const IDLE = Object.freeze({ status: "idle" });
export const UNSUPPORTED = Object.freeze({ status: "unsupported" });

// Once a download has started, a new check must not throw its progress away.
const BUSY = new Set(["downloading", "ready"]);

export function nextState(state, event) {
  if (state.status === "unsupported") return state;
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
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm test 2>&1 | grep -E "^ℹ (tests|pass|fail)"` and `npm run lint`
Expected: every test passes (148 existing plus 16 new = 164), 0 fail, and lint is clean.

- [ ] **Step 5: Commit**

```bash
git add electron/updateState.js tests/updateState.test.mjs
git commit -m "Add the update states for in-app updates

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: The updater in the main process, and packaging

**Files:**
- Create: `electron/updater.js`, `tests/update-e2e/cdp.mjs`
- Modify: `electron/main.js` (the imports at the top; the top of the `else {` block after `requestSingleInstanceLock`; after `createWindow();` inside `app.whenReady()`), `electron/preload.cjs`, `package.json`

**Interfaces:**
- Consumes: Task 1's `IDLE`, `UNSUPPORTED`, `nextState`, `canCheck`, `canDownload` and `feedOverride`.
- Produces:
  - **`setupUpdates(getWindow: () => BrowserWindow|null) → { checkSoon(): void }`**
  - **IPC channels:**
    - `calendash:update-supported` (sync, returns a boolean);
    - `calendash:update-get`, `calendash:update-check`, `calendash:update-download`, `calendash:update-install` (invoke, each resolves to the current state);
    - `calendash:update-state` (main → window push, with the state).
  - **Preload:** `window.calendashDesktop.updates = { supported: boolean, getState(), check(), download(), install(), onState(cb) → unsubscribe }`.
  - **`tests/update-e2e/cdp.mjs`:**
    - exports `connectToApp(port, {timeoutMs}) → { evaluate(expr), waitFor(expr, timeoutMs), screenshot(file), close() }` and `sleep(ms)`;
    - CLI: `node tests/update-e2e/cdp.mjs <port> "<expression>"`.

- [ ] **Step 1: Install the updater and change what ships**

Run: `npm install --save-exact electron-updater@6.8.9`

Then edit `package.json`. Move the front-end libraries to `devDependencies`, so `dependencies` is exactly:

```json
  "dependencies": {
    "electron-updater": "6.8.9"
  },
```

Add these to `devDependencies`, alphabetically, keeping the versions they have today:

```json
    "@fontsource/inter": "^5.2.8",
    "date-fns": "^4.4.0",
    "framer-motion": "^12.40.0",
    "ical.js": "^2.2.1",
    "react": "^19.2.6",
    "react-dom": "^19.2.6",
    "react-icons": "^5.6.0",
```

In `build`, remove `"!node_modules/**"` from `files`, and replace `publish` with:

```json
    "files": [
      "dist/**",
      "electron/**",
      "server/**",
      "package.json"
    ],
    "publish": {
      "provider": "github",
      "owner": "juju20081126-boop",
      "repo": "CalenDash",
      "releaseType": "draft"
    },
```

Run `npm install` so `package-lock.json` matches. Then run `npm run build`, which must still succeed: Vite bundles from `devDependencies` the same way.

- [ ] **Step 2: Write `electron/updater.js`**

```js
/**
 * In-app updates (Windows, installed app only): electron-updater checks the GitHub
 * release, downloads only when the user clicks Update, and installs on restart.
 * The window follows along through the "calendash:update-*" IPC channels.
 */
import { app, ipcMain } from "electron";
import process from "node:process";
import electronUpdater from "electron-updater";
import { IDLE, UNSUPPORTED, nextState, canCheck, canDownload, feedOverride } from "./updateState.js";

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
    if (state.status === "ready") autoUpdater.quitAndInstall(true, true); // silent install, then reopen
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
```

- [ ] **Step 3: Wire it into `electron/main.js`**

Add the import below `import { startServer, ... } from "./server.js";`:

```js
import { setupUpdates } from "./updater.js";
```

As the first line inside the `} else {` block (before `app.on("second-instance", ...)`). This registers the handlers before the preload asks for them:

```js
  // Registered before the window opens: the preload asks for update support synchronously.
  const updates = setupUpdates(() => mainWindow);
```

Directly after `createWindow();` inside `app.whenReady().then(...)`:

```js
    updates.checkSoon();
```

- [ ] **Step 4: Expose it in `electron/preload.cjs`**

Replace the `contextBridge.exposeInMainWorld(...)` call with:

```js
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
```

- [ ] **Step 5: Write the CDP helper `tests/update-e2e/cdp.mjs`**

```js
/**
 * Drives the running desktop app over the Chrome DevTools Protocol (start it with
 * --remote-debugging-port=<port>). Used by the update end-to-end check.
 * CLI: node tests/update-e2e/cdp.mjs <port> "<expression>"
 */
import { writeFileSync } from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function connectToApp(port, { timeoutMs = 30_000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  let target = null;
  while (!target) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === "page" && t.url.startsWith("http://127.0.0.1:47321")) || null;
    } catch {
      /* the app is still starting */
    }
    if (!target) {
      if (Date.now() > deadline) throw new Error(`No CalenDash window on debugging port ${port}`);
      await sleep(500);
    }
  }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error("Could not connect to the CalenDash window"));
  });
  let nextId = 0;
  const pending = new Map();
  ws.onmessage = (message) => {
    const data = JSON.parse(message.data);
    const waiter = data.id && pending.get(data.id);
    if (!waiter) return;
    pending.delete(data.id);
    if (data.error) waiter.reject(new Error(data.error.message));
    else waiter.resolve(data.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

  const evaluate = async (expression) => {
    const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };

  return {
    evaluate,
    async waitFor(expression, waitMs = 60_000) {
      const end = Date.now() + waitMs;
      for (;;) {
        const value = await evaluate(expression);
        if (value) return value;
        if (Date.now() > end) throw new Error(`Timed out waiting for: ${expression}`);
        await sleep(250);
      }
    },
    async screenshot(file) {
      const { data } = await send("Page.captureScreenshot", { format: "png" });
      writeFileSync(file, Buffer.from(data, "base64"));
    },
    close() {
      ws.close();
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [port, expression] = process.argv.slice(2);
  const app = await connectToApp(Number(port));
  console.log(JSON.stringify(await app.evaluate(expression), null, 2));
  app.close();
}
```

- [ ] **Step 6: Run lint and tests**

Run: `npm run lint` and `npm test 2>&1 | grep -E "^ℹ (tests|pass|fail)"`
Expected: lint is clean, and all tests pass (164).

- [ ] **Step 7: Package it and check what ships**

Run: `npm run dist`
Then:
- Run: `npx @electron/asar list release/win-unpacked/resources/app.asar | grep -oE "^[\\/]node_modules[\\/][^\\/]+" | sort -u`
  - Expected: only `electron-updater` and its dependencies, such as `builder-util-runtime`, `fs-extra`, `js-yaml`, `lazy-val`, `semver`, `sax` and `tiny-typed-emitter`.
  - Not expected: `react`, `react-dom`, `framer-motion`, `date-fns`, `ical.js`, `react-icons` or `@fontsource`.
- Run: `npx @electron/asar list release/win-unpacked/resources/app.asar | grep -cE "^[\\/](dist|electron|server)[\\/]"`
  - Expected: a number greater than 0.
- Run: `ls release/win-unpacked/resources/app-update.yml && cat release/win-unpacked/resources/app-update.yml`
  - Expected: `provider: github`, `owner: juju20081126-boop`, `repo: CalenDash`.

- [ ] **Step 8: Smoke-test the IPC in the packaged app**

First close the installed CalenDash, because the two share a single-instance lock and port 47321. In PowerShell:

```powershell
Get-Process -Name CalenDash -ErrorAction SilentlyContinue | ForEach-Object { $_.CloseMainWindow() | Out-Null }
Start-Sleep -Seconds 3
Start-Process ".\release\win-unpacked\CalenDash.exe" -ArgumentList "--remote-debugging-port=9223"
```

Then:
- Run: `node tests/update-e2e/cdp.mjs 9223 "(async () => ({ supported: window.calendashDesktop.updates.supported, state: await window.calendashDesktop.updates.getState() }))()"`
  - Expected: `"supported": true` and `"state": { "status": "idle" }`, or `checking`.
- After 15 seconds, run: `node tests/update-e2e/cdp.mjs 9223 "window.calendashDesktop.updates.getState()"`
  - Expected: `{ "status": "error", "during": "check", "message": "Couldn't check for updates. Check your internet connection and try again." }`, because the repo is private, so GitHub returns 404.
  - If the repo has since gone public with a published release, `available` or `up-to-date` is also correct. Write down which one.

Close it again with `Get-Process -Name CalenDash | ForEach-Object { $_.CloseMainWindow() | Out-Null }`.

- [ ] **Step 9: Commit**

```bash
git add package.json package-lock.json electron/updater.js electron/main.js electron/preload.cjs tests/update-e2e/cdp.mjs
git commit -m "Check for and download updates from GitHub releases

electron-updater is now the only package shipped inside the app; the
front-end libraries move to devDependencies because Vite bundles them.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Update banner and Settings → About & updates

**Files:**
- Create: `src/utils/updateView.js`, `src/hooks/useUpdates.js`, `tests/updateView.test.mjs`
- Rename: `src/components/UpdateBanner.jsx` → `src/components/ReleaseLinkBanner.jsx` (`git mv`; only the function name changes)
- Create (new content): `src/components/UpdateBanner.jsx`
- Modify: `src/components/ui.jsx` (append `ProgressBar`), `src/components/SettingsPage.jsx` (imports; new `AboutSection`; render it after the "Your data" section), `src/styles/app.css` (after the `.update-banner-actions` rule, around line 1515)

**Interfaces:**
- Consumes:
  - Task 2's `window.calendashDesktop.updates`;
  - the state shapes from Task 1.
- Produces:
  - `bannerView(state) → null | { text, version, action?: "download"|"install", label?, progress? }`;
  - `statusView(state) → { text, action?: "download"|"install", label?, progress? }`;
  - `useUpdates() → { supported, state, check, download, install }`;
  - `ProgressBar({ value, label })`.

- [ ] **Step 1: Write the failing view tests**

Create `tests/updateView.test.mjs`:

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { bannerView, statusView } from "../src/utils/updateView.js";

const CHECK_ERROR = "Couldn't check for updates. Check your internet connection and try again.";
const DOWNLOAD_ERROR = "The update didn't download. Try again.";

test("banner: available offers Update", () => {
  assert.deepEqual(bannerView({ status: "available", version: "2.1.0" }), {
    text: "CalenDash 2.1.0 is available", version: "2.1.0", action: "download", label: "Update",
  });
});

test("banner: downloading shows the progress, with no button", () => {
  assert.deepEqual(bannerView({ status: "downloading", version: "2.1.0", percent: 64 }), {
    text: "Downloading 2.1.0", version: "2.1.0", progress: 64,
  });
});

test("banner: ready offers Restart to update", () => {
  assert.deepEqual(bannerView({ status: "ready", version: "2.1.0" }), {
    text: "Ready to install", version: "2.1.0", action: "install", label: "Restart to update",
  });
});

test("banner: a failed download offers Try again", () => {
  assert.deepEqual(bannerView({ status: "error", during: "download", version: "2.1.0", message: DOWNLOAD_ERROR }), {
    text: DOWNLOAD_ERROR, version: "2.1.0", action: "download", label: "Try again",
  });
});

test("banner stays hidden for quiet states and check errors", () => {
  for (const s of [null, undefined, { status: "idle" }, { status: "checking" }, { status: "up-to-date" },
    { status: "unsupported" }, { status: "error", during: "check", message: CHECK_ERROR }]) {
    assert.equal(bannerView(s), null);
  }
});

test("settings status covers every state", () => {
  assert.deepEqual(statusView({ status: "idle" }), { text: "" });
  assert.deepEqual(statusView({ status: "checking" }), { text: "Checking for updates…" });
  assert.deepEqual(statusView({ status: "up-to-date" }), { text: "You're up to date." });
  assert.deepEqual(statusView({ status: "available", version: "2.1.0" }), { text: "CalenDash 2.1.0 is available.", action: "download", label: "Update" });
  assert.deepEqual(statusView({ status: "downloading", version: "2.1.0", percent: 30 }), { text: "Downloading 2.1.0… 30%", progress: 30 });
  assert.deepEqual(statusView({ status: "ready", version: "2.1.0" }), { text: "CalenDash 2.1.0 is ready to install.", action: "install", label: "Restart to update" });
  assert.deepEqual(statusView({ status: "error", during: "check", message: CHECK_ERROR }), { text: CHECK_ERROR });
  assert.deepEqual(statusView({ status: "error", during: "download", version: "2.1.0", message: DOWNLOAD_ERROR }), { text: DOWNLOAD_ERROR, action: "download", label: "Try again" });
  assert.deepEqual(statusView(null), { text: "" });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test 2>&1 | grep -E "updateView|ERR_MODULE_NOT_FOUND|^ℹ (pass|fail)"`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/utils/updateView.js`.

- [ ] **Step 3: Write `src/utils/updateView.js`**

```js
/** What the update banner and Settings show for each update state (see electron/updateState.js). */

export function bannerView(state) {
  switch (state?.status) {
    case "available":
      return { text: `CalenDash ${state.version} is available`, version: state.version, action: "download", label: "Update" };
    case "downloading":
      return { text: `Downloading ${state.version}`, version: state.version, progress: state.percent };
    case "ready":
      return { text: "Ready to install", version: state.version, action: "install", label: "Restart to update" };
    case "error":
      // Check errors stay in Settings; only a failed download interrupts the page.
      return state.during === "download"
        ? { text: state.message, version: state.version, action: "download", label: "Try again" }
        : null;
    default:
      return null;
  }
}

export function statusView(state) {
  switch (state?.status) {
    case "checking":
      return { text: "Checking for updates…" };
    case "up-to-date":
      return { text: "You're up to date." };
    case "available":
      return { text: `CalenDash ${state.version} is available.`, action: "download", label: "Update" };
    case "downloading":
      return { text: `Downloading ${state.version}… ${state.percent}%`, progress: state.percent };
    case "ready":
      return { text: `CalenDash ${state.version} is ready to install.`, action: "install", label: "Restart to update" };
    case "error":
      return state.during === "download"
        ? { text: state.message, action: "download", label: "Try again" }
        : { text: state.message };
    default:
      return { text: "" };
  }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npm test 2>&1 | grep -E "^ℹ (tests|pass|fail)"`
Expected: all tests pass (164 plus 6 = 170).

- [ ] **Step 5: Write the hook `src/hooks/useUpdates.js`**

```js
import { useEffect, useState } from "react";

// Set by the desktop app's preload; missing in the browser version.
const api = typeof window !== "undefined" ? window.calendashDesktop?.updates ?? null : null;
const supported = !!api?.supported;

/** The desktop app's update state, kept current. `supported` is false on Mac, in dev and in the browser. */
export function useUpdates() {
  const [state, setState] = useState(null);

  useEffect(() => {
    if (!supported) return undefined;
    let alive = true;
    api.getState().then((next) => { if (alive) setState(next); });
    const unsubscribe = api.onState((next) => { if (alive) setState(next); });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  return {
    supported,
    state,
    check: () => api?.check(),
    download: () => api?.download(),
    install: () => api?.install(),
  };
}
```

- [ ] **Step 6: Add `ProgressBar` to the end of `src/components/ui.jsx`**

```jsx
export function ProgressBar({ value, label }) {
  const v = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  return (
    <div className="update-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v}>
      <span className="update-progress-fill" style={{ width: `${v}%` }} />
    </div>
  );
}
```

- [ ] **Step 7: Split the banner**

Run: `git mv src/components/UpdateBanner.jsx src/components/ReleaseLinkBanner.jsx`

In `src/components/ReleaseLinkBanner.jsx`, change only the export line from `export default function UpdateBanner({ overrideVersion, overrideRelease }) {` to:

```jsx
/** Mac (and dev builds): says a new release exists and links to the download page. */
export default function ReleaseLinkBanner({ overrideVersion, overrideRelease }) {
```

Create `src/components/UpdateBanner.jsx`:

```jsx
import { useState } from "react";
import { LuSparkles, LuX } from "react-icons/lu";
import { Button, IconButton, ProgressBar } from "./ui.jsx";
import { useUpdates } from "../hooks/useUpdates.js";
import { bannerView } from "../utils/updateView.js";
import ReleaseLinkBanner from "./ReleaseLinkBanner.jsx";

const DISMISS_KEY_PREFIX = "calendash-dismissed-update-";

function isDismissed(version) {
  try {
    return !!localStorage.getItem(DISMISS_KEY_PREFIX + version);
  } catch {
    return false;
  }
}

/** Windows desktop app: update in place. Everywhere else: link to the download page. */
export default function UpdateBanner() {
  const updates = useUpdates();
  return updates.supported ? <UpdaterBanner updates={updates} /> : <ReleaseLinkBanner />;
}

function UpdaterBanner({ updates }) {
  const [hidden, setHidden] = useState(null);
  const view = bannerView(updates.state);
  if (!view || hidden === view.version || isDismissed(view.version)) return null;

  // Hiding is per version; a download keeps running while the banner is hidden.
  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY_PREFIX + view.version, "1");
    } catch {
      /* ignore */
    }
    setHidden(view.version);
  };
  const act = view.action === "install" ? updates.install : updates.download;

  return (
    <div className="update-banner-wrap">
      <div className="update-banner" role="status" aria-live="polite">
        <div className="update-banner-text">
          <LuSparkles aria-hidden="true" style={{ color: "var(--accent)" }} />
          <span>{view.text}</span>
          {view.progress != null && <ProgressBar value={view.progress} label={`Downloading ${view.version}`} />}
          {view.progress != null && <span className="update-banner-percent">{view.progress}%</span>}
        </div>
        <div className="update-banner-actions">
          {view.action && <Button size="sm" variant="primary" onClick={act}>{view.label}</Button>}
          <IconButton label="Hide update banner" className="icon-btn-sm" onClick={dismiss}>
            <LuX />
          </IconButton>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 8: Add About & updates to `src/components/SettingsPage.jsx`**

Change the existing `./ui.jsx` import line to include `ProgressBar`, and add two imports below it:

```jsx
import { Button, Field, Switch, IconButton, EmptyState, Segmented, ConfirmButton, ProgressBar } from "./ui.jsx";
import { useUpdates } from "../hooks/useUpdates.js";
import { statusView } from "../utils/updateView.js";
```

Add this component above `export default function SettingsPage`:

```jsx
const RELEASES_URL = "https://github.com/juju20081126-boop/CalenDash/releases/latest";

function AboutSection() {
  const updates = useUpdates();
  const desktop = typeof window !== "undefined" ? window.calendashDesktop : null;
  const title = desktop?.version ? `CalenDash ${desktop.version}` : "CalenDash";

  if (!updates.supported) {
    const openReleases = () => (desktop?.openExternal ? desktop.openExternal(RELEASES_URL) : window.open(RELEASES_URL, "_blank", "noopener"));
    return (
      <Section title="About & updates" desc={title}>
        <div className="data-actions">
          <Button variant="secondary" icon={<LuDownload />} onClick={openReleases}>Download the latest version</Button>
        </div>
      </Section>
    );
  }

  const status = updates.state?.status;
  const view = statusView(updates.state);
  const busy = status === "checking" || status === "downloading" || status === "ready";
  return (
    <Section title="About & updates" desc={title}>
      <div className="data-actions">
        <Button variant="secondary" icon={<LuRefreshCw />} onClick={updates.check} disabled={busy}>Check for updates</Button>
        {view.action && (
          <Button variant="primary" onClick={view.action === "install" ? updates.install : updates.download}>{view.label}</Button>
        )}
      </div>
      {view.text && (
        <div className="update-status" role="status">
          <span>{view.text}</span>
          {view.progress != null && <ProgressBar value={view.progress} label="Update download" />}
        </div>
      )}
    </Section>
  );
}
```

Render `<AboutSection />` as the last child of the settings page's outer `<div>`, directly after the closing `</Section>` of "Your data".

- [ ] **Step 9: Add the styles to `src/styles/app.css`** (after the `.update-banner-actions` rule)

```css
.update-banner-percent { font-variant-numeric: tabular-nums; color: var(--ink-2); font-weight: 400; }
.update-progress {
  flex: 1;
  min-width: 80px;
  max-width: 240px;
  height: 6px;
  border-radius: 999px;
  background: var(--fill-strong);
  overflow: hidden;
}
.update-progress-fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--ink);
  transition: width 0.3s ease;
}
.update-status {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 12px;
  font-size: 0.875rem;
  color: var(--ink-2);
}
```

Also check that `.update-banner-text` is allowed to grow, so the progress bar has room. Add `flex: 1; min-width: 0;` to the existing `.update-banner-text` rule.

- [ ] **Step 10: Lint, tests, build**

Run: `npm run lint`, then `npm test 2>&1 | grep -E "^ℹ (tests|pass|fail)"`, then `npm run build`
Expected: lint is clean, 170 tests pass, and the build succeeds.

- [ ] **Step 11: Install and look at it in the app**

Run (PowerShell): `$out = "" | & cmd.exe /c ".\update.bat"; $out | Select-Object -Last 3`. Expected: `CalenDash 2.0.0 is installed and open.`

Then close the app and reopen it with the debugging port:

```powershell
Get-Process -Name CalenDash -ErrorAction SilentlyContinue | ForEach-Object { $_.CloseMainWindow() | Out-Null }
Start-Sleep -Seconds 3
Start-Process "$env:LOCALAPPDATA\Programs\calendash\CalenDash.exe" -ArgumentList "--remote-debugging-port=9223"
```

After 15 seconds, open Settings, scroll to the section and screenshot it in both themes. Use a short Node script, with `<scratch>` being this session's scratchpad directory:

```js
// node --input-type=module -e "<this>"
import { connectToApp, sleep } from "./tests/update-e2e/cdp.mjs";
const app = await connectToApp(9223);
const out = process.env.SHOTS; // run with SHOTS=<scratch>
await app.evaluate(`[...document.querySelectorAll('.nav-item')].find(b => b.innerText.includes('Settings')).click(), true`);
await sleep(800);
await app.evaluate(`[...document.querySelectorAll('.settings-title')].find(h => h.innerText === 'About & updates').scrollIntoView({ block: 'center' }), true`);
await sleep(400);
console.log(await app.evaluate(`document.querySelector('.update-status')?.innerText || '(no status)'`));
await app.screenshot(`${out}/about-light.png`);
await app.evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' })), true`);
await sleep(800);
await app.screenshot(`${out}/about-dark.png`);
await app.evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' })), true`);
app.close();
```

Expected:
- the status line reads "Couldn't check for updates. Check your internet connection and try again." while the repo is private;
- clicking **Check for updates** shows "Checking for updates…" and then the same message;
- the screenshots show the section correctly in light and dark mode;
- there's no update banner, because check errors stay in Settings.

Leave the theme as it was, then close the app.

- [ ] **Step 12: Commit**

```bash
git add src/utils/updateView.js src/hooks/useUpdates.js tests/updateView.test.mjs src/components/UpdateBanner.jsx src/components/ReleaseLinkBanner.jsx src/components/ui.jsx src/components/SettingsPage.jsx src/styles/app.css
git commit -m "Show update progress in a banner and in Settings

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Installer wizard

**Files:**
- Create: `build/installer.nsh`, `build/installerSidebar.svg`, `build/installerSidebar.bmp`, `tests/update-e2e/installer-wizard.ps1`
- Modify: `package.json` (`build.nsis`)

**Interfaces:**
- Consumes: nothing from earlier tasks. It just has to be built after Task 3, so the installed app keeps the new screens.
- Produces:
  - a `release\CalenDash Setup <version>.exe` wizard;
  - `tests/update-e2e/installer-wizard.ps1 -Installer <path> -OutDir <dir>`.

- [ ] **Step 1: Write `build/installer.nsh`**

```nsis
; CalenDash installer pages (electron-builder includes build/installer.nsh automatically).

; Show the standard Welcome page before installing.
!macro customWelcomePage
  !insertmacro MUI_PAGE_WELCOME
!macroend

; Always install just for this user: no "just me / everyone" page and no admin prompt.
!macro customInstallMode
  StrCpy $isForceCurrentInstall "1"
!macroend
```

- [ ] **Step 2: Write the sidebar artwork source `build/installerSidebar.svg`**

```svg
<svg xmlns="http://www.w3.org/2000/svg" width="164" height="314" viewBox="0 0 164 314">
  <!-- Installer wizard sidebar (164x314). Rendered to build/installerSidebar.bmp. -->
  <rect width="164" height="314" fill="#131313"/>
  <g transform="translate(22 48) scale(1.2)">
    <rect x="21" y="25" width="58" height="54" rx="10" fill="#ffffff"/>
    <path d="M31 25 H69 A10 10 0 0 1 79 35 V40 H21 V35 A10 10 0 0 1 31 25 Z" fill="#d4d4d8"/>
    <rect x="33" y="18" width="7" height="15" rx="3.5" fill="#ffffff" stroke="#131313" stroke-width="2.5"/>
    <rect x="60" y="18" width="7" height="15" rx="3.5" fill="#ffffff" stroke="#131313" stroke-width="2.5"/>
    <rect x="33" y="54" width="34" height="10" rx="5" fill="#131313"/>
  </g>
  <text x="82" y="186" text-anchor="middle" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="21" font-weight="600" fill="#ffffff">CalenDash</text>
  <text x="82" y="208" text-anchor="middle" font-family="Segoe UI, Inter, Arial, sans-serif" font-size="11.5" fill="#a3a3a8">Calendar &amp; tasks</text>
</svg>
```

- [ ] **Step 3: Render it to a 24-bit BMP**

Render the SVG to a 164×314 PNG with the Playwright browser tool. Use `page.setContent` with the SVG inline, and take an element screenshot with `scale: "css"`, saved as `<scratch>/installerSidebar.png`. Then convert it in PowerShell:

```powershell
Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Bitmap]::FromFile("<scratch>\installerSidebar.png")
$bmp = New-Object System.Drawing.Bitmap 164, 314, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::FromArgb(19, 19, 19))
$g.DrawImage($src, 0, 0, 164, 314)
$bmp.Save("C:\Users\justi\AI powered Calander\build\installerSidebar.bmp", [System.Drawing.Imaging.ImageFormat]::Bmp)
$g.Dispose(); $bmp.Dispose(); $src.Dispose()
$check = [System.Drawing.Bitmap]::FromFile("C:\Users\justi\AI powered Calander\build\installerSidebar.bmp"); "$($check.Width)x$($check.Height) $($check.PixelFormat)"; $check.Dispose()
```

Expected: `164x314 Format24bppRgb`. Open the PNG to check it visually: the white page with its dash, and "CalenDash" underneath.

- [ ] **Step 4: Switch `package.json` `build.nsis` to the wizard**

```json
    "nsis": {
      "oneClick": false,
      "perMachine": false,
      "allowToChangeInstallationDirectory": false,
      "runAfterFinish": true,
      "installerSidebar": "build/installerSidebar.bmp",
      "uninstallerSidebar": "build/installerSidebar.bmp",
      "createDesktopShortcut": true,
      "createStartMenuShortcut": true,
      "shortcutName": "CalenDash"
    },
```

- [ ] **Step 5: Write `tests/update-e2e/installer-wizard.ps1`**

```powershell
# Runs the CalenDash installer with its wizard, screenshots each page and clicks through it.
# Usage: powershell -ExecutionPolicy Bypass -File tests\update-e2e\installer-wizard.ps1 -Installer <exe> -OutDir <dir>
param([Parameter(Mandatory)] [string]$Installer, [Parameter(Mandatory)] [string]$OutDir)

Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Drawing
Add-Type -Namespace Native -Name Dpi -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();'
[Native.Dpi]::SetProcessDPIAware() | Out-Null
$A = [System.Windows.Automation.AutomationElement]
$Tree = [System.Windows.Automation.TreeScope]

function Find-SetupWindow {
  for ($i = 0; $i -lt 60; $i++) {
    $win = $A::RootElement.FindAll($Tree::Children, [System.Windows.Automation.Condition]::TrueCondition) |
      Where-Object { $_.Current.Name -like "*CalenDash*Setup*" } | Select-Object -First 1
    if ($win) { return $win }
    Start-Sleep -Milliseconds 500
  }
  throw "The CalenDash Setup window never appeared."
}

function Save-Shot($win, $name) {
  $r = $win.Current.BoundingRectangle
  $bmp = New-Object System.Drawing.Bitmap ([int]$r.Width), ([int]$r.Height)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen([int]$r.X, [int]$r.Y, 0, 0, $bmp.Size)
  $bmp.Save((Join-Path $OutDir $name), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
  Write-Host "saved $name"
}

function Find-Button($win, $label) {
  $cond = New-Object System.Windows.Automation.AndCondition(
    (New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)),
    (New-Object System.Windows.Automation.PropertyCondition($A::NameProperty, $label)))
  return $win.FindFirst($Tree::Descendants, $cond)
}

function Wait-Button($win, $label, $seconds) {
  for ($i = 0; $i -lt ($seconds * 4); $i++) {
    $b = Find-Button $win $label
    if ($b -and $b.Current.IsEnabled) { return $b }
    Start-Sleep -Milliseconds 250
  }
  throw "No enabled '$label' button after $seconds s."
}

function Click($button) {
  $button.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
}

New-Item -ItemType Directory -Force $OutDir | Out-Null
$proc = Start-Process -FilePath $Installer -PassThru
$win = Find-SetupWindow
Start-Sleep -Milliseconds 800
Save-Shot $win "wizard-1-welcome.png"
Click (Wait-Button $win "Install" 10)
Start-Sleep -Milliseconds 400
Save-Shot $win "wizard-2-installing.png"
$finish = Wait-Button $win "Finish" 180
Start-Sleep -Milliseconds 500
Save-Shot $win "wizard-3-finish.png"
Click $finish
$proc.WaitForExit(30000) | Out-Null
Write-Host "Installer exit code: $($proc.ExitCode)"
```

If the Welcome page's button is labelled `Next >` rather than `Install`, change only the label in the `Wait-Button` call. Electron-builder's MUI build normally relabels the last button before installing as `Install`. Note what it actually was.

- [ ] **Step 6: Build and run the wizard over the existing install**

Close the installed app first (`CloseMainWindow` as in Task 2 Step 8). Record the data folder:

```powershell
$ls = Get-ChildItem "$env:APPDATA\calendash\Local Storage\leveldb"; "before: $($ls.Count) files, $(($ls | Measure-Object Length -Sum).Sum) bytes"
```

Run: `npm run dist`
Then run (PowerShell): `powershell -ExecutionPolicy Bypass -File tests\update-e2e\installer-wizard.ps1 -Installer ".\release\CalenDash Setup 2.0.0.exe" -OutDir "<scratch>"`

Expected:
- three screenshots: Welcome with the sidebar artwork and an Install button; Installing with a progress bar; Finish with "Run CalenDash" checked;
- no UAC prompt;
- exit code 0;
- CalenDash opens after Finish.

Then check:

```powershell
$ls = Get-ChildItem "$env:APPDATA\calendash\Local Storage\leveldb"; "after: $($ls.Count) files, $(($ls | Measure-Object Length -Sum).Sum) bytes"
Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*" | Where-Object DisplayName -like "CalenDash*" | Select-Object DisplayName, DisplayVersion, InstallLocation
Get-ItemProperty "HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*" -ErrorAction SilentlyContinue | Where-Object DisplayName -like "CalenDash*" | Measure-Object | Select-Object -ExpandProperty Count
```

Expected:
- the data folder is about the same size (not reset);
- there's exactly **one** per-user `CalenDash` entry at `...\Programs\calendash`;
- the per-machine count is `0`.

View all three screenshots.

- [ ] **Step 7: Check that silent installs still work**

Run (PowerShell): `$out = "" | & cmd.exe /c ".\update.bat"; $out | Select-Object -Last 3`
Expected: `CalenDash 2.0.0 is installed and open.`, with no wizard window.

- [ ] **Step 8: Lint, tests, commit**

Run: `npm run lint` and `npm test 2>&1 | grep -E "^ℹ (tests|pass|fail)"`. Expected: clean, 170 pass.

```bash
git add build/installer.nsh build/installerSidebar.svg build/installerSidebar.bmp package.json tests/update-e2e/installer-wizard.ps1
git commit -m "Turn the installer into a Welcome, Installing, Finish wizard

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: End-to-end update test and docs

**Files:**
- Create: `tests/update-e2e/serve-feed.mjs`, `tests/update-e2e/drive-app.mjs`
- Modify: `.gitignore`, `vite.config.js`, `README.md` (the "Download the Desktop App" section, around line 31), `HANDOFF.md` (the release steps, around line 93)

**Interfaces:**
- Consumes:
  - Task 2's `connectToApp`, `sleep` and the `CALENDASH_UPDATE_URL` override;
  - Task 3's banner markup: `.update-banner`, its buttons labelled `Update` and `Restart to update`, and `[role=progressbar]` with `aria-valuenow`.
- Produces: the evidence for Done item 3, plus the documentation.

- [ ] **Step 1: Ignore the test build**

Add to `.gitignore` under `# Packaging`:

```
release-test/
```

In `vite.config.js`, change `watch: { ignored: ['**/release/**'] }` to:

```js
      watch: { ignored: ['**/release/**', '**/release-test/**'] },
```

- [ ] **Step 2: Write the test feed server `tests/update-e2e/serve-feed.mjs`**

```js
/**
 * Serves a local update feed (latest.yml + installer) for the end-to-end update test.
 * It sends the installer slowly so the progress bar is visible, and returns 404 for .blockmap
 * files so electron-updater falls back to one full download.
 * Usage: node tests/update-e2e/serve-feed.mjs <folder> [port=47400] [MB per second=15]
 */
import http from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const [folder, portArg = "47400", rateArg = "15"] = process.argv.slice(2);
if (!folder) {
  console.error("Usage: node tests/update-e2e/serve-feed.mjs <folder> [port] [MB per second]");
  process.exit(1);
}
const bytesPerSecond = Number(rateArg) * 1024 * 1024;
const base = path.resolve(folder);

function resolveFile(name) {
  // latest.yml names the installer "CalenDash-Setup-x.exe"; the built file is "CalenDash Setup x.exe".
  for (const candidate of [name, name.replaceAll("-", " ")]) {
    const file = path.join(base, candidate);
    // path.join resolves "..", so this keeps every request inside the feed folder.
    if (path.dirname(file) === base && existsSync(file)) return file;
  }
  return null;
}

http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname.slice(1));
  const file = name.endsWith(".blockmap") ? null : resolveFile(name);
  console.log(`${req.method} /${name} -> ${file ? "200" : "404"}`);
  if (!file) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { "Content-Length": statSync(file).size, "Content-Type": "application/octet-stream" });
  const stream = createReadStream(file, { highWaterMark: 256 * 1024 });
  stream.on("data", (chunk) => {
    stream.pause();
    res.write(chunk);
    setTimeout(() => stream.resume(), (chunk.length / bytesPerSecond) * 1000);
  });
  stream.on("end", () => res.end());
}).listen(Number(portArg), "127.0.0.1", () => {
  console.log(`Update feed on http://127.0.0.1:${portArg}/ serving ${base}`);
});
```

- [ ] **Step 3: Write the app driver `tests/update-e2e/drive-app.mjs`**

```js
/**
 * Clicks through an in-app update in the running desktop app and screenshots each step.
 * Usage: node tests/update-e2e/drive-app.mjs <debug port> <expected new version> <screenshot folder>
 */
import path from "node:path";
import process from "node:process";
import { connectToApp } from "./cdp.mjs";

const [port, version, outDir] = process.argv.slice(2);
const banner = "(document.querySelector('.update-banner')?.innerText || '')";
const clickButton = (label) =>
  `[...document.querySelectorAll('.update-banner button')].find((b) => b.innerText.trim() === ${JSON.stringify(label)}).click()`;

const app = await connectToApp(Number(port), { timeoutMs: 60_000 });

await app.waitFor(`${banner}.includes(${JSON.stringify(`CalenDash ${version} is available`)})`, 60_000);
await app.screenshot(path.join(outDir, "update-1-available.png"));
console.log("Banner: available");

await app.evaluate(`${clickButton("Update")}, true`);
const seen = await app.waitFor(
  `(() => { const bar = document.querySelector('.update-banner [role=progressbar]');
            const v = bar ? Number(bar.getAttribute('aria-valuenow')) : -1;
            return v >= 15 && v <= 85 ? v : 0; })()`,
  120_000,
);
await app.screenshot(path.join(outDir, "update-2-downloading.png"));
console.log(`Banner: downloading, progress bar at ${seen}%`);

await app.waitFor(`${banner}.includes('Ready to install')`, 300_000);
await app.screenshot(path.join(outDir, "update-3-ready.png"));
console.log("Banner: ready to install");

// Clicked after a short delay so this call returns before the app quits.
await app.evaluate(`setTimeout(() => ${clickButton("Restart to update")}, 200), true`);
app.close();
console.log("Clicked Restart to update");
```

- [ ] **Step 4: Build the test 2.0.1 feed**

Run: `npm run build && npx electron-builder --config.extraMetadata.version=2.0.1 --config.directories.output=release-test --publish never`
Then run: `cat release-test/latest.yml && ls release-test`
Expected: `version: 2.0.1` and `url: CalenDash-Setup-2.0.1.exe`, with `CalenDash Setup 2.0.1.exe` present.

- [ ] **Step 5: Run the update end to end**

Make sure the installed app is the normal 2.0.0 build, with the updater from Tasks 2–4, then close it:

```powershell
(Get-Item "$env:LOCALAPPDATA\Programs\calendash\CalenDash.exe").VersionInfo.ProductVersion   # expect 2.0.0
Get-Process -Name CalenDash -ErrorAction SilentlyContinue | ForEach-Object { $_.CloseMainWindow() | Out-Null }
$ls = Get-ChildItem "$env:APPDATA\calendash\Local Storage\leveldb"; "before: $($ls.Count) files, $(($ls | Measure-Object Length -Sum).Sum) bytes"
```

Start the feed in the background: `node tests/update-e2e/serve-feed.mjs release-test 47400 15`.

Launch the app pointed at it (PowerShell):

```powershell
$env:CALENDASH_UPDATE_URL = "http://127.0.0.1:47400/"
Start-Process "$env:LOCALAPPDATA\Programs\calendash\CalenDash.exe" -ArgumentList "--remote-debugging-port=9223"
Remove-Item Env:CALENDASH_UPDATE_URL
```

Run: `node tests/update-e2e/drive-app.mjs 9223 2.0.1 "<scratch>"`
Expected output: `Banner: available`, then `Banner: downloading, progress bar at NN%`, then `Banner: ready to install`, then `Clicked Restart to update`. The feed log shows `GET /latest.yml -> 200` and `GET /CalenDash-Setup-2.0.1.exe -> 200`.

Wait for the app to come back, then check it:

```powershell
for ($i = 0; $i -lt 120; $i++) { if (Get-Process -Name CalenDash -ErrorAction SilentlyContinue | Where-Object MainWindowTitle) { break }; Start-Sleep -Seconds 1 }
Get-Process -Name CalenDash | Where-Object MainWindowTitle | Select-Object Id, MainWindowTitle, StartTime
(Get-Item "$env:LOCALAPPDATA\Programs\calendash\CalenDash.exe").VersionInfo.ProductVersion   # expect 2.0.1
$ls = Get-ChildItem "$env:APPDATA\calendash\Local Storage\leveldb"; "after: $($ls.Count) files, $(($ls | Measure-Object Length -Sum).Sum) bytes"
```

Expected:
- CalenDash reopened by itself;
- the version is `2.0.1`;
- the data folder is about the same size.

View the three screenshots. Stop the feed server.

- [ ] **Step 6: Put the normal build back**

Close the app, then run (PowerShell): `$out = "" | & cmd.exe /c ".\update.bat"; $out | Select-Object -Last 3`. Then check that the version is `2.0.0` again:

```powershell
(Get-Item "$env:LOCALAPPDATA\Programs\calendash\CalenDash.exe").VersionInfo.ProductVersion
```

**If the 2.0.0 installer refuses to install over 2.0.1:**
1. Close the app.
2. Uninstall CalenDash from Settings → Apps (the data in `%APPDATA%\calendash` stays).
3. Run `update.bat` again.
4. Check the data folder size again afterwards.

- [ ] **Step 7: Document shipping an update**

In `README.md`, at the end of the "Download the Desktop App" section, add:

```markdown
### Updates

On Windows, CalenDash checks for a new version each time it starts. When one is out, a banner offers
**Update**: it downloads inside the app with a progress bar, then **Restart to update** installs it and
reopens CalenDash. You can also check any time in **Settings → About & updates**. On Mac, the banner
links to the download page instead (unsigned Mac apps can't update themselves).
```

In `HANDOFF.md`, after the "Tag from `master`" step, add:

```markdown
**Shipping an update later:** bump `version` in `package.json` (for example `2.0.1`), commit, merge into
`master`, tag `v2.0.1` from `master` and push the tag. CI builds a draft with the `.exe`, `latest.yml`
and `.blockmap`; publish it. Installed Windows apps offer the update on their next launch. This only
works once the repo is public and the release is published (drafts and private repos look like
"Couldn't check for updates").
```

Also update HANDOFF's packaging note, which says the app contains zero `node_modules`. It now contains only `electron-updater` and its dependencies.

- [ ] **Step 8: Lint, tests, commit**

Run: `npm run lint` and `npm test 2>&1 | grep -E "^ℹ (tests|pass|fail)"`. Expected: clean, 170 pass. Also run `git status --short` and confirm that `release-test/` doesn't appear.

```bash
git add .gitignore vite.config.js tests/update-e2e/serve-feed.mjs tests/update-e2e/drive-app.mjs README.md HANDOFF.md
git commit -m "Test an in-app update end to end and document shipping updates

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Final report

One row per "Done when" item in the spec (1–8), marked:
- ✅ verified, with the evidence (command output or a screenshot path);
- ⚠️ not verified, with the reason;
- ❌ failed.

Then list the commit hashes.
