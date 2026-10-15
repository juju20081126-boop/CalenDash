# CalenDash — Project Handoff Documentation

**Date:** October 15, 2026  
**Version:** 2.0.0  
**Branch:** `desktop-app`  
**License:** MIT  

---

## 1. Project Overview

**CalenDash** is a local-first calendar, schedule planner, and task management desktop application with an integrated AI assistant. It is packaged with **Electron** and powered by an internal Node.js server listening on a fixed port (`47321`), requiring no remote account, subscription, or central server.

### Key Value Propositions
* **100% Local-First & Private:** Planner data resides in `localStorage`. Google tokens and keys live in the user's OS application data directory (`%APPDATA%\calendash` on Windows, `~/Library/Application Support/calendash` on macOS).
* **Cross-Platform:** Available as a one-click NSIS Windows installer (`.exe`) and macOS Universal disk image (`.dmg`).
* **Universal Calendar Sync:**
  * **Google Calendar:** Two-way sync via external browser OAuth and background status polling.
  * **Apple iCloud & Microsoft Outlook:** Subscribes to read-only iCal (`.ics`/`webcal://`) feeds with automated background polling.
* **AI Copilot with Human Confirmation:** Integrated AI assistant (supports OpenAI and GitHub Models) requiring explicit confirmation for every mutation.

---

## 2. Desktop App Architecture & Milestones

### Milestone 1: Local Desktop Server & Electron Shell (Commit `00fbba7`)
- Modularized `server/icsProxy.js` and `server/google.js` with exported handlers.
- Created `electron/server.js` with static asset serving, SPA routing, API forwarding, Host header validation, and `EADDRINUSE` handling.
- Implemented `electron/main.js` with single-instance lock, `will-navigate` origin lock, external URL routing, and app-data path resolution.
- Updated `src/store/dataStore.jsx` and `src/components/SettingsPage.jsx` with external browser Google sign-in flow and Advanced bring-your-own-key section.

### Milestone 2: Terms Step & Update Banner (Commit `94828c8`)
- Added "Before you start" `TermsStep.jsx` before onboarding, persisting `calendash-terms-accepted: "2026-10-15"`.
- Built desktop-only `UpdateBanner.jsx` checking `releases/latest` API with semver comparison and dismissal persistence.
- Added responsive styling and unit tests (`tests/updateBanner.test.mjs`).

### Milestone 3: Local Packaging & Windows Installer (Commit `467c4b6`)
- Generated 1024×1024 `build/icon.png` from `public/favicon.svg`.
- Configured `electron-builder` in `package.json` with NSIS per-user one-click settings, macOS DMG layout, and strict files whitelist.
- ASAR inspection confirmed **zero** `node_modules` bundled inside `app.asar`.
- Verified installer execution, shortcut creation, and clean uninstallation.

### Milestone 4: CI/CD Workflows (Commit `36782a0`)
- Added `.github/workflows/ci.yml` (runs lint, tests, and build on push/PR).
- Added `.github/workflows/release.yml` (parallel Windows & macOS draft release packaging with built-in Google key handling).

### Milestone 5: Download Page & Documentation (Commit `62e1678`)
- Built `site/index.html` static download page with OS auto-detection, fallback download links, light/dark mode, and mock first-open dialogs.
- Created `.github/workflows/pages.yml` deploying `site/` to GitHub Pages.
- Updated `README.md` prioritizing "Download the Desktop App" and updating macOS instructions.

### Milestone 6: Release Preparation (Commit `HEAD`)
- Completed 3 security audit git history scans (no secrets or private data in git history).
- Bumped version to `2.0.0` in `package.json`.
- Authored `docs/mac-test-checklist.md` for borrowed Mac verification.

---

## 3. Specification Deliverables ("Done When" Matrix)

| # | Spec Requirement | Status | Verification Evidence / Details |
|---|---|:---:|---|
| 1 | Browser version keeps working | ✅ Verified | `npm test` passes 55/55 tests; `npm run lint` passes with 0 errors; `npm run dev` and `start.bat` work. |
| 2 | Desktop app runs on Windows | ✅ Verified | Window opens at 1280×800; local server serves port 47321; iCal subscriptions load; external links open in system browser; data persists across restart. |
| 3 | Single-instance lock | ✅ Verified | Second launch focuses the first window instead of opening a second instance or erroring. |
| 4 | First launch shows Terms | ✅ Verified | "Before you start" screen appears on first launch; remembers acceptance; re-prompts on version bump. Screenshots: `m2-terms-*`. |
| 5 | Update banner | ✅ Verified | Shows when newer version is released; dismisses cleanly; silent offline failure. Screenshot: `m2-update-banner.png`. |
| 6 | Windows installer packages and installs | ✅ Verified | `release/CalenDash Setup 1.0.0.exe` installs per-user with no admin prompt; Start Menu & Desktop shortcuts created; clean uninstall from Settings → Apps. |
| 7 | Zero `node_modules` in package | ✅ Verified | `npx @electron/asar list` verifies `app.asar` contains only `dist/`, `electron/`, `server/`, and `package.json`. |
| 8 | GitHub Actions CI & Releases | ⚠️ Awaiting Push | `.github/workflows/ci.yml` and `release.yml` configured; awaiting Justin's explicit go-ahead to push branch and tag. |

---

## 4. Pending External Steps for Justin

1. **GitHub Secrets:**
   - Add `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in GitHub Repo Settings → Secrets and variables → Actions.
2. **Git Push & Tag:**
   - Push `desktop-app` branch to GitHub: `git push -u origin desktop-app`.
   - Push release tag (e.g. `v2.0.0-rc.1` or `v2.0.0`): `git tag v2.0.0 && git push origin v2.0.0`.
3. **Draft Release Verification:**
   - Confirm draft release is generated on GitHub Releases with `.exe` and `.dmg`.
   - Test Google sign-in using the built-in key on Windows.
4. **macOS Testing:**
   - Test `CalenDash-2.0.0.dmg` on a borrowed Mac following [`docs/mac-test-checklist.md`](docs/mac-test-checklist.md).
5. **Publish Release & Enable Pages:**
   - Publish the GitHub draft release.
   - Enable GitHub Pages in repo settings with source set to GitHub Actions.
