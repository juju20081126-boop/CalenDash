# CalenDash — Project Handoff Documentation

**Date:** October 15, 2026  
**Status:** Working locally; all 47 tests pass. Google Calendar sign-in is not verified end-to-end yet: publishing the Google OAuth app is waiting on Google's verification, and a real sign-in hasn't been tested.  
**License:** MIT  

---

## 1. Project Overview

**CalenDash** is a local-first academic calendar, schedule planner, and task management application with an integrated AI assistant (Copilot). It runs locally on the user's computer via a lightweight Node.js/Vite server, requiring no remote account, subscription, or centralized database.

### Key Value Propositions
* **100% Local-First & Private:** All user tasks, classes, notes, to-dos, and settings are stored locally in browser `localStorage` and local files. No telemetry, no central database.
* **Cross-Platform:** Runs natively on **macOS**, **Windows**, and **Linux** in any modern web browser.
* **Universal Calendar Sync:**
  * **Google Calendar:** Two-way sync via local OAuth 2.0 PKCE flow.
  * **Apple iCloud & Microsoft Outlook:** Subscribes to read-only iCal (.ics) feeds with automated 30-minute background polling.
* **AI Copilot with Human Confirmation:** Integrated AI assistant (supports OpenAI and GitHub Models) that can propose additions, updates, completions, or deletions—never modifying user data without explicit user confirmation.

---

## 2. Recent Updates & Additions

### A. Terms of Service (`TERMS_OF_SERVICE.md`)
* Authored a dedicated [**`TERMS_OF_SERVICE.md`**](TERMS_OF_SERVICE.md) covering:
  * Local-first privacy architecture and absence of central servers.
  * Data boundaries and user ownership.
  * Third-party calendar sync policies (Google, Apple, Outlook).
  * AI Copilot policies (local API key storage, explicit confirmation required for mutations).
  * Standard MIT license warranty disclaimers and limitation of liability.

### B. Guided Interactive Installer
* Built [**`scripts/install.mjs`**](scripts/install.mjs), a cross-platform CLI installer that:
  * Presents the Terms of Service summary and mandates agreement before proceeding.
  * Asks the user which components to install:
    1. Dependencies (`npm install`)
    2. Starter template data (`setup-data.mjs`)
    3. Production build (`npm run build`)
    4. Desktop shortcut creation (Windows `.lnk` or macOS `.command`)
    5. Automatic browser launch
  * Confirms the selection and executes each task with live progress reporting.
  * Supports non-interactive flags (`-y` / `--yes`, `--no-launch`) for automation.

### C. OS-Specific Installer Launchers
* **Windows:** Created [**`install.bat`**](install.bat) (detects Node.js, offers `winget` installation if missing, and launches installer).
* **macOS:** Created [**`install.command`**](install.command) (double-clickable from Finder, verifies Node.js/Homebrew, and executes installer).
* **macOS / Linux Shell:** Created [**`install.sh`**](install.sh).
* **NPM Script:** Added `"setup": "node scripts/install.mjs"` to `package.json`.

---

## 3. Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend UI** | React 19, Framer Motion (animations), React Icons, Inter font |
| **Tooling & Build** | Vite 8, ESLint 10, Node.js test runner |
| **Date & Calendar** | `date-fns 4.x`, `ical.js 2.x` |
| **Local Proxies** | `server/icsProxy.js` (CORS bypass for calendar feeds), `server/google.js` (OAuth & Calendar API relay) |
| **Data Storage** | Browser `localStorage` (runtime state), `.calendash/` (OAuth tokens), `src/data/*.json` (seed data) |

---

## 4. Project Directory Structure

```
AI powered Calander/
├── .calendash/               # Local token storage (gitignored, created on Google login)
├── dist/                     # Compiled production assets
├── scripts/
│   ├── install.mjs           # Interactive setup & installation wizard
│   └── setup-data.mjs        # Seeds default JSON files from *.example.json
├── server/
│   ├── icsProxy.js           # Local relay for iCal feeds
│   └── google.js             # Local Google OAuth & API proxy
├── src/
│   ├── components/           # React UI components (Schedule, Tasks, ChatBot, Settings...)
│   ├── store/                # React state store (dataStore.jsx, useData.js)
│   ├── styles/               # CSS stylesheets and design tokens
│   └── utils/                # Calendar logic, sync engines, AI chat engine, ICS parsers
├── tests/                    # Node test suite (calendar parsing, sync, assistant tools)
├── CalenDash.bat             # Windows shortcut launcher
├── create-shortcut.ps1       # Windows PowerShell desktop shortcut creator (.lnk + icon)
├── install.bat               # Windows interactive installer
├── install.command           # macOS double-clickable installer
├── install.sh                # macOS/Linux shell installer
├── launch-app.ps1            # Windows background process manager & browser launcher
├── start.bat                 # Windows direct start script
├── start.command             # macOS direct start script (double-clickable)
├── start.sh                  # macOS/Linux direct start script
├── package.json              # Project dependencies & scripts
├── README.md                 # User documentation
├── TERMS_OF_SERVICE.md       # Legal and privacy terms of service
└── HANDOFF.md                # This handoff document
```

---

## 5. How to Run & Test

### Installation
* **Windows:** Double-click `install.bat`
* **macOS:** Double-click `install.command` (Right-click → *Open* on first run)
* **CLI:** `npm run setup`

### Daily Usage
* **Windows:** Double-click `start.bat` or the desktop shortcut
* **macOS:** Double-click `start.command` or the desktop shortcut
* **CLI Development:** `npm run dev` (starts Vite dev server with hot module reload on port 5173)

### Running Verification Tests
Execute the full test suite (all 47 tests currently passing):
```bash
npm test
```

### Production Build
```bash
npm run build
npm run preview
```

---

## 6. External Integrations & Configuration

### 1. Google Calendar Two-Way Sync
* Uses Google Cloud OAuth 2.0 with a "Desktop app" client.
* Credentials can be provided in `google-oauth.json` or `.env.local` (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`).
* OAuth tokens are stored locally on the user's disk at `.calendash/google-token.json`.

### 2. Apple / Outlook Calendar Subscriptions
* Users provide their private iCal/webcal URL via **Settings → Connected calendars**.
* Local server downloads feeds on launch and every 30 minutes thereafter.

### 3. AI Copilot (OpenAI / GitHub Models)
* Configured by the user inside the app UI (Chat bubble → ⚙ Settings).
* Requires user's own API key (`sk-...` or GitHub Personal Access Token).
* Keys are kept strictly in browser `localStorage`.
* AI proposals always require explicit user confirmation before modifying events or tasks.

---

## 7. Recommended Next Steps / Roadmap

1. **Native Packaging (Optional):**
   * If users want an installable desktop app without an open browser tab, package the app with **Tauri** or **Electron**.
2. **Automated Data Backup Reminder:**
   * Add a subtle periodic prompt encouraging users to export a data backup (`Settings → Your data`) if they haven't exported in over 30 days.
3. **Continuous Integration (CI):**
   * Configure GitHub Actions workflow to run `npm test` and `npm run lint` on every pull request.
