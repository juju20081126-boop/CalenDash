# CalenDash: In-App Updates and an Installer Wizard — Design

**Date:** 2026-10-15
**Status:** Draft for review
**Ships in:** 2.0.0, before the first desktop release (branch `desktop-app`)

## Goal

Two changes to the Windows desktop app:

1. **An Update button in the app.** CalenDash checks GitHub for a newer release. When one exists, an **Update** button downloads it with a progress bar inside the app, then **Restart to update** installs it and reopens the app. No terminal and no download page.
2. **An installer with a real window.** Running the `.exe` shows a wizard: **Welcome**, then **Installing** with a progress bar, then **Finish** with an "Open CalenDash" checkbox. That replaces today's one-click installer.

## Done when

Each item is shown with evidence (test output, screenshot or command output), not just claimed.

1. `npm test` and `npm run lint` pass, including the new tests listed under Testing.
2. The packaged `app.asar` contains `dist/`, `electron/`, `server/`, `package.json`, and in `node_modules` only `electron-updater` and the packages it depends on. No React or other front-end libraries. A trimmed listing is pasted.
3. **The real update runs end to end on this PC** against a local test server:
   - the installed 2.0.0 app shows "CalenDash 2.0.1 is available";
   - **Update** shows the progress bar moving;
   - **Restart to update** closes the app, installs silently and reopens it;
   - the installed app is then 2.0.1, and the saved data is still there.

   Screenshots of each step are attached.
4. The installer wizard shows Welcome (with the CalenDash sidebar artwork), Installing (with a progress bar) and Finish (with "Open CalenDash" checked). There's no admin prompt and no "just me / everyone" page. Show a screenshot of each page.
5. Installing the wizard build over the existing one-click install upgrades it in place, keeps the data and leaves only one entry in Settings → Apps.
6. The Settings page shows **About & updates**, with the version, **Check for updates** and the update status. Show screenshots in light and dark mode.
7. With no network, or while the repo is private, **Check for updates** shows a plain-English "Couldn't check for updates" message. Nothing crashes.
8. The README and HANDOFF explain how to ship an update: bump the version, tag, publish the draft.

## Decisions already made

| Decision | Choice | Why |
|---|---|---|
| Update source | **GitHub releases** | Justin's call. Works for everyone who installs CalenDash, not only from source. |
| Update flow | **Check quietly, ask, then download** | Justin's call. Nothing downloads until the user clicks **Update**. Once downloaded, it installs on **Restart to update** or the next time the app quits. |
| Library | **`electron-updater` 6.8.9**, pinned exactly | Justin's call, over writing our own. It's the standard Electron updater: it checks the checksum in `latest.yml` and runs the installer correctly. 6.8.9 came out 2026-06-05 (6.8.10 is under two weeks old). |
| Mac | **Download page only** | macOS won't install updates for an unsigned app. Mac keeps today's banner, which links to the download page. |
| Installer | **Wizard, always per-user** | Justin's call. No admin prompt and no folder choice. Silent installs (`update.bat`, in-app updates) skip the wizard. |

## 1. How updating works

```
GitHub release (latest.yml + Setup .exe)
        ▲ check / download
electron/updater.js  ── electron-updater (main process)
        │ state over IPC ("calendash:update-state")
electron/preload.cjs ── window.calendashDesktop.updates
        │
src/hooks/useUpdates.js ── UpdateBanner + Settings "About & updates"
```

- **`electron/updateState.js`** (new, pure, no Electron imports, unit-tested) holds:
  - the update **states**: `unsupported`, `idle`, `checking`, `available {version}`, `up-to-date`, `downloading {version, percent}`, `ready {version}`, `error {message, during}`;
  - `nextState(state, event)`, which turns `electron-updater` events into those states;
  - `feedOverride(url)`, which accepts a test feed URL **only** when it's `http(s)` on `localhost` or `127.0.0.1`.
- **`electron/updater.js`** (new) connects `electron-updater` to those states:
  - It sets `autoDownload = false` and `autoInstallOnAppQuit = true`.
  - It checks once, about 10 seconds after the window opens, and again whenever the user clicks **Check for updates**.
  - **Download** calls `downloadUpdate()`, and **Restart to update** calls `quitAndInstall(true, true)`. That runs the installer silently and reopens the app.
  - It sends every state change to the window.
- **It's active only when it can work:** the app must be packaged and running on Windows. Otherwise the state is `unsupported`, and the screen falls back to today's GitHub check plus the download link.
- **Test feed:** when `CALENDASH_UPDATE_URL` is set and passes `feedOverride`, the updater uses `setFeedURL({ provider: "generic", url })`. Any other value is ignored, with a console warning.
- **`electron/preload.cjs`** adds `calendashDesktop.updates`:
  - `getState()`;
  - `check()`;
  - `download()`;
  - `install()`;
  - `onState(callback)`, which returns an unsubscribe function.

  These calls only send requests to the main process. They expose no other Node or Electron access.
- **Errors in plain English:**
  - a failed check (offline, or a 404 while the repo is private) says: "Couldn't check for updates. Check your internet connection and try again.";
  - a failed download says: "The update didn't download. Try again.";
  - the technical detail goes to the console only.

## 2. What you see

- **Banner** (`UpdateBanner.jsx`, at the top of every page). The current version is replaced on Windows by the update states:
  - **available:** "CalenDash 2.1.0 is available", with **Update** and ✕;
  - **downloading:** "Downloading 2.1.0", with a progress bar and the percentage;
  - **ready:** "Ready to install", with **Restart to update**;
  - **error** (download): the message, with **Try again**;
  - ✕ hides the banner for that version (the existing `calendash-dismissed-update-<version>` key). A download keeps running while the banner is hidden. The banner doesn't appear for `checking`, `up-to-date` or check errors; those show only in Settings.
- **Settings → About & updates** (new section in `SettingsPage.jsx`):
  - the line "CalenDash 2.0.0";
  - a **Check for updates** button;
  - one status line: "You're up to date", "Checking…", "2.1.0 is available [Update]", the progress bar, "Ready to install [Restart to update]", or the error.
  - On Mac and in the browser version, it shows the version and a **Download the latest version** link instead.
- **Styling:** both use the existing `Button`, the app's tokens, and a thin progress bar in `app.css`. They work in light and dark mode and at 390 px.

## 3. Installer wizard

- **`package.json` → `nsis`:**
  - `oneClick: false`;
  - `perMachine: false`;
  - `allowToChangeInstallationDirectory: false`;
  - `runAfterFinish: true`;
  - `installerSidebar` and `uninstallerSidebar`: `build/installerSidebar.bmp`;
  - the shortcut settings stay as they are.
- **`build/installer.nsh`** (new; electron-builder includes it automatically):
  - `customWelcomePage` adds the standard Welcome page;
  - `customInstallMode` sets `$isForceCurrentInstall` to `"1"`, which skips the "just me / everyone" page and always installs per-user with no admin prompt.
- **`build/installerSidebar.bmp`:** 164×314, 24-bit. The new icon on the dark tile color, with "CalenDash" beneath it. It's rendered from SVG like `build/icon.png`.
- **The resulting pages:** Welcome → Installing (progress bar) → Finish ("Open CalenDash" checkbox). Silent runs (`/S`) skip every page.

## 4. Packaging and releases

- **`package.json`:**
  - `electron-updater@6.8.9` goes into `dependencies`;
  - `@fontsource/inter`, `date-fns`, `framer-motion`, `ical.js`, `react`, `react-dom` and `react-icons` move to `devDependencies`, because Vite bundles them into `dist/`;
  - `"!node_modules/**"` comes out of `build.files`, so electron-builder packs the production dependencies, which are now only the updater.
- **`build.publish`** names the repo explicitly: `{ "provider": "github", "owner": "juju20081126-boop", "repo": "CalenDash", "releaseType": "draft" }`. The `app-update.yml` inside the app then always points at the right place.
- **`release.yml` stays as it is.** `electron-builder --publish always` already uploads `latest.yml` and the `.blockmap` next to the `.exe`.
- **Shipping an update:**
  1. bump `version` in `package.json` and commit;
  2. tag `v<version>` from `master` and push the tag;
  3. CI builds a draft;
  4. Justin publishes it;
  5. installed apps see it on their next launch.

  This is documented in the README and HANDOFF.
- **Requirement:** updates are found only once the repo is **public** and the release is **published**. A draft or a private repo looks like "Couldn't check".

## Testing

- **Unit (`tests/updateState.test.mjs`):**
  - every event moves to the right state;
  - progress is rounded to whole percents and never goes backwards;
  - an error during a download keeps the version, so **Try again** knows what to download;
  - `feedOverride` accepts `http://127.0.0.1:…` and `http://localhost:…`, and rejects other hosts, other protocols and junk.
- **Packaging:** list the packed `app.asar` with `npx @electron/asar list`, for Done item 2.
- **End-to-end update on this PC** (Done item 3):
  1. Build a test **2.0.1** into `release-test/` with `--config.extraMetadata.version=2.0.1 --publish never`. That produces `latest.yml`, the `.exe` and the `.blockmap`.
  2. Serve `release-test/` from a small local server on `127.0.0.1`. It slows the download (about 20 MB/s) so the progress bar is visible.
  3. Install the 2.0.0 build that has the updater.
  4. Launch it with `CALENDASH_UPDATE_URL` pointing at the server and `--remote-debugging-port`.
  5. Click through the banner via the Chrome DevTools Protocol, using Node's built-in `WebSocket`, and take screenshots.
  6. Confirm the installed version is 2.0.1 from the installed app's `package.json`, and that the data folder survived.
  7. Restore the normal build with `update.bat`.

  `release-test/` is gitignored.
- **Installer wizard** (Done items 4 and 5): run the new installer without `/S` over the existing install, step through it with Windows UI Automation, and take a screenshot of each page. Then check Settings → Apps and the data folder.
- **Not verified here:** Mac (there's no Mac), and real GitHub updates (they need a public repo and a published release).

## Out of scope

- Mac auto-update (it needs code signing) and code signing generally.
- Downloading updates in the background without asking, update channels and betas, and rolling back.
- Making the repo public or publishing a release. Those are Justin's steps.
- The localhost and browser version.

## Milestones

1. **Updater core:** the packaging change, `electron-updater`, `updateState.js` with its tests, `updater.js`, IPC and preload. Verify with the asar listing.
2. **Screens:** `useUpdates`, the banner states and Settings → About & updates, with screenshots.
3. **Installer wizard:** `installer.nsh`, the sidebar artwork and the `nsis` settings, with screenshots of each page and the in-place upgrade check.
4. **End-to-end update test** on this PC, and the README and HANDOFF steps for shipping an update.
