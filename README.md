# CalenDash

A local-first calendar and to-do app for students. Everything runs in your
browser and your data stays on your own machine — there is no account, no
server, and no sync.

![License](https://img.shields.io/badge/license-MIT-blue)

## Features

- **Month calendar** with per-day event dots and a focused day view
- **Tasks** grouped by class, with due dates and overdue highlighting
- **To-do list** that auto-populates from your tasks and events
- **Notes** with folders and pinning
- **Focus mode** and a quick-add bar for fast capture
- **Light and dark themes**

Your data is stored in the browser's `localStorage` under the key
`calendash-data`.

## Requirements

- [Node.js](https://nodejs.org/) 18 or newer (ships with `npm`)

## Getting started

```bash
git clone <your-repo-url>
cd calendash
npm install
npm run dev
```

Then open <http://localhost:5173>.

`npm install` seeds `src/data/*.json` from the committed `*.example.json`
files, so the app starts with a small set of demo classes, tasks and events.
Existing data files are never overwritten.

### Windows launchers

If you would rather not use a terminal, double-click **`start.bat`**. It frees
port 5173 if a previous run is still holding it, starts the dev server, and
opens your browser once the server is actually ready.

To put a shortcut on your desktop:

```powershell
powershell -ExecutionPolicy Bypass -File create-shortcut.ps1
```

## Using your own data

The app reads four files from `src/data/`:

| File | Contents |
|---|---|
| `tasks.json` | Assignments with due dates, class and type |
| `events.json` | Calendar events keyed by `YYYY-MM-DD` |
| `classes.json` | Class names, colors and links |
| `gmail.json` | Message summaries shown in the Gmail panel |

Each has a matching `*.example.json` showing the exact shape. Edit the
`.json` files to use your own content — they are gitignored, so personal data
never ends up in the repo.

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Start the dev server on port 5173 |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run ESLint |

## Tech

React 19, Vite, Framer Motion, date-fns.

## License

MIT — see [LICENSE](LICENSE).
