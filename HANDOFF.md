# CalenDash — Project Handoff Documentation

**Date:** October 15, 2026  
**Version:** 2.0.0  
**Branch:** `desktop-app` (not pushed, not merged into `master`)  
**Status:** The desktop app is built and works locally on Windows. All 148 tests and lint pass. **Not verified yet:**
- a real Google sign-in in the desktop app (only a fake Google server has been tested);
- the GitHub Actions CI and release workflows (nothing has been pushed);
- the live download page (served from the public CalenDash-releases repo; it finds files only after a release is published);
- the Mac build;
- Gemini CLI and OpenCode as Copilot agents: both fail on this PC for reasons outside CalenDash (see the AI sources table), so they couldn't be tested; Ollama with a real install (not installed here).

**License:** MIT  

---

## 1. Project Overview

**CalenDash** is a local-first academic calendar, schedule planner, and task management application with an integrated AI assistant (Copilot). It needs no remote account, subscription, or central database. It runs two ways:

* **Desktop app (new in 2.0.0):** an Electron app for Windows and macOS. A small built-in Node server serves the app on the fixed address `http://127.0.0.1:47321`. Students install it from a download page, with no Node.js and no terminal.
* **From source:** the original browser version, run with `start.*` / `install.*` or `npm run dev` on port 5173. This is also the Linux path.

### Key Value Propositions
* **100% Local-First & Private:** Tasks, classes, notes, to-dos and settings live in `localStorage` on the user's computer. No telemetry, no central database.
* **Cross-Platform:** A one-click Windows installer (`.exe`) and a universal macOS disk image (`.dmg`). Linux runs from source.
* **Universal Calendar Sync:**
  * **Google Calendar:** two-way sync over a local OAuth 2.0 PKCE flow. In the desktop app, sign-in opens in the system browser and the app checks for completion.
  * **Apple iCloud & Microsoft Outlook:** read-only iCal (`.ics` / `webcal://`) subscriptions, refreshed every 30 minutes.
* **AI Copilot with Human Confirmation:** works with any AI API key, a local Ollama model, or an installed agent CLI (Claude Code, Codex, Gemini CLI, Antigravity, OpenCode), and every change needs an explicit confirm.

---

## 2. Desktop App Milestones (branch `desktop-app`)

Built by the Antigravity agent from [`docs/desktop-app-goal.md`](docs/desktop-app-goal.md) and the [design spec](docs/superpowers/specs/2026-10-15-desktop-app-design.md).

| Milestone | Commit | What it added |
|---|---|---|
| M1 Desktop shell | `00fbba7` | `server/icsProxy.js` and `server/google.js` export plain handlers (Vite plugins wrap them). `electron/server.js` (static files, SPA fallback, `/api` routing, localhost-only, port-in-use error). `electron/main.js` (single instance, navigation lock, links open in the system browser, app-data paths). `electron/preload.cjs`. System-browser Google sign-in in `dataStore.jsx`. Advanced "use your own key" section in Settings. |
| M2 First launch | `94828c8` | "Before you start" Terms step (`TermsStep.jsx`, saves `calendash-terms-accepted: "2026-10-15"`). Desktop-only update banner (`UpdateBanner.jsx`). |
| M3 Packaging | `467c4b6` | `build/icon.png`, electron-builder config (NSIS per-user one-click, universal dmg, files limited to `dist/`, `electron/`, `server/`, `package.json`). |
| M4 CI | `36782a0` | `.github/workflows/ci.yml` (lint, test, build) and `release.yml` (Windows + Mac draft release with the built-in Google key from repo secrets). |
| M5 Download page | `62e1678` | `site/index.html`, `.github/workflows/pages.yml`, README "Download the Desktop App" section. |
| M6 Ship prep | `89076e6` | Version 2.0.0, `docs/mac-test-checklist.md`, git history secret scan. |

---

### Copilot AI sources (same branch)

Built from [`docs/superpowers/specs/2026-10-15-ai-sources-design.md`](docs/superpowers/specs/2026-10-15-ai-sources-design.md) and [its plan](docs/superpowers/plans/2026-10-15-ai-sources.md). New: `server/ai.js` (relay at `/api/ai`), `server/ai/` (providers, formats, Ollama, agent finder, agent runner), `src/utils/aiSource.js`, `src/components/AiSourceSettings.jsx`.

| # | Spec item | Status | Evidence / what's missing |
|---|---|:---:|---|
| 1 | Tests and lint pass | ✅ | 148/148, lint clean. |
| 2 | Saved OpenAI keys keep working; GitHub tokens get a clear message | ✅ | Unit tests (`tests/aiSource.test.mjs`, `tests/aiRelay.test.mjs`); the retirement message checked live through Vite and the desktop server. |
| 3 | Key prefix picks the provider | ✅ | `tests/aiFormats.test.mjs`; also checked in the settings panel. |
| 4 | All three adapters give identical proposals | ✅ | `tests/aiFormats.test.mjs`; a fake provider produced a real confirm card in the browser. |
| 5 | Ollama detection and chat | ⚠️ | Works against a fake Ollama (tests and UI). Real Ollama not verified: not installed here. |
| 6 | Agents detected, model menus filled | ✅ | All five found on this PC with versions; models: Claude 4, Codex 3 (its own cache), Gemini 1, Antigravity 10 and OpenCode 172 (both live). |
| 7 | Lockdown proof per agent | ⚠️ | Real runs on Oct 15 (told to create `proof.txt` and fetch a local page holding a secret word): **Claude Code, Codex, Antigravity passed** (no file, no visit). Antigravity's plan mode can still run sandboxed commands (seen listing files), so its settings note says so. **Gemini CLI and OpenCode couldn't be tested** (they don't run here). |
| 8 | Real messages: sees the calendar, proposes a task | ⚠️ | Real runs with a made-up planner (assignment due tomorrow on a subscribed calendar): **Claude Code** ✅✅ (28 s / 22 s), **Codex** ✅✅ (53 s / 49 s), **Antigravity** ✅✅ (125 s / 71 s on its default model; ~13 s with `gemini-3.8-flash-low`). **Gemini CLI** ❌: Google no longer serves it to personal accounts ("migrate to the Antigravity suite"). **OpenCode** ❌: OpenCode itself returns "Unexpected server error" for any prompt on this PC (its log shows `plugin.copilot error=Missing key`). |
| — | Found and fixed while testing | ✅ | Copilot couldn't see subscribed-calendar events (assignments from school feeds); the built-in mode read sample data instead of the real planner; Antigravity's prompt flag; agents' real errors hidden behind warnings; 2-minute agent limit too short (now 3); Ollama detection too strict on a busy PC. |
| — | Fast mode (on) | ✅ | Agents run with low thinking effort, and Claude Code with `--safe-mode` (the user's own plugins and hooks don't run; one was writing into the agent's folder). Same 5-question test, normal vs fast: Claude Code 5/5 · 56 s → 5/5 · 24 s; Codex 5/5 · 122 s → 5/5 · 122 s; Antigravity 3/5 · 764 s → 5/5 · 116 s. |
| — | Pre-warmed agents (on for Claude Code and Codex) | ✅ | After each answer, and when Copilot opens, the next agent process is started so its loading is done before the next message (one at a time, stopped after 5 min idle, on agent/model change and when the app closes; each message still gets its own process and folder). Measured through the app path, all answers correct: Claude Code 7.5 s → 5.4 s, Codex 25.2 s → 20.8 s. Antigravity was slower pre-warmed (model time 14–48 s vs 10–12 s cold, cause unknown), so it isn't pre-warmed. |
| 9 | Works in the desktop app | ✅ | The desktop server answers `/api/ai/detect`, `/models` and `/chat` with the real handler and serves the same page. No Electron window screenshots. |
| 10 | Terms, summary, README, HANDOFF updated | ✅ | Commit "Describe the new Copilot AI sources in the Terms and docs". |

## 3. Status Against the Spec's "Done When" List

Screenshots from the build are in the Antigravity agent's local session folder, not in this repo.

| # | Spec item | Status | Evidence / what's missing |
|---|---|:---:|---|
| 1 | `npm test` passes (old tests + new server tests) | ✅ | 55/55 pass and lint is clean (re-run by Claude on Oct 15). |
| 2 | Browser version unchanged | ⚠️ | The Vite plugins now wrap the same handlers and all tests pass. `npm run dev` / `start.bat` were reported working by the build agent but not re-checked independently. |
| 3 | Windows installer works | ⚠️ | The installer was built, installed and uninstalled (the install folder is gone). `app.asar` contains only `dist/`, `electron/`, `server/`, `package.json`, and in `node_modules` only `electron-updater` and its dependencies, for in-app updates (checked by Claude on Oct 16; it held zero `node_modules` before updates were added). **Missing:** screenshots of the shortcuts, the no-admin install, an iCal subscription loading and a second launch. The tested installer was version 1.0.0, built before the version bump. |
| 4 | Google sign-in works in the system browser with the built-in key | ❌ | **Not done.** `tests/googleE2E.test.mjs` passes against a fake Google server, but no real Google sign-in has happened in the desktop app (no token in the app-data folder). Needs step 2 and step 7 in section 4. |
| 5 | A `v*` tag builds the `.exe` and `.dmg` into a draft release | ⚠️ | Workflows are committed but have never run. Needs a push. |
| 6 | Download page detects the OS and shows first-open steps | ⚠️ | Built, with screenshots at desktop and 390 px in light and dark mode. Served by GitHub Pages from the public CalenDash-releases repo. The download button only finds files after a release there is published. |
| 7 | Git history scanned for secrets | ✅ | Clean as of `89076e6` (re-run by Claude). The only pattern match is the scan command written in `docs/desktop-app-goal.md`. Re-run if new commits are added before going public. |
| 8 | Mac checklist passes | ⚠️ | Not tested; there's no Mac here. See [`docs/mac-test-checklist.md`](docs/mac-test-checklist.md). |

---

## 4. Release Steps (in order)

1. **Google Cloud:** confirm the **Desktop app** OAuth client with the Calendar API enabled. Set the consent screen to **In production** (unverified). In "Testing", sign-ins expire every 7 days and only listed test users can sign in.
2. **Real sign-in test with your own key (M1 checkpoint):** put `google-oauth.json` in `%APPDATA%\calendash` (`C:\Users\<you>\AppData\Roaming\calendash`), run `npm run desktop`, then go to **Settings → Google Calendar → Connect**.
3. **GitHub secrets:** add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `RELEASES_TOKEN` under Settings → Secrets and variables → Actions. `RELEASES_TOKEN` is a fine-grained personal access token with **Contents: Read and write** on `juju20081126-boop/CalenDash-releases` only. It expires, so renew it before then or releases stop building.
4. **Push the branch:** `git push -u origin desktop-app`, then confirm the CI workflow passes.
5. **Merge into `master`** (for example with a pull request). Releases are built from `master`, and the "Sync public site" workflow copies `site/index.html` and `TERMS_OF_SERVICE.md` into the public repo.
6. **Tag from `master`:** `git checkout master && git pull && git tag v2.0.0 && git push origin v2.0.0`. The tag must be `v` plus the `version` in `package.json`; a tag like `v2.0.0-rc.1` won't match the release electron-builder creates. The workflow uploads `CalenDash-Setup-2.0.0.exe` and `CalenDash-2.0.0-universal.dmg` to a **draft** release in the public [CalenDash-releases](https://github.com/juju20081126-boop/CalenDash-releases) repo that only you can see.
7. **Built-in key test:** install the `.exe` from the draft and connect Google Calendar.
8. **Mac test:** run [`docs/mac-test-checklist.md`](docs/mac-test-checklist.md) on the borrowed Mac.
9. **Publish the draft release** in CalenDash-releases. After this, the download page (https://juju20081126-boop.github.io/CalenDash-releases/) and the in-app update banner can find it. This code repo stays private; only the installers, the download page and the Terms are public.

**Shipping an update later:** bump `version` in `package.json` (for example `2.0.1`), commit, merge into
`master`, tag `v2.0.1` from `master` and push the tag. CI builds a draft with the `.exe`, `latest.yml`
and `.blockmap`; publish it. Installed Windows apps offer the update on their next launch. This only
works once the release in CalenDash-releases is published (drafts look like
"Couldn't check for updates").

> **Never share a local build from `release/`.** `npm run dist` compiles your personal `src/data` files into the app. Only distribute the builds GitHub Actions makes from a clean checkout.

---

## 5. Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend UI** | React 19, Framer Motion (animations), React Icons, Inter font |
| **Tooling & Build** | Vite 8, ESLint 10, Node.js test runner |
| **Desktop** | Electron 44.5.1, electron-builder 26.17.0 (both pinned) |
| **CI / Release** | GitHub Actions (`ci.yml`, `release.yml`, `sync-site.yml`), GitHub Releases and GitHub Pages in the public `CalenDash-releases` repo |
| **Date & Calendar** | `date-fns 4.x`, `ical.js 2.x` |
| **Local Proxies** | `server/icsProxy.js` (CORS bypass for calendar feeds), `server/google.js` (OAuth & Calendar API relay), `server/ai.js` (Copilot's AI relay: API keys, Ollama, agent CLIs) |
| **Data Storage** | `localStorage` (runtime state), `.calendash/` or the desktop app-data folder (OAuth token), `src/data/*.json` (seed data, compiled in at build time) |

---

## 6. Project Directory Structure

```
AI powered Calander/
├── .calendash/               # Local token storage when run from source (gitignored)
├── .github/workflows/        # ci.yml, release.yml, sync-site.yml
├── build/icon.png            # 1024 px app icon (electron-builder makes .ico/.icns from it)
├── dist/                     # Compiled production assets (gitignored)
├── docs/
│   ├── desktop-app-goal.md   # Build brief for the desktop app
│   ├── mac-test-checklist.md # Borrowed-Mac test steps
│   └── superpowers/specs/    # Desktop app design spec
├── electron/
│   ├── main.js               # Window, single instance, link handling, starts the server
│   ├── preload.cjs           # Exposes window.calendashDesktop (sandboxed, CommonJS)
│   └── server.js             # Local HTTP server on 127.0.0.1:47321 (no Electron imports)
├── release/                  # Local installer builds (gitignored; never distribute)
├── scripts/
│   ├── install.mjs           # Interactive setup & installation wizard
│   └── setup-data.mjs        # Seeds default JSON files from *.example.json
├── server/
│   ├── icsProxy.js           # Local relay for iCal feeds
│   ├── google.js             # Local Google OAuth & API proxy
│   ├── ai.js                 # Copilot's AI relay (/api/ai)
│   └── ai/                   # Providers, request formats, Ollama, agent finder and runner
├── site/index.html           # Download page (GitHub Pages)
├── src/
│   ├── components/           # React UI components (Schedule, Tasks, ChatBot, AiSourceSettings, Settings, TermsStep, UpdateBanner...)
│   ├── store/                # React state store (dataStore.jsx, useData.js)
│   ├── styles/               # CSS stylesheets and design tokens
│   └── utils/                # Calendar logic, sync engines, AI chat engine, ICS parsers, version.js
├── tests/                    # Node test suite (calendar parsing, sync, assistant tools, desktop server, Google E2E)
├── CalenDash.bat             # Windows shortcut launcher
├── create-shortcut.ps1       # Windows PowerShell desktop shortcut creator (.lnk + icon)
├── install.bat               # Windows interactive installer
├── install.command           # macOS double-clickable installer
├── install.sh                # macOS/Linux shell installer
├── launch-app.ps1            # Windows background process manager & browser launcher
├── start.bat                 # Windows direct start script
├── start.command             # macOS direct start script (double-clickable)
├── start.sh                  # macOS/Linux direct start script
├── package.json              # Dependencies, scripts and electron-builder config
├── README.md                 # User documentation
├── TERMS_OF_SERVICE.md       # Legal and privacy terms of service
└── HANDOFF.md                # This handoff document
```

---

## 7. How to Run & Test

### Desktop app (development)
* `npm run desktop`: builds the web app and opens it in Electron.
* `npm run dist`: builds a local installer into `release/`. **Local testing only:** it contains your personal `src/data`.

### Run from source (browser version)
* **Windows:** double-click `install.bat` once, then `start.bat` or the desktop shortcut.
* **macOS:** double-click `install.command` once, then `start.command` or the desktop shortcut.
* **CLI:** `npm run setup` (guided installer) or `npm run dev` (Vite dev server with hot reload on port 5173).

### Running Verification Tests
Run the full test suite (148 tests, all passing):
```bash
npm test
npm run lint
```

### Production Build
```bash
npm run build
npm run preview
```

---

## 8. External Integrations & Configuration

### 1. Google Calendar Two-Way Sync
* Uses Google Cloud OAuth 2.0 with a "Desktop app" client.
* Credentials are tried in this order:
  1. `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in `.env.local`;
  2. a `google-oauth.json` file;
  3. the built-in key (`electron/google-client.json`, gitignored, written by `release.yml` from repo secrets).
* **From source:** `google-oauth.json` goes in the project folder and the token is saved to `.calendash/google-token.json`.
* **Desktop app:** `google-oauth.json` and `google-token.json` live in the app-data folder (`%APPDATA%\calendash` on Windows, `~/Library/Application Support/calendash` on macOS). Sign-in opens in the system browser because Google blocks sign-in inside app windows.

### 2. Apple / Outlook Calendar Subscriptions
* Users provide their private iCal/webcal URL via **Settings → Connected calendars**.
* The local server downloads feeds on launch and every 30 minutes after that.

### 3. AI Copilot (any API key, Ollama, or an agent CLI)
* Configured by the user inside the app (chat bubble → ⚙ Settings → API key / Local AI / Agent CLI).
* **API key:** OpenAI, Claude, Gemini, OpenRouter, Groq and xAI are recognized by key prefix; anything OpenAI-compatible works through Custom. OpenAI and xAI use the Responses API, Claude its Messages API, the rest Chat Completions.
* **Ollama:** found at `127.0.0.1:11434`; only models that report the "tools" capability are offered.
* **Agent CLIs:** Claude Code, Codex, Gemini CLI, Antigravity and OpenCode, found without a shell (npm `.cmd` launchers are run as `node <script>`; on macOS the login shell's PATH is read). Each message runs the agent once in its read-only mode, in a temp folder deleted afterwards, with the prompt on stdin and a 2-minute limit. Agents answer in JSON, and their actions become confirm cards.
* GitHub Models was retired by GitHub on July 30, 2026; saved GitHub tokens show that message.
* Every request goes through the local server at `/api/ai` (localhost only, `X-CalenDash` header required). Keys stay in `localStorage` and are never logged or written to disk.
* AI proposals always require explicit user confirmation before changing events or tasks.

---

## 9. Known Issues & Roadmap

### Known issues
1. **Mac first open (unverified):** the Mac build is unsigned. If macOS says "CalenDash is damaged" instead of offering **Open Anyway**, the likely fix is ad-hoc signing (`"identity": "-"` in the `mac` build config).
2. **Installer piped input:** `scripts/install.mjs` drops piped answers after the first line and falls back to its defaults. Interactive use is fine.

### Later (out of scope for 2.0.0)
1. **Automated Data Backup Reminder:** a subtle prompt to export a backup (`Settings → Your data`) if the user hasn't in over 30 days.
2. Code signing and notarization, so first open shows no warning.
3. A Microsoft Store listing (free for individuals; removes the Windows warning).
4. Automatic installation of updates.
5. Linux packages.
6. Google app verification (removes the "unverified app" screen and the 100-user cap).
