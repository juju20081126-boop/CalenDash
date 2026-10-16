# Goal: ship CalenDash as a free desktop app for Windows and Mac

> **For the agent picking this up:** this is your brief. Follow it milestone by
> milestone and stop at every **CHECKPOINT** to wait for Justin. The design
> reasoning lives in
> [`docs/superpowers/specs/2026-10-15-desktop-app-design.md`](superpowers/specs/2026-10-15-desktop-app-design.md).
> Read it first. That spec is the source of truth. If this brief and the spec
> disagree, stop and ask.

## The goal

A non-technical student goes from a download page to CalenDash's welcome
screen on **Windows or Mac**. They don't install Node.js, open a terminal, or
pay anything, and they can sign in to Google Calendar with one click.

To get there, CalenDash (a React + Vite app in this repo) is wrapped in
**Electron**. A small local Node server inside the app serves the built web
app and the existing `/api/ics` and `/api/google` endpoints. GitHub Actions
builds unsigned installers, and a GitHub Pages site offers the downloads.

## Read these first

1. `docs/superpowers/specs/2026-10-15-desktop-app-design.md`: the full design and the decisions already made
2. `server/icsProxy.js` and `server/google.js`: the server code you'll reuse
3. `vite.config.js`: how those modules plug into Vite today
4. `src/store/dataStore.jsx`: `connectGoogle()` (around line 589) and the `fetch("/api/...")` calls
5. `src/components/Onboarding.jsx`: the existing welcome flow, and the visual style to match
6. `tests/*.test.mjs`: test style (`node:test`; `tests/fake-google-server.mjs` is a fake Google for testing)

## Hard rules (never break these)

1. **Never open, print, copy or commit** `google-oauth.json`, `calendash-key.txt`,
   `.env*`, `.calendash/`, or `src/data/*.json` (the `*.example.json` files are
   fine). They hold Justin's keys and personal planner data.
2. **Only with Justin's go-ahead in the current message:** `git push`,
   creating tags, publishing releases, changing repo visibility, or changing
   any GitHub, Google Cloud, or Pages setting.
3. **Work on a branch named `desktop-app`.** Commit at the end of each
   milestone with a short imperative message, e.g. "Serve the built app from a
   local desktop server".
4. **The browser version must keep working.** `npm test` and `npm run lint`
   must pass before every commit. `npm run dev` and `start.bat` must behave as
   they do now.
5. **Prove it.** Every milestone report includes command output and/or
   screenshots. If you couldn't verify something, write "not verified" and say
   why. Never write "production-ready" or "done" without evidence.
6. **No extra features.** Build what the spec says. If the spec is wrong,
   unclear, or impossible, stop and ask instead of improvising.
7. **New shell scripts need the executable bit:** `git add --chmod=+x <file>`.
   This machine has `core.filemode=false`, so a plain `git add` makes Mac
   scripts non-runnable.
8. **Don't test interactive scripts by piping answers in.**
   `scripts/install.mjs` drops piped lines and falls back to its defaults,
   which builds, creates a desktop shortcut and launches the app.

## Known traps (found while exploring this repo)

- **The app's saved data is tied to its address** (`localStorage` is keyed by
  origin), so the desktop server must use the **fixed port 47321**. If the port
  ever changed, students' data would appear to vanish.
- **Google blocks OAuth sign-in inside embedded browsers**, including Electron.
  In the desktop app, open the sign-in URL in the system browser
  (`shell.openExternal`) and check `/api/google/status` every 2 seconds. Use a
  3-minute timeout and a Cancel button. The current `window.open` popup won't
  work there. If the popup is blocked it falls back to
  `window.location.assign(url)`, which would send the app window to Google.
- **Vite strips the mount path before the server code sees a request.** Inside
  the handlers, `req.url` is relative (e.g. `/auth/start`, not
  `/api/google/auth/start`), and `server/google.js` routes on that relative
  path. Your desktop server's router must strip the prefix the same way.
- **`server/google.js` builds the OAuth redirect URI from `req.headers.host`**
  and rejects non-localhost Host headers (`isLocalHostHeader`). Keep the Host
  header intact.
- **`package.json` has `"type": "module"`.** `electron/main.js` can be ESM, but
  a **sandboxed preload must be CommonJS**, so name it `electron/preload.cjs`.
- **`src/data/*.json` is compiled into the app at build time**
  (`src/utils/chatEngine.js` and `src/utils/legacyImport.js` import it). On
  Justin's PC those files hold his personal data. **Official release builds
  must only happen in CI from a clean checkout**, where `scripts/setup-data.mjs`
  seeds them from `*.example.json`.
- **electron-builder packs everything in `"dependencies"` by default.** The
  server needs only Node built-ins, so leave `node_modules` out of the package
  entirely. The app should contain only `dist/`, `electron/`, `server/` and
  `package.json`.
- **This dev machine is Windows 11 with Node 24.** There's no Mac here, so Mac
  builds happen only in CI and Justin tests them.
- **Line endings:** `core.autocrlf=true`, and `.gitattributes` forces LF on
  `*.sh` and `*.command`. Leave that alone.
- **Pin exact versions** of `electron` and `electron-builder`. Look them up
  with `npm view <pkg> version`, and use a stable release at least two weeks
  old.

---

## Milestones

### M1: The desktop app runs on this PC

**Build:**
- In `server/icsProxy.js` and `server/google.js`, export plain request
  handlers (for example `createIcsHandler()` and `createGoogleHandler(options)`).
  Keep the Vite plugins as thin wrappers, so Vite behaves exactly as before.
- In `server/google.js`:
  - Add a built-in credentials fallback. The order is: explicit
    `clientId`/`clientSecret` options (from `.env.local`), then
    `google-oauth.json` in `root`, then built-in credentials.
  - When the callback page has no `window.opener`, it says "Signed in! You can
    close this tab and go back to CalenDash."
- `electron/server.js`: a plain Node HTTP server with no Electron imports. It:
  - serves `dist/` with an SPA fallback to `index.html`;
  - routes `/api/ics` and `/api/google` (stripping the prefix);
  - listens on `127.0.0.1:47321`;
  - reports a clear, specific error when the port is taken.
- `tests/desktopServer.test.mjs`: tests for static files, the SPA fallback,
  `/api` routing, rejecting non-localhost Host headers, and the port-in-use
  error.
- `electron/main.js`:
  - Allow only one copy to run; a second launch focuses the existing window.
  - Start the server. If the port is in use, show a plain-English error dialog.
  - Create the `BrowserWindow` with `contextIsolation: true`, `sandbox: true`,
    `nodeIntegration: false`, and the preload.
  - `setWindowOpenHandler` opens http(s) URLs with `shell.openExternal` and
    denies everything else.
  - Block navigation away from the app's own address.
  - Point Google `root` and `tokenDir` at `app.getPath("userData")`.
  - Load the built-in key from `electron/google-client.json` when that file
    exists.
- `electron/preload.cjs`: `contextBridge` exposes
  `window.calendashDesktop = { isDesktop: true, version, openExternal(url) }`.
  `openExternal` goes through IPC to main, which accepts only http(s) URLs.
- In `src/store/dataStore.jsx` `connectGoogle()`, add the desktop path:
  - open the sign-in URL in the system browser and check the status endpoint;
  - show a "Finish signing in in your browser…" state with Cancel;
  - leave the browser-version popup flow unchanged.
- `package.json`:
  - add exact-pinned dev dependencies `electron` and `electron-builder`;
  - set `"main": "electron/main.js"`;
  - add the script `"desktop": "npm run build && electron ."`.
- `.gitignore`: add `electron/google-client.json` and `release/`.

**Pass when (show evidence):**
- `npm test` and `npm run lint` pass. Paste the summary lines.
- `npm run dev` still serves the app, and an iCal subscription still loads.
- `npm run desktop`:
  - The window shows the app (screenshot).
  - A second launch focuses the first window.
  - An iCal subscription loads.
  - A task or class link opens in the default browser.
  - Data is still there after quitting and relaunching.
- Run the Google sign-in flow end to end against `tests/fake-google-server.mjs`.
  A real Google sign-in is a CHECKPOINT for Justin; see below.

**CHECKPOINT M1:** show Justin the screenshots, then ask him to do one real
Google sign-in in the desktop app. He places his own `google-oauth.json` in
the app-data folder; you tell him the exact path.

### M2: First-launch Terms screen and update banner

**Build:**
- A "Before you start" Terms step, shown before `Onboarding.jsx`.
  - It reuses the onboarding card styles and the `Button` from `ui.jsx`.
  - Content: the 4-point summary in `scripts/install.mjs` (lines 95–102), a
    link to the full `TERMS_OF_SERVICE.md` on GitHub, and an "I agree" button.
  - Save the accepted Terms version in `localStorage` under the key
    `calendash-terms-accepted` with the value `TERMS_VERSION = "2026-10-15"`.
  - Show it whenever the stored value differs from `TERMS_VERSION`, so
    existing users see it once too.
  - It appears in both the browser and the desktop version.
- An update banner, **desktop only**.
  - On launch, fetch
    `https://api.github.com/repos/juju20081126-boop/CalenDash/releases/latest`.
  - Compare its `tag_name` with `calendashDesktop.version`.
  - If the release is newer, show a small dismissible banner saying "A new
    version is available" with a Download button that opens the download page.
  - Fail silently when offline, and remember a dismissal per version.

**Pass when:**
- There are screenshots of the Terms step in light and dark mode, at desktop
  and phone (390 px) width.
- With the app version faked lower, the banner appears (screenshot). It stays
  hidden when the app is up to date or offline.
- Tests and lint pass.

### M3: A Windows installer you can run locally

**Build:**
- `build/icon.png`: 1024×1024, rendered from `public/favicon.svg` and
  committed. electron-builder derives `.ico` and `.icns` from it.
- electron-builder config:
  - `productName: "CalenDash"`, `appId: "com.calendash.app"`, output to
    `release/`;
  - `files`: only `dist/**`, `electron/**`, `server/**`, `package.json`, with
    no `node_modules`;
  - Windows: NSIS with `oneClick: true`, `perMachine: false`, desktop and Start
    menu shortcuts;
  - Mac: a `universal` `dmg` with a drag-to-Applications layout.
- The script `"dist": "npm run build && electron-builder"` prints a clear
  warning: "Local test build — contains your local src/data. Do not
  distribute."

**Pass when:**
- The `.exe` in `release/` installs **without an admin prompt**, opens the
  app, and creates Start menu and desktop shortcuts (screenshots).
- It uninstalls cleanly from Settings → Apps.
- `npx @electron/asar list` on the packaged `app.asar` shows no
  `node_modules`. Paste a trimmed listing.

### M4: GitHub Actions builds the release

**Build:**
- `.github/workflows/ci.yml`: on every push and pull request, run `npm ci`,
  `npm run lint`, `npm test` and `npm run build`.
- `.github/workflows/release.yml`: on a `v*` tag:
  - run on `windows-latest` and `macos-latest` in parallel;
  - run `npm ci` and `npm test`;
  - write `electron/google-client.json` from the secrets `GOOGLE_CLIENT_ID`
    and `GOOGLE_CLIENT_SECRET`. If they're missing, skip this step and print a
    warning;
  - run `npm run build`, then `electron-builder --publish always`, uploading
    to a **draft** release;
  - use `permissions: contents: write` and `GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}`.

**CHECKPOINT M4:** stop and ask Justin before pushing anything. With his
go-ahead:
1. Push the `desktop-app` branch and confirm `ci.yml` passes.
2. Merge `desktop-app` into `master`, then push the tag `v2.0.0` from
   `master`. The tag must be `v` plus the `version` in `package.json`
   (electron-builder names the release after that version, so a tag like
   `v2.0.0-rc.1` wouldn't match). Confirm a **draft** release appears with
   both the `.exe` and the `.dmg`. Nothing is public until Justin publishes
   the draft.
3. Ask Justin to install the `.exe` from that draft and do a real Google
   sign-in. This is what checks the built-in key; the M1 check used his own
   key instead.
4. If the draft is broken, ask whether to delete the draft and the tag before
   retrying.

**Pass when:** you've shared links to the passing CI run, the release run, and
the draft release.

### M5: Download page and README

**Build:**
- `site/index.html`: a single static file with no build step.
  - Match the app's colors and fonts by copying the values from
    `src/index.css` and `src/styles/app.css`. Support light and dark mode,
    with no horizontal scrolling at 390 px.
  - Detect the visitor's OS and show one big download button. Get the asset
    URL (`.exe` or `.dmg`) from the GitHub `releases/latest` API, and fall back
    to the Releases page link.
  - Show illustrated first-open steps for that OS, drawn as HTML/CSS mock
    dialogs, not screenshots:
    - **Windows:** "Windows protected your PC" → **More info** → **Run anyway**.
    - **Mac:** open the app → it gets blocked → **System Settings → Privacy &
      Security → Open Anyway** → enter your password.
  - Also include what CalenDash is, a privacy summary and a Terms link.
- `.github/workflows/pages.yml`: deploy `site/` with
  `actions/upload-pages-artifact` and `actions/deploy-pages`. Don't publish
  `docs/`.
- `README.md`:
  - "Download the app" comes first; "Run from source" (`start.*`, `install.*`,
    `npm run dev`) comes second;
  - replace the outdated Mac "right-click → Open" instruction with the Open
    Anyway steps;
  - add a short note on moving existing browser data (Settings → Your data →
    export, then import in the desktop app).

**Pass when:**
- There are screenshots of the page at desktop and 390 px width, in light and
  dark mode.
- The download button resolves correctly. Note that `releases/latest` ignores
  drafts, so test the fallback path too.

### M6: Prepare to ship (STOP here)

**Do:**
- **Scan the git history for secrets** across all commits, before the repo
  goes public:
  - `git log --all --full-history --stat -- google-oauth.json calendash-key.txt ".env*" ".calendash/*"`
  - `git log --all --full-history --stat -- "src/data/*.json"`, excluding
    `*.example.json`
  - `git grep -nIE "GOCSPX-|client_secret|refresh_token|sk-[A-Za-z0-9]{20}|ghp_|github_pat_|AIza[0-9A-Za-z_-]{30}|BEGIN [A-Z ]*PRIVATE KEY" $(git rev-list --all)`
  - Report what you find, giving file and commit, never the secret value. If
    anything turns up, **stop**. Don't rewrite history without Justin's
    explicit go-ahead.
- Set the version to `2.0.0` in `package.json`.
- Write `docs/mac-test-checklist.md`, covering:
  - download from the page;
  - the Open Anyway flow;
  - first launch (Terms, then the welcome flow);
  - adding an iCal subscription;
  - Google sign-in;
  - quitting and relaunching with data kept;
  - a link opening in Safari or Chrome;
  - uninstalling (drag to Trash).
- Update `HANDOFF.md` with the real status, listing what is and isn't verified.

**Final report:** one row for each "Done when" item in the spec (1–8), marked
✅ verified (with evidence link), ⚠️ not verified (with reason), or ❌ failed.

---

## Justin's to-do list (the agent can't do these)

1. **Google Cloud:**
   - Create or confirm a **Desktop app** OAuth client with the Calendar API
     enabled.
   - Set the consent screen's publishing status to **In production**
     (unverified). In "Testing" status, sign-ins expire every 7 days and only
     listed test users can sign in.
   - If Google won't let you switch to production without verification, stay
     in Testing and add each student's Google account as a test user (100
     maximum).
2. **GitHub:**
   - Add the repo secrets `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
   - After the M6 history scan is clean, make the repo **public**.
   - Enable **Pages**, with Source set to GitHub Actions.
3. **Release:** merge `desktop-app` into `master`, push the tag `v2.0.0` from
   `master` when told to, test on the borrowed Mac using
   `docs/mac-test-checklist.md`, then publish the draft release.

## Out of scope

- Code signing and notarization.
- A Microsoft Store listing.
- Automatic installation of updates.
- Linux packages.
- Google app verification.
- Fixing the piped-input bug in `scripts/install.mjs`.
- Any change to how the browser version works, beyond the Terms step.
