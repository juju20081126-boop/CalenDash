# CalenDash: notes for Claude

Read `PROJECT_HANDOFF.md` first. It covers what the app is, how it's built, where things live,
and what's still open.

## Commands

```bash
npm ci            # if the Electron download fails: ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci
npm test          # must stay all-pass (tests don't need Electron)
npm run lint      # must stay clean
npm run build
```

## Rules

- Work on a branch and open a pull request. Never push to `master` and never merge pull
  requests; Justin reviews and merges.
- Never create or push a `v*` tag. Tags build installers and publish releases to users.
- Never commit secrets or personal data: `google-oauth.json`, `.env*`, `.calendash/`,
  `calendash-key.txt`, `electron/google-client.json`, or `src/data/*.json` (only the
  `*.example.json` files belong in git).
- Copilot never changes data on its own: every AI action goes through a confirm card. Keep it that way.
- For bug fixes, write a failing test first, then fix it.
- Show evidence before saying something is done (test or command output). If you couldn't
  verify something, say so plainly.
- Don't add features that weren't asked for. Ask before anything hard to undo.
- Write the way the existing code and docs do: short comments, plain English.

## What only Justin's Windows PC can check

A cloud session can't run the installed desktop app (`update.bat`), the AI agent programs
installed on Justin's PC (Claude Code, Codex) as Copilot sources, a real Google sign-in, or the
Windows installer and in-app updates. When a change needs one of these, finish what you can and
give Justin exact steps to check the rest on the PC.
