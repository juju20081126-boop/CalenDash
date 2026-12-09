# CalenDash: Project Handoff

**Updated:** November 2, 2026
**Version:** 2.1.0 (published on this repo's Releases page, with a copy in CalenDash-releases)
**Branch:** `master`. The Copilot class tools came in through PR #3 (`copilot-class-tools`).
**Owner:** Justin (`juju20081126-boop` on GitHub)

---

## What this project is

**CalenDash** is a local-first planner for students. It puts your schedule, school tasks, to-dos,
notes and classes in one desktop app, pulls in your Google, Outlook, Apple and school (ManageBac)
calendars, and has an AI assistant called **Copilot** that can answer "what's due this week?" or
"add a task: physics lab report due Friday".

Three ideas shape everything in the code:

1. **Local-first, no account.** All planner data lives on the user's own computer. There is no
   CalenDash server, database, or telemetry. A small local server runs only while the app is open.
2. **The AI never changes anything by itself.** Copilot proposes changes as a confirm card
   ("Add task 'Physics lab report', due Fri at 11:59 PM"), and nothing is saved until the user
   clicks **Confirm**.
3. **Bring your own AI.** Copilot works with any AI API key, a local Ollama model, or an AI agent
   CLI the user already has (Claude Code, Codex, Antigravity, and others), using that agent's own sign-in.

It ships as an **Electron desktop app** for Windows (`.exe`) and macOS (`.dmg`). The original
browser version (`npm run dev` on port 5173) still exists but is now only for testing.

---

## Current state

| Item | Status |
|---|---|
| Latest release | **v2.1.0**, on this repo's [Releases](https://github.com/juju20081126-boop/CalenDash/releases) page, with a copy in [CalenDash-releases](https://github.com/juju20081126-boop/CalenDash-releases/releases). v2.0.1 (Oct 18, 2026) and v2.0.0 (Oct 16) are only in CalenDash-releases. |
| Tests | **188/188 pass** (`npm test` on Nov 2, on PR #3 plus PR #6). PR #4 adds one more. |
| Newest work | **Copilot can now manage classes** (PR #3). New tools `add_class`, `update_class` and `delete_class`, plus batched checking (`checkBatch` / `executeBatch`), so one confirm card can add a class *and* tasks that use it. The system prompt now tells the AI it can guess classes from task and calendar titles. Files: `src/utils/assistantTools.js`, `src/utils/chatEngine.js`, `src/components/ChatBot.jsx`, `tests/assistantTools.test.mjs`, `tests/aiContext.test.mjs`. Proposals were spot-checked in the installed app (Oct 19), and Confirm was clicked with a fake AI in a cloud session (Nov 2, open item 1), but **Confirm was never clicked with real data**. |
| Open pull requests | #3 class tools and this handoff · #4 fix for the Copilot 502 with Claude Code · #5 Terms of Service and license · #6 installer piped answers and the merged handoff (stacked on #3) |
| Repos | Both public. `juju20081126-boop/CalenDash`: the code and, from 2.1.0, the releases. `juju20081126-boop/CalenDash-releases`: the 2.0.x releases, a copy of every newer one (apps installed before 2.1.0 look for updates there), the download page and the Terms. |
| Download page | https://juju20081126-boop.github.io/CalenDash-releases/ |

---

## Features (what the user sees)

The sidebar has seven pages (keyboard shortcuts `1`–`7`), plus Settings (`8`):

- **Overview:** what's next, task progress, today's to-dos, a mini month calendar, deadline countdowns
- **Schedule:** day, week and month views with a live "now" line; click an empty slot to add
- **Tasks:** grouped as Overdue, Today, This week and Later, colored by class
- **To-dos**, **Notes**, **Classes**
- **Dash:** the AI chat as a full page (called Copilot before Nov 2026). The floating chat bubble on other pages shares the same conversation.
- **Settings:** connected calendars, Google Calendar, data export and import, theme, About & updates
- Also: a **Focus timer** (`F`), light and dark themes, daily "due today" notifications, a first-run Terms step and onboarding

**Calendar sync:**
- **Google Calendar:** two-way sync (OAuth 2.0 with PKCE). In the desktop app, sign-in opens in the system browser.
- **Any iCal link** (Outlook, Apple, Google, ManageBac): read-only, refreshed every 30 minutes.

**Dash tools** (`src/utils/assistantTools.js`): `add/update/complete/delete_task`,
`add/update/delete_event`, `add/update/complete/delete_todo`, and (new in PR #3)
`add/update/delete_class`. Events from subscribed calendars are read-only to the AI.

---

## How it's built

```
┌──────────────────────────── Electron shell (electron/) ────────────────────────────┐
│ main.js: window, single instance, links open in system browser, app-data paths     │
│ preload.cjs: exposes window.calendashDesktop     updater.js: in-app updates (Win)  │
│                                                                                    │
│   React UI (src/)  ──fetch /api/*──►  Local server (electron/server.js)            │
│   data in localStorage                127.0.0.1:47321, localhost only              │
│                                        ├─ /api/ics    → server/icsProxy.js         │
│                                        │               (fetches iCal feeds)        │
│                                        ├─ /api/google → server/google.js           │
│                                        │               (OAuth + Calendar API)      │
│                                        └─ /api/ai     → server/ai.js + server/ai/  │
│                                                         (API keys, Ollama, agents) │
└────────────────────────────────────────────────────────────────────────────────────┘
```

From source, the same `server/` handlers are wrapped as Vite plugins on port 5173 instead.

**Copilot request flow:** `ChatBot.jsx` → `chatEngine.js` builds a system prompt plus a snapshot
of the planner (`aiContext.js`) → `/api/ai/chat` relays it to the chosen AI → the AI's tool calls
come back → `toProposals()` checks them (nothing runs) → confirm card → on **Confirm**,
`executeBatch()` re-checks each one against current data and applies it.

**Agent CLIs** (`server/ai/agents.js`, `runAgent.js`, `findProgram.js`) run in read-only mode, in
a temporary folder that is deleted afterwards, with a 3-minute limit. "Fast mode" lowers their
thinking effort, and Claude Code and Codex are started ahead of the next message to save time.
They're found without a shell: npm `.cmd` launchers on Windows run as `node <script>`, and on
macOS the login shell's PATH is searched too. **Ollama** is found at `127.0.0.1:11434`; only
models that report the "tools" capability are offered.

**Stack:** React 19, Vite 8, Framer Motion, date-fns, ical.js, react-icons · Electron 44.5.1,
electron-builder 26.17.0, electron-updater · Node's built-in test runner · ESLint 10 · GitHub Actions.

### Where to look for what

| You want to change… | Look in |
|---|---|
| App data, saving, Google sign-in on the client | `src/store/dataStore.jsx` |
| What Copilot can do, and confirm-card wording | `src/utils/assistantTools.js` |
| Copilot's prompt and how proposals are built | `src/utils/chatEngine.js`, `src/utils/aiContext.js` |
| AI providers, Ollama, agent CLIs | `server/ai.js`, `server/ai/*` |
| Copilot without an AI source (fixed answers) | `src/utils/localAssistant.js` |
| Google two-way sync merging | `src/utils/googleSync.js`, `server/google.js` |
| iCal parsing (repeats, time zones) | `src/utils/ics.js`, `server/icsProxy.js` |
| Desktop window, server, updates | `electron/main.js`, `electron/server.js`, `electron/updater.js` |
| Pages and UI | `src/components/*`, styles in `src/styles/app.css` and `src/index.css` |
| Release, CI, public site sync | `.github/workflows/release.yml`, `ci.yml`, `sync-site.yml` |
| Download page | `site/index.html` |
| From-source installer and its questions | `scripts/install.mjs`, `scripts/prompt.mjs` |

---

## Where data and secrets live

| What | Where |
|---|---|
| Planner data | Renderer `localStorage`: `calendash-data`, `calendash-sync` |
| AI settings and key | `localStorage`: `calendash-ai-…`, `calendash-openai-key` (never written to disk by CalenDash) |
| Installed desktop app | `%LOCALAPPDATA%\Programs\calendash` |
| Desktop app data (Google token, optional own key) | `%APPDATA%\calendash` (Windows), `~/Library/Application Support/calendash` (Mac) |
| From-source Google token | `.calendash/google-token.json` (gitignored) |
| Google sign-in key, tried in order | `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in `.env.local` (from source only), then `google-oauth.json` (project folder, or the app-data folder in the desktop app), then the built-in key |
| Seed data | `src/data/*.json`: personal and gitignored, compiled into local builds. `*.example.json` files are committed. |
| Built-in Google key | `electron/google-client.json` (gitignored), written by `release.yml` from repo secrets |
| GitHub secrets | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `RELEASES_TOKEN` (a fine-grained PAT for CalenDash-releases; **it expires**. Releases still build without it, but the copy to CalenDash-releases and the site sync stop until it's renewed) |

> **Never share a build from `release/`.** `npm run dist` and `update.bat` compile your personal
> `src/data` into the app. Only distribute builds that GitHub Actions makes.

---

## Working on it

```bash
npm test          # 188 tests
npm run lint
npm run desktop   # build + open in Electron
npm run dev       # browser version on :5173 (testing only)
```

- **Test in the installed app, not localhost** (Justin's preference). Rebuild and install over
  the desktop app with `update.bat` (it runs `update-app.ps1`).
- **To check what Copilot really proposes** without clicking: POST to
  `http://127.0.0.1:47321/api/ai/chat` with header `X-CalenDash: 1` and a body of
  `{ source, system, messages, tools }`, then run `toProposals()` on the returned tool calls.
- Design specs and plans for past features are in `docs/superpowers/specs/` and `docs/superpowers/plans/`.

### Shipping an update

1. Bump `version` in `package.json` and commit to `master`.
2. Run `git tag v<version> && git push origin v<version>`. The tag must match `package.json` exactly.
3. `release.yml` builds Windows and Mac installers into a **draft** release on this repo's Releases page.
4. Publish the draft. Installed Windows apps offer the update on next launch. On Mac, the banner
   links to the download page, because unsigned Mac apps can't update themselves. Until the draft
   is published, installed apps can't see it ("Couldn't check for updates").
5. Publishing starts `copy-release.yml`, which copies the release into CalenDash-releases for apps
   installed before 2.1.0. Check that its run is green. If it failed, fix the cause and run it by
   hand: **Actions → Copy release → Run workflow**, with the tag. The copy stays a hidden draft
   until every file is there.

Only publish releases here that `release.yml` built. The app reads `latest.yml` from the newest
release, so one without it (notes only) would break "Check for updates".

Changes to `site/` or `TERMS_OF_SERVICE.md` on `master` are copied to CalenDash-releases by `sync-site.yml`.

---

## Open items and known issues

**Next up**
1. **Finish the class tools:** test them in the installed app with real data, including clicking
   Confirm. This needs Justin's PC. Done in a cloud session on Nov 2, with the built app served
   by `electron/server.js` in headless Chromium and a fake AI: one confirm card added a class and
   a task in that class; a rename with a new color (the task followed); a delete. Each was
   confirmed and saved. To decide: deleting a class (through Copilot or on the Classes page)
   leaves its tasks labeled with the old class name and color.
2. **Intermittent Copilot 502 with Claude Code: fixed in PR #4** (waiting for review). Claude Code
   stops waiting for stdin when nothing arrives within 3 seconds of starting, so a pre-started
   process quit before the next message, and a message that reached it just as it quit got the
   502. CalenDash now writes a newline as soon as Claude Code starts, which cancels that limit.
   PR #4 lists the check to do on Justin's PC.

**Unverified**
3. A real **Google sign-in in the desktop app** with the built-in key (2.0.1 bundled it). Only a
   fake Google server has been tested. Also check whether the Google consent screen is "In
   production". In "Testing", sign-ins expire every 7 days and only listed test users can sign in.
4. **Mac build** has never run on a real Mac. It's unsigned. If macOS says "damaged", try ad-hoc
   signing (`"identity": "-"`). Steps: `docs/mac-test-checklist.md`. CI did build
   `CalenDash-2.0.1-universal.dmg` for the 2.0.1 release (0 downloads as of Nov 2).
5. **Ollama** has only been tested against a fake Ollama server. A cloud session couldn't do the
   real test on Nov 2: its network policy blocks ollama.com and registry.ollama.ai.

**Waiting for review**
6. **Terms of Service: fixed in PR #5.** The desktop app facts are corrected (`127.0.0.1:47321`,
   the app-data folder). The license is now "free to use, all rights reserved" everywhere (Justin's
   choice, Nov 2; 2.0.1 and earlier stay MIT). `TERMS_VERSION` moves to `2026-11-02`, so users
   accept the Terms again after the next release. Merging publishes the Terms and download page
   right away; the in-app parts arrive with the next release.

**Known limitations**
7. **Gemini CLI and OpenCode** don't work as agents on this PC, for reasons outside CalenDash.
   Google no longer serves Gemini CLI to personal accounts, and OpenCode returns a server error.
8. **Housekeeping (on Justin's PC):** the project folder holds leftovers. `dog-blog/` (unrelated),
   the `*.bak` files and `release-test/` are already gitignored, so delete them whenever they're no
   longer needed. `.superpowers/` isn't ignored: commit it, ignore it or delete it.

**Fixed on Nov 2 in PR #6**
- `scripts/install.mjs` used only the first piped answer and gave every later question its default,
  "Proceed?" included. Each piped answer now reaches its own question (`scripts/prompt.mjs`,
  `tests/installPrompt.test.mjs`).
- The Oct 15 `HANDOFF.md` is merged into this file (see History) and removed.

**Later (ideas, not started)**
Backup reminder · code signing and notarization · Microsoft Store listing · automatic update
install · Linux packages · Google app verification (removes the "unverified app" screen and the 100-user cap).

---

## History

Kept from the Oct 15 `HANDOFF.md`, which this file replaced on Nov 2. Its status section was out of
date and is left out.

### Timeline

- **Oct 12:** 1.0.0 and 1.1.0, the browser version (redesign, calendar sync, Google two-way sync).
- **Oct 15:** 1.2.0 (launch intro). Desktop app built (milestones below), Copilot AI sources, fast
  mode and pre-started agents, the Copilot tab.
- **Oct 16:** in-app updates and the installer wizard. Releases moved to the public
  CalenDash-releases repo and the code repo became private. 2.0.0 published (PR #1; site sync fix in PR #2).
- **Oct 18:** 2.0.1: built-in Google key bundled, Windows agent CLI discovery fixed.
- **Nov 2:** Copilot class tools (PR #3) and fixes in PRs #4 to #6.
- **Dec 9:** the open pull requests were merged (the Dash chat, class tools, the Terms and license,
  and fixes). Both repos are public. From 2.1.0, releases are published in the code repo and copied
  to CalenDash-releases (`docs/superpowers/specs/2026-12-09-releases-in-original-repo-design.md`).

### Desktop app milestones (Oct 15)

Built by the Antigravity agent from `docs/desktop-app-goal.md` and the design spec
`docs/superpowers/specs/2026-10-15-desktop-app-design.md`.

| Milestone | Commit | What it added |
|---|---|---|
| M1 Desktop shell | `00fbba7` | `server/icsProxy.js` and `server/google.js` export plain handlers (Vite plugins wrap them). `electron/server.js` (static files, SPA fallback, `/api` routing, localhost-only, port-in-use error). `electron/main.js` (single instance, navigation lock, links open in the system browser, app-data paths). `electron/preload.cjs`. System-browser Google sign-in in `dataStore.jsx`. Advanced "use your own key" section in Settings. |
| M2 First launch | `94828c8` | "Before you start" Terms step (`TermsStep.jsx`, saves `calendash-terms-accepted`). Desktop-only update banner (`UpdateBanner.jsx`). |
| M3 Packaging | `467c4b6` | `build/icon.png` and the electron-builder config (files limited to `dist/`, `electron/`, `server/`, `package.json`). The one-click installer became a Welcome, Installing, Finish wizard on Oct 16 (`03dd364`). |
| M4 CI | `36782a0` | `ci.yml` (lint, test, build) and `release.yml` (Windows and Mac draft release with the built-in Google key from repo secrets). |
| M5 Download page | `62e1678` | `site/index.html` and the README download section. Its Pages workflow was removed on Oct 16 (`6892fc7`); `sync-site.yml` now copies the page to the public repo. |
| M6 Ship prep | `89076e6` | Version 2.0.0, `docs/mac-test-checklist.md`, git history secret scan. |

### Copilot AI sources: test results (Oct 15, on Justin's PC)

Built from `docs/superpowers/specs/2026-10-15-ai-sources-design.md` and
`docs/superpowers/plans/2026-10-15-ai-sources.md`.

| Check | Result | Evidence |
|---|:---:|---|
| Saved OpenAI keys keep working; GitHub tokens get a clear message | ✅ | `tests/aiSource.test.mjs`, `tests/aiRelay.test.mjs`; the retirement message checked live through Vite and the desktop server. |
| Key prefix picks the provider | ✅ | `tests/aiFormats.test.mjs`; also checked in the settings panel. |
| All three request formats give identical proposals | ✅ | `tests/aiFormats.test.mjs`; a fake provider produced a real confirm card in the browser. |
| Ollama detection and chat | ⚠️ | Only against a fake Ollama, in tests and the UI (open item 5). |
| Agents detected, model menus filled | ✅ | All five found with versions. Models: Claude 4, Codex 3 (its own cache), Gemini 1, Antigravity 10 and OpenCode 172 (both live). |
| Lockdown proof per agent | ⚠️ | Told to create `proof.txt` and fetch a local page holding a secret word: Claude Code, Codex and Antigravity passed (no file, no visit). Antigravity's plan mode can still run sandboxed commands (seen listing files), so its settings note says so. Gemini CLI and OpenCode couldn't be tested. |
| Real messages: sees the calendar, proposes a task | ⚠️ | A made-up planner with an assignment due tomorrow on a subscribed calendar. Claude Code ✅✅ (28 s, 22 s), Codex ✅✅ (53 s, 49 s), Antigravity ✅✅ (125 s, 71 s on its default model; about 13 s with `gemini-3.8-flash-low`). Gemini CLI ❌: Google no longer serves it to personal accounts ("migrate to the Antigravity suite"). OpenCode ❌: "Unexpected server error" for any prompt (its log shows `plugin.copilot error=Missing key`). |
| Fast mode (on) | ✅ | Low thinking effort, and Claude Code with `--safe-mode` (the user's own plugins and hooks don't run; one was writing into the agent's folder). Same 5-question test, normal vs fast: Claude Code 5/5 in 56 s vs 5/5 in 24 s; Codex 5/5 in 122 s both ways; Antigravity 3/5 in 764 s vs 5/5 in 116 s. |
| Pre-started agents (Claude Code and Codex) | ⚠️ | Through the app path, all answers correct: Claude Code 7.5 s → 5.4 s, Codex 25.2 s → 20.8 s, with messages sent back to back. Claude Code stops waiting for stdin 3 s after it starts, so at normal typing speed its process had already quit (open item 2). Antigravity was slower pre-started (model time 14 to 48 s vs 10 to 12 s cold, cause unknown), so it isn't. |
| Works in the desktop app | ✅ | The desktop server answers `/api/ai/detect`, `/models` and `/chat` with the real handler and serves the same page. |
| Found and fixed while testing | ✅ | Copilot couldn't see subscribed-calendar events (assignments from school feeds); the built-in mode read sample data instead of the real planner; Antigravity's prompt flag; agents' real errors hidden behind warnings; the 2-minute agent limit was too short (now 3); Ollama detection too strict on a busy PC. |

### Other checks on record

- **Installer contents (Oct 16):** `app.asar` holds only `dist/`, `electron/`, `server/`,
  `package.json`, and in `node_modules` only `electron-updater` and its dependencies.
- **Secret scan (Oct 15):** git history clean as of `89076e6`. The only pattern match was the
  scan command written in `docs/desktop-app-goal.md`.

---

## Other docs

- `CLAUDE.md`: working rules for Claude sessions (read automatically)
- `README.md`: user-facing guide (install, calendars, Copilot, privacy)
- `TERMS_OF_SERVICE.md`: shown on first launch and on the public site
- `docs/desktop-app-goal.md`, `docs/copilot-tab-goal.md`: build briefs for past features
- `docs/mac-test-checklist.md`: steps for testing on a Mac
