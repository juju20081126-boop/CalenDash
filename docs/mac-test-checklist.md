# CalenDash macOS Testing Checklist

This checklist is for Justin to run on a borrowed Mac before releasing CalenDash v2.0.0 publicly.

Hardware & OS:
- Architecture: Apple Silicon (M1/M2/M3/M4) or Intel x86_64
- macOS Version: macOS 13 Ventura, 14 Sonoma, or 15 Sequoia

---

## 1. Download & Installation
- [ ] Visit the download page (or the GitHub Release draft page) and download `CalenDash-2.0.0-universal.dmg`.
- [ ] Double-click `CalenDash-2.0.0-universal.dmg` to open the disk image.
- [ ] Verify the DMG layout shows the CalenDash icon and the Applications shortcut.
- [ ] Drag CalenDash into `/Applications`.
- [ ] Eject the disk image.

## 2. Gatekeeper / "Open Anyway" Flow
- [ ] Open `/Applications/CalenDash.app`.
- [ ] Verify macOS displays the prompt:
  > *"“CalenDash” cannot be opened because Apple cannot check it for malicious software."*
- [ ] Click **Done** (or **Cancel**).
- [ ] Open **System Settings → Privacy & Security**.
- [ ] Scroll down to the **Security** section.
- [ ] Confirm you see:
  > *“CalenDash” was blocked from use because it is not from an identified developer.*
- [ ] Click **Open Anyway**.
- [ ] When prompted, enter your Mac account password or Touch ID and click **Open**.
- [ ] Confirm CalenDash opens and does not ask again on future launches.

## 3. First Launch: Terms & Welcome Flow
- [ ] Confirm the **"Before you start"** Terms screen appears before the app opens.
- [ ] Click the link **"Read full Terms of Service"** and verify it opens in Safari or default browser (not inside the Electron window).
- [ ] Click **"I agree"**.
- [ ] Confirm the app transitions smoothly to the welcome / onboarding flow (or the main planner if onboarded).

## 4. Calendar Subscription (iCal)
- [ ] Go to **Settings → Connected calendars → Add a calendar**.
- [ ] Paste a public/secret `.ics` or `webcal://` feed link.
- [ ] Save and navigate to **Schedule**.
- [ ] Confirm events from the subscription load and render accurately.

## 5. Google Calendar Sign-in (Built-in OAuth)
- [ ] Go to **Settings → Google Calendar**.
- [ ] Click **Connect Google Calendar**.
- [ ] Confirm the desktop app displays *"Finish signing in in your browser..."* with a active Cancel button.
- [ ] Confirm your default Mac browser (Safari/Chrome) opens the Google sign-in page.
- [ ] Sign in with your Google account and grant calendar permissions.
- [ ] On completion, verify the browser tab displays:
  > *"Signed in! You can close this tab and go back to CalenDash."*
- [ ] Return to CalenDash: confirm it shows your account email and switches to "Connected".
- [ ] Check **Schedule**: confirm your Google events appear.

## 6. External Links
- [ ] Add a task or note with an external link (e.g., `https://google.com`).
- [ ] Click the link: verify it opens in Safari/Chrome and the CalenDash window stays on its own screen.

## 7. Data Persistence Across Relaunch
- [ ] Add a new task: `"Verify Mac persistence"`.
- [ ] Quit CalenDash completely with <kbd>Cmd</kbd> + <kbd>Q</kbd>.
- [ ] Reopen CalenDash from Spotlight or `/Applications`.
- [ ] Confirm CalenDash opens instantly:
  - You are **not** prompted for Terms again.
  - The task `"Verify Mac persistence"` is still present.
  - Google connection is still active and connected.

## 8. Clean Uninstallation
- [ ] Quit CalenDash (<kbd>Cmd</kbd> + <kbd>Q</kbd>).
- [ ] Open Finder → **Applications**.
- [ ] Drag `CalenDash.app` to the **Trash**.
- [ ] Empty Trash.
- [ ] Confirm CalenDash is uninstalled.
