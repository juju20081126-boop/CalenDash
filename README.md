# CalenDash

A calm, local-first planner for your schedule, tasks and to-dos. It brings in your
**Google Calendar, Outlook and Apple Calendar** events, runs on your own computer,
and needs no account.

![License](https://img.shields.io/badge/license-MIT-blue)

## Features

- **Overview dashboard**: what's next, task progress, today's to-dos, a mini month calendar and countdowns to upcoming deadlines
- **Schedule**: day, week and month views with a live "now" line, overlapping events side by side, and click-an-empty-slot to add
- **Calendar sync**: paste a calendar's private iCal link and its events appear, including repeating events and time zones. Synced calendars refresh every 30 minutes.
- **Tasks** grouped by Overdue / Today / This week / Later, with classes and colors
- **To-dos**, **Notes**, **Classes** and a **Focus timer**
- Light, dark or follow-your-system theme; works on phones and tablets too
- Keyboard shortcuts: press <kbd>?</kbd> inside the app

## Privacy

There is no server and no sign-up. Everything is saved in your browser on your own
computer. Calendar links are fetched by CalenDash's small local server (it runs on
your machine while the app is open), because Google, Outlook and iCloud don't let web
pages download those links directly. Nothing is sent anywhere else.

Use **Settings → Your data** to download a backup or move to another computer.

## Install

You need [Node.js](https://nodejs.org/) 20.19 or newer (pick the LTS download).

**Windows:** double-click **`start.bat`**.
**macOS:** double-click **`start.command`** (first time: right-click → Open).
**Linux:** run `./start.sh`.

The first launch installs everything (about a minute), then your browser opens at
<http://localhost:5173>. Keep the window open while you use CalenDash. Close it to stop.

Prefer a terminal?

```bash
git clone <this-repo-url>
cd calendash
npm install
npm run dev
```

Windows users can also put a desktop shortcut in place with
`powershell -ExecutionPolicy Bypass -File create-shortcut.ps1`.

## Connecting your calendars

Open **Settings → Connected calendars → Add a calendar** (or do it during first-run
setup) and paste the calendar's iCal link:

| Calendar | Where to find the link |
|---|---|
| **Google** | calendar.google.com → ⚙ Settings → pick your calendar under *Settings for my calendars* → *Integrate calendar* → copy **Secret address in iCal format** |
| **Outlook** | Outlook on the web → Settings → Calendar → *Shared calendars* → *Publish a calendar* → choose *Can view all details* → copy the **ICS** link |
| **Apple / iCloud** | iPhone: Calendar → Calendars → ⓘ → turn on *Public Calendar* → *Share Link*. Mac: right-click the calendar → *Share Calendar* → *Public Calendar* |

Treat these links like passwords: anyone with the link can see that calendar.
Synced calendars are **read-only** in CalenDash. Events you create here stay in CalenDash.

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Start CalenDash on port 5173 |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build (calendar sync works here too) |
| `npm test` | Run the calendar parsing and layout tests |
| `npm run lint` | Run ESLint |

## Project layout

```
server/icsProxy.js     local relay that downloads calendar feeds (dev + preview server)
src/utils/ics.js       .ics parsing: repeating events, exceptions, time zones (ical.js)
src/utils/events.js    one event model for local events, synced events and task deadlines
src/store/dataStore.jsx  all app data, saved to localStorage
src/components/        pages and UI (Overview, Schedule, Tasks, To-dos, Notes, Classes, Settings)
src/styles/app.css     design system and page styles (tokens live in src/index.css)
```

## Tech

React 19, Vite, Framer Motion, date-fns, ical.js, Lucide icons.

## License

MIT. See [LICENSE](LICENSE).
