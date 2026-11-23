# CalenDash — Project Handoff

**Updated:** November 2, 2026
**Version:** 2.0.1 (published, marked "Latest" in the public releases repo)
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
| Latest release | **v2.0.1**, published Oct 18, 2026 in [CalenDash-releases](https://github.com/juju20081126-boop/CalenDash-releases/releases). v2.0.0 was published Oct 16. |
| Tests | **184/184 pass** (`npm test` on Nov 2, and in GitHub CI on PR #3). |
| Newest work | **Copilot can now manage classes** (PR #3). New tools `add_class`, `update_class` and `delete_class`, plus batched checking (`checkBatch` / `executeBatch`), so one confirm card can add a class *and* tasks that use it. The system prompt now tells the AI it can guess classes from task and calendar titles. Files: `src/utils/assistantTools.js`, `src/utils/chatEngine.js`, `src/components/ChatBot.jsx`, `tests/assistantTools.test.mjs`, `tests/aiContext.test.mjs`. Proposals were spot-checked in the installed app (Oct 19), but **Confirm was never clicked with real data**. |
| Repos | Code: `juju20081126-boop/CalenDash` (**private**). Public: `juju20081126-boop/CalenDash-releases` (installers, update files, download page, Terms). |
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

---

## Where data and secrets live

| What | Where |
|---|---|
| Planner data | Renderer `localStorage`: `calendash-data`, `calendash-sync` |
| AI settings and key | `localStorage`: `calendash-ai-…`, `calendash-openai-key` (never written to disk by CalenDash) |
| Installed desktop app | `%LOCALAPPDATA%\Programs\calendash` |
| Desktop app data (Google token, optional own key) | `%APPDATA%\calendash` (Windows), `~/Library/Application Support/calendash` (Mac) |
| From-source Google token | `.calendash/google-token.json` (gitignored) |
| Seed data | `src/data/*.json`: personal and gitignored, compiled into local builds. `*.example.json` files are committed. |
| Built-in Google key | `electron/google-client.json` (gitignored), written by `release.yml` from repo secrets |
| GitHub secrets | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `RELEASES_TOKEN` (a fine-grained PAT for CalenDash-releases; **it expires**, and releases stop building when it does) |

> **Never share a build from `release/`.** `npm run dist` and `update.bat` compile your personal
> `src/data` into the app. Only distribute builds that GitHub Actions makes.

---

## Working on it

```bash
npm test          # 184 tests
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
3. `release.yml` builds Windows and Mac installers into a **draft** release in CalenDash-releases.
4. Publish the draft. Installed Windows apps offer the update on next launch. On Mac, the banner
   links to the download page, because unsigned Mac apps can't update themselves.

Changes to `site/` or `TERMS_OF_SERVICE.md` on `master` are copied to the public repo by `sync-site.yml`.

---

## Open items and known issues

**Next up**
1. **Finish the class tools:** test them in the installed app with real data, including clicking
   Confirm. This needs Justin's PC.
2. **Intermittent Copilot 502** with Claude Code: *"Input must be provided either through stdin
   or as a prompt argument when using --print"*. It happens on a request right after another one.
   The likely cause is the pre-started agent process. A retry works. Not investigated yet.

**Unverified**
3. A real **Google sign-in in the desktop app** with the built-in key (2.0.1 bundled it). Only a
   fake Google server has been tested. Also check whether the Google consent screen is "In
   production". In "Testing", sign-ins expire every 7 days and only listed test users can sign in.
4. **Mac build** has never run on a real Mac. It's unsigned. If macOS says "damaged", try ad-hoc
   signing (`"identity": "-"`). Steps: `docs/mac-test-checklist.md`.
5. **Ollama** has only been tested against a fake Ollama server.

**Needs a decision from Justin**
6. **Terms of Service are out of date.** They call CalenDash "open-source" under MIT, but the code
   repo is now private. They also describe the relay as `localhost:5173` and the token as
   `.calendash/google-token.json`, which isn't true for the desktop app. `package.json` and
   `LICENSE` also say MIT.

**Known limitations**
7. **Gemini CLI and OpenCode** don't work as agents on this PC, for reasons outside CalenDash.
   Google no longer serves Gemini CLI to personal accounts, and OpenCode returns a server error.
8. `scripts/install.mjs` ignores piped answers after the first line. Interactive use is fine.
9. **Housekeeping:** the old `HANDOFF.md` (Oct 15) still says the `desktop-app` branch is unpushed.
   It's useful for its milestone and AI test evidence, but its status section is stale. The project
   folder also holds leftovers: `dog-blog/` (unrelated), `*.bak` files, `release-test/`, and an
   untracked `.superpowers/`.

**Later (ideas, not started)**
Backup reminder · code signing and notarization · Microsoft Store listing · automatic update
install · Linux packages · Google app verification (removes the "unverified app" screen and the 100-user cap).

---

## Other docs

- `CLAUDE.md`: working rules for Claude sessions (read automatically)
- `README.md`: user-facing guide (install, calendars, Copilot, privacy)
- `HANDOFF.md`: Oct 15 detailed log of the desktop app milestones and AI-source test results
- `TERMS_OF_SERVICE.md`: shown on first launch and on the public site
- `docs/desktop-app-goal.md`, `docs/copilot-tab-goal.md`: build briefs for past features
- `docs/mac-test-checklist.md`: steps for testing on a Mac
