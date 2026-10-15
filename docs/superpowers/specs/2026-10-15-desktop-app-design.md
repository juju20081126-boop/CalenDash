# CalenDash Desktop App — Design

**Date:** 2026-10-15
**Status:** Draft for review

## Goal

A non-technical student can go from a download page to CalenDash's welcome
screen on Windows or Mac **without installing Node.js, opening a terminal, or
paying for anything**, and can sign in to Google Calendar with one click.

## Done when

Each item has to be shown with evidence (test output, screenshot, or a link), not just claimed.

1. `npm test` passes: the existing 47 tests plus new tests for `electron/server.js`.
2. The browser version is unchanged: `npm run dev` and `start.bat` work as before.
3. On this Windows PC, the packaged installer:
   - installs without admin rights and without a wizard;
   - opens the app to the Terms step, then the existing welcome flow;
   - keeps data across restarts;
   - only ever runs one copy;
   - adds iCal subscriptions that load correctly;
   - opens links in the default browser.
4. Google sign-in finishes in the system browser using the built-in key, and
   events sync both ways (tested with Justin's account as a test user).
5. Pushing a `v*` tag makes GitHub Actions build a Windows `.exe` and a Mac
   `.dmg` and attach both to a draft release.
6. A download page on GitHub Pages detects the visitor's OS. It offers the right
   file and shows illustrated first-open steps for that OS.
7. The full git history has been scanned for secrets and personal data before
   the repo goes public.
8. Mac: Justin runs the Mac checklist on a borrowed Mac and it passes. Claude
   can't verify this, because there's no Mac here.

## Decisions already made

| Decision | Choice | Why |
|---|---|---|
| Framework | Electron | The server code is Node JavaScript and runs unchanged. Tauri would mean a Rust rewrite. |
| Code signing | None ($0) | Windows: "More info → Run anyway", once. Mac: System Settings → Privacy & Security → Open Anyway, once. |
| Google sign-in | Built-in OAuth client, with bring-your-own key kept as an advanced option | One-click sign-in. Until Google verifies the app, users see an "unverified app" screen and there's a 100-user cap. |
| Distribution | Public repo, with GitHub Releases plus a GitHub Pages download page | Students can't download from a private repo, and public repos get free build minutes. |
| Mac testing | Justin, on a borrowed Mac, before release | |

## 1. Architecture (approved)

- **`electron/main.js`**: opens the window and starts the local server. Only one copy can run at a time. If the port is taken, it shows a plain-English error dialog.
- **`electron/server.js`**: a plain Node HTTP server with no Electron imports, so `node --test` can test it.
  - It serves `dist/` and routes `/api/ics` and `/api/google` to the existing server code.
  - It listens on `127.0.0.1` at a **fixed port, 47321**. The app's saved data is tied to its address (`localStorage` is keyed by it), so a changing port would make data appear to vanish.
- **`server/icsProxy.js` and `server/google.js`**: each exports a plain request handler. The Vite plugins wrap those handlers, so Vite behaves exactly as before.
- **Where data lives:**
  - Planner data stays in `localStorage`, as it does today.
  - The Google token and a bring-your-own `google-oauth.json` go in Electron's app-data folder (`%APPDATA%\CalenDash` on Windows, `~/Library/Application Support/CalenDash` on Mac).
- **Google sign-in:**
  - Google blocks sign-in inside embedded app windows, so in the desktop app the sign-in page opens in the system browser.
  - The app shows "Finish signing in in your browser…" and checks `/api/google/status` every 2 seconds, with a Cancel button and a 3-minute timeout.
  - When the callback page has no opener window, it says "Signed in! You can close this tab and go back to CalenDash."
- **Built-in Google key:**
  - The CI release build writes it from the GitHub secrets `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` into a gitignored `electron/google-client.json` that's packaged with the app. Google treats desktop-app client secrets as non-confidential.
  - A user's own key, if they add one, takes priority over the built-in key.
- **Links:** `window.open` and `target="_blank"` open in the system browser. The app window can't navigate away from its own address.
- **Security:**
  - The window runs with `contextIsolation`, `sandbox`, and no `nodeIntegration`.
  - `electron/preload.cjs` exposes only `window.calendashDesktop = { isDesktop: true, version, openExternal(url) }`. `version` is used by the update banner, and `openExternal` accepts only http(s) URLs.

## 2. Student experience

- **Download page** (`site/index.html`, published with GitHub Pages):
  - A single static page styled like CalenDash.
  - It detects Windows or Mac and shows one big download button. The button points at the latest release's file through the GitHub API, falling back to the Releases page.
  - It shows illustrated first-open steps for that OS. The illustrations are mock dialogs drawn in HTML/CSS, not screenshots, so they stay sharp in light and dark mode.
  - It also has a short "what is it", a privacy summary, and a link to the Terms.
- **Windows installer:** a one-click NSIS installer per user, with no admin rights and no wizard.
  - Double-click, it installs in seconds, and the app opens.
  - It adds Start-menu and desktop shortcuts, and uninstalls from Settings → Apps.
- **Mac:** one universal `.dmg` that runs on both Intel and Apple Silicon, with a drag-to-Applications background.
- **First launch:** a new in-app **"Before you start"** step, shown before the existing welcome flow.
  - It shows the 4-point Terms summary, a link to the full `TERMS_OF_SERVICE.md`, and an "I agree" button.
  - The app remembers which version of the Terms was accepted. When the Terms change, it asks again.
  - The browser version gets the same step, so there's one code path.
- **Updates:** on launch, the app checks GitHub's latest release. If there's a newer one, a small banner says "A new version is available" with a Download button. Installing updates automatically is out of scope for v1.
- **Existing browser users:** they move their data once, using Settings → Your data to export, then import. The README explains this.

## 3. Build and release

- Add `electron` and `electron-builder` as dev dependencies, pinned to exact versions at implementation time.
- **Package contents:** only `dist/`, `electron/`, and `server/`. No `node_modules`, because the server uses only Node built-ins.
- **Scripts:**
  - `npm run desktop` builds the web app and launches Electron, for local development.
  - `npm run dist` packages for the current OS. It's for local testing only and prints a warning saying so.
- **Icon:** a 1024 px `build/icon.png` rendered from the existing logo. electron-builder derives `.ico` and `.icns` from it.
- **`.github/workflows/ci.yml`:** on every push and PR, runs `npm ci`, lint, test, and build.
- **`.github/workflows/release.yml`:** when a `v*` tag is pushed:
  - it builds the Windows and Mac versions in parallel (`windows-latest` and `macos-latest`);
  - it adds the built-in Google key from repo secrets;
  - it packages and uploads to a **draft** GitHub release, which Justin publishes.
- **Releases are only ever built by CI from a clean checkout.** The release build seeds `src/data/*.json` from the `*.example.json` files, so Justin's personal planner files never ship.
- **Before the repo goes public:**
  - Scan the full git history for `google-oauth.json`, `calendash-key.txt`, `.env*`, tokens, keys, and personal `src/data` files.
  - If anything turns up, stop and decide with Justin (rotate the key or rewrite history) before the repo goes public.

## 4. Changes to existing code

- `server/icsProxy.js` and `server/google.js`: export handlers. Google gets a built-in-credentials fallback.
- `src/store/dataStore.jsx` (`connectGoogle`): add the desktop sign-in path.
- `src/components/SettingsPage.jsx`: in the desktop app, the bring-your-own-key steps move under an "Advanced" section. That section shows the app-data folder path where `google-oauth.json` goes.
- New Terms step component, shown before `Onboarding.jsx`.
- `README.md`: "Download the app" first, "Run from source" second. Fix the Mac first-open instructions: right-click → Open no longer works on macOS 15, so use Open Anyway.
- `start.*`, `install.*`, and `scripts/install.mjs` stay as the run-from-source path, unchanged.

## Testing

- **Automated:** `node --test` covers `electron/server.js`:
  - static files and the SPA fallback;
  - the `/api` routes reaching the handlers;
  - rejecting requests that aren't addressed to localhost;
  - the port-in-use error.
- **Manual on Windows (Claude, with screenshots):** the checklist in "Done when" item 3, plus Google sign-in (item 4).
- **Manual on Mac (Justin):** a written checklist covering download, Open Anyway, first launch, an iCal subscription, Google sign-in, and restarting with data kept.

## Out of scope for v1

- Code signing and notarization.
- Microsoft Store listing. It's free and can come later; it removes the Windows warning.
- Automatic installation of updates.
- Linux packages. Linux users run from source.
- Google app verification. That's Justin's task; the steps are documented.

## Milestones

1. **Desktop shell runs locally on Windows:** handler extraction, `electron/server.js` with tests, main and preload, and Google sign-in in the browser.
2. **First launch:** the Terms step and the update banner.
3. **Packaging:** the icon, electron-builder config, and a local Windows installer test.
4. **CI:** `ci.yml` and `release.yml`, plus a dry-run release to a draft.
5. **Download page and README.**
6. **Ship:**
   - history scan;
   - Justin makes the repo public and enables Pages;
   - first public release (**v2.0.0**);
   - Justin tests on the borrowed Mac.

## What only Justin can do

- In Google Cloud:
  - create a "Desktop app" OAuth client, or confirm the existing one;
  - set publishing status to "In production" (unverified). In "Testing" status, Google expires sign-ins after 7 days and only allows listed test users.
- Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as GitHub repo secrets.
- Make the repo public and enable GitHub Pages.
- Publish each draft release.
- Test on the borrowed Mac.
