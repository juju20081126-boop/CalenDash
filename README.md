# CalenDash

A calm, local-first planner for your schedule, tasks and to-dos. It brings in your
**Google Calendar, Outlook and Apple Calendar** events, runs on your own computer,
and needs no account.

## Features

- **Overview dashboard**: what's next, task progress, today's to-dos, a mini month calendar and countdowns to upcoming deadlines
- **Schedule**: day, week and month views with a live "now" line, overlapping events side by side, and click-an-empty-slot to add
- **Two-way Google Calendar sync**: events you add or edit show up in Google, and Google's show up here (see below)
- **Calendar subscriptions**: paste any calendar's private iCal link (Google, Outlook, Apple, ManageBac…) to see its events, read-only. Refreshes every 30 minutes.
- **Tasks** grouped by Overdue / Today / This week / Later, with classes and colors
- **To-dos**, **Notes**, **Classes** and a **Focus timer**
- **AI assistant (Dash)**: ask what's due, or say "add a task: physics lab report due Friday". Works with any AI API key, a local Ollama model, or an AI agent you already have installed (Claude Code, Codex, Gemini CLI, Antigravity, OpenCode). Nothing changes until you confirm (see below)
- Light, dark or follow-your-system theme; works on phones and tablets too
- Keyboard shortcuts: press <kbd>?</kbd> inside the app

## Privacy

There is no server and no sign-up. Everything is saved in your browser on your own
computer. Calendar links are fetched by CalenDash's small local server (it runs on
your machine while the app is open), because Google, Outlook and iCloud don't let web
pages download those links directly. Nothing is sent anywhere else, unless you turn
on the AI assistant (see [AI assistant](#ai-assistant)).

Use **Settings → Your data** to download a backup or move to another computer.

## Download the Desktop App

The easiest way to use CalenDash on Windows or Mac. No terminal, no Node.js, and no account needed.

- **Windows:** Download the latest `CalenDash-Setup-<version>.exe` (for example `CalenDash-Setup-2.0.0.exe`) from [Releases](https://github.com/juju20081126-boop/CalenDash-releases/releases/latest). Double-click to install. On the "Windows protected your PC" screen, click **More info → Run anyway**.
- **macOS:** Download the latest `CalenDash-<version>-universal.dmg` (for example `CalenDash-2.0.0-universal.dmg`) from [Releases](https://github.com/juju20081126-boop/CalenDash-releases/releases/latest). Drag CalenDash into your Applications folder. On first open, macOS will state the app cannot be opened because Apple cannot check it for malicious software. Click **Done**, then go to **System Settings → Privacy & Security**, scroll to the Security section, click **Open Anyway**, and enter your password.

### Moving data from the browser version
If you previously used CalenDash in your web browser:
1. In your browser version, go to **Settings → Your data → Export data** and download your backup JSON.
2. In the CalenDash desktop app, go to **Settings → Your data → Import data** and select that file.

### Updates

On Windows, CalenDash checks for a new version each time it starts. When one is out, a banner offers
**Update**: it downloads inside the app with a progress bar, then **Restart to update** installs it and
reopens CalenDash. You can also check any time in **Settings → About & updates**. On Mac, the banner
links to the download page instead (unsigned Mac apps can't update themselves).

**Shipping an update (maintainers):** bump `version` in `package.json`, merge into `master`, tag `v<version>`
and push the tag; GitHub Actions builds a draft release with the installers and `latest.yml` on this repo's
[Releases](https://github.com/juju20081126-boop/CalenDash/releases) page. Publish the draft and installed apps
offer it on their next launch; a copy goes to [CalenDash-releases](https://github.com/juju20081126-boop/CalenDash-releases)
for apps installed before 2.1.0. Full steps are in [PROJECT_HANDOFF.md](PROJECT_HANDOFF.md#shipping-an-update).

---

## Run from Source (Developers & Linux)

You need [Node.js](https://nodejs.org/) 20.19 or newer (pick the LTS download).

### Guided Interactive Installer
An interactive setup wizard walks you through accepting the [Terms of Service](TERMS_OF_SERVICE.md), lets you choose exactly what to install (dependencies, template data, production build, desktop shortcut), and handles setup automatically:

- **Windows:** double-click **`install.bat`** (or run `npm run setup`)
- **macOS:** double-click **`install.command`**
- **Linux:** run `./install.sh`

### Quick Launch (Direct Start)
- **Windows:** double-click **`start.bat`**
- **macOS:** double-click **`start.command`**
- **Linux:** run `./start.sh`

The first launch installs dependencies (about a minute). Every launch then builds CalenDash
and opens your browser at <http://localhost:5173>. Keep the window open while you use CalenDash.

Prefer a terminal?

```bash
git clone <this-repo-url>
cd calendash
npm install
npm run build
npm run preview -- --port 5173
```

Working on the desktop app?
- `npm run desktop`: builds the web app and runs the Electron desktop application.
- `npm run dev`: runs the Vite development server with hot module replacement.
- `npm run dist`: packages the installer locally for your current operating system.
- **Windows:** double-click **`update.bat`** to rebuild the installer from this folder and install it over
  your desktop app (it closes CalenDash, installs, and reopens it). The build includes your local data, so
  keep that installer to yourself.

## Terms of Service & Privacy
CalenDash is 100% local-first and stores your schedules, tasks, notes, and credentials on your computer. Please see [TERMS_OF_SERVICE.md](TERMS_OF_SERVICE.md) for full terms, privacy guarantees, and license details.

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

## Two-way Google Calendar sync

Settings → **Google Calendar** connects your main Google calendar both ways:
its events show up in CalenDash and can be edited there, and events you add,
change or delete in CalenDash go to Google within seconds. Changes made in
Google arrive every couple of minutes (and whenever you come back to the tab).

Events that existed in CalenDash before you connected are never pushed by
surprise. Use **Copy to Google** if you want them there. Disconnecting removes
Google's events from CalenDash; they stay in Google.

### One-time setup (whoever distributes CalenDash does this once)

Google requires every app that signs people in to have its own OAuth client:

1. In [Google Cloud Console](https://console.cloud.google.com/projectcreate), create a project.
2. Enable the [Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com).
3. **Google Auth Platform**: set the app name and support email (*Branding*);
   choose *External* and **Publish app** (*Audience*). Testing mode makes
   sign-ins expire every 7 days. Add the scope `.../auth/calendar.events`
   (*Data access*).
4. **Clients → Create client → Desktop app**, then **Download JSON**.
5. Save it as `google-oauth.json` in the CalenDash folder (or put
   `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in `.env.local`). No restart needed.

Until Google reviews the app, people see an "unverified app" screen
(Advanced → Go to CalenDash) and at most 100 people can connect.

**Where things live:** the sign-in is stored only on your computer in
`.calendash/google-token.json`. Both that folder and `google-oauth.json` are
gitignored. CalenDash only asks for access to calendar events (plus your email
address to show which account is connected).

## AI assistant

**Dash** is the AI assistant. It has its own page in the sidebar, and on other pages the chat
bubble in the bottom-right corner opens it. Both share one conversation, and **New chat** starts
over. Once you choose an AI source it can:

- answer questions about your tasks, events, to-dos and classes ("what's due this week?")
- **add, edit, complete and delete** tasks, events and to-dos ("move my study group to 4 PM",
  "tick off pack lab notebook")

**Every change needs your confirm.** Dash never edits anything on its own. It shows a card that
lists exactly what will change, for example *Add task "Physics lab report", due Fri, Oct 16 at
11:59 PM*, with **Confirm** and **Cancel** buttons. Nothing is saved until you click Confirm, and
Cancel leaves everything as it was. Deletes get a red warning icon.

### Choosing an AI source

The model button is in the message box, at the bottom right, just left of the send button. It shows
the model in use (for example **Haiku**), or, for an agent program on its default model, the
program's name (for example **Claude Code**). Until you set up an AI it says **Set up AI**, and
clicking it opens **Dash's AI settings** right away.

Once an AI is set up, the button opens a menu: the AI's name at the top, then its models, then
**Switch AI…**. For Claude Code the models are Default, Fable, Opus, Sonnet and Haiku. For
Ollama they are your installed models that can use tools. An API key has just the model in use.
Pick a model to use it. **Switch AI…** opens **Dash's AI settings**, where you pick one:

- **API key**: paste a key from any AI provider. CalenDash recognizes OpenAI (`sk-…`),
  Claude (`sk-ant-…`), Gemini (`AIza…`), OpenRouter (`sk-or-…`), Groq (`gsk_…`) and xAI
  (`xai-…`) keys and picks the provider for you; you can change it in the **Provider** menu.
  For any other service (Mistral, DeepSeek, LM Studio…), choose **Custom** and enter its
  OpenAI-compatible address and a model name. Leave **Model** empty to use the provider's
  default (for example `gpt-6-luna` on OpenAI or `claude-haiku-5-5` on Claude).
- **Local AI**: if [Ollama](https://ollama.com) is running on your computer, pick one of your
  installed models that supports tools. Free and private, with no key, but it needs a fairly
  fast computer.
- **Agent CLI**: if you have Claude Code, Codex, Gemini CLI, Antigravity or OpenCode installed,
  pick it, then pick a model (the list comes from the agent itself where it can say). It uses
  that program's own sign-in, so no key is needed. CalenDash runs it in its read-only mode in
  an empty temporary folder: Claude Code runs with all its tools turned off; the others can
  still read files on your computer but can't change them. Each message starts the program,
  so answers take a little longer.

Click **Save**. The model button shows which AI or model is in use. **Turn off** goes back to local
mode, where Dash only answers a few fixed questions and can't change anything.

GitHub Models was retired by GitHub on July 30, 2026, so GitHub tokens no longer work.

### Where things are saved and what is sent

Your choice, key and model are saved in this browser's local storage on your computer
(`calendash-ai-…` settings, and `calendash-openai-key` for the key). They are never written to
a file or the CalenDash folder.

When you send a message, CalenDash's local server on your computer passes it, the recent chat,
and a snapshot of your planner to the AI you chose: the provider's servers for an API key,
Ollama on your computer, or the agent program on your computer (which then talks to its own
service under your account). The snapshot has your name and school, classes, tasks, to-dos,
events from a week ago to two months ahead, and the sender and subject of any imported emails.
Nothing else is sent, and nothing goes through any CalenDash server.

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Start CalenDash on port 5173 |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build (calendar sync works here too) |
| `npm test` | Run the tests (calendar parsing, sync, assistant tools) |
| `npm run lint` | Run ESLint |

## Project layout

```
server/icsProxy.js     local relay that downloads calendar feeds (dev + preview server)
server/google.js       Google sign-in (OAuth + PKCE) and Calendar API calls; token stays on disk locally
server/ai.js           Dash's AI relay: API keys, a local Ollama, or an installed agent CLI
server/ai/             providers and request formats, Ollama detection, agent finder and runner
src/utils/googleSync.js  two-way sync: mapping and merging local <-> Google events
src/utils/chatEngine.js  AI assistant: builds the request, turns tool calls into proposals
src/utils/assistantTools.js  what the assistant may change: checks, confirm-card wording, store calls
src/utils/ics.js       .ics parsing: repeating events, exceptions, time zones (ical.js)
src/utils/events.js    one event model for local events, synced events and task deadlines
src/store/dataStore.jsx  all app data, saved to localStorage
src/components/        pages and UI (Overview, Schedule, Tasks, To-dos, Notes, Classes, Settings)
src/styles/app.css     design system and page styles (tokens live in src/index.css)
```

## Tech

React 19, Vite, Framer Motion, date-fns, ical.js, Lucide icons.

## License

Free to use, all rights reserved. See [LICENSE](LICENSE). Versions 2.0.1 and earlier were released under
the MIT License.
