# Goal: a Copilot tab in the sidebar

> **For the agent picking this up:** this is your brief. Justin approved the
> design below on 2026-10-15. Build it, verify it, and report back with evidence.
> If something here turns out to be wrong or impossible, stop and ask instead
> of improvising.

## The goal

The sidebar gets a **Copilot** tab. Opening it shows the existing Copilot chat
full-size, as a page. The tab and the floating chat bubble share **one
conversation**: start a chat in either one and it's waiting in the other.

## What Justin approved

- **Sidebar:** a new **Copilot** item with the `LuSparkles` icon in the "Main
  menu" list, right after Classes. Its shortcut is **7**.
- **Settings shortcut** moves from **7** to **8**. Update the keyboard
  shortcuts list to match ("1–7" covers Overview through Copilot, "8" is
  Settings).
- **The page:** the same chat panel as the bubble, with the header (status, ⚙
  settings, 🗑 clear), the messages, the suggested-question chips and the
  message box. It fills the page height, and on wide screens it sits in a
  centered column about 760px wide so lines stay readable.
- **The bubble:** the floating button is hidden on the Copilot page and works
  as before on every other page.
- **AI source settings** stay behind the ⚙ button, the same as in the bubble.

## How to build it (keep it small)

`ChatBot.jsx` already holds the conversation and stays mounted for the whole
session. Don't move or copy its state. Instead:

1. `src/components/CopilotPage.jsx` (new): renders an empty container and hands
   that DOM node up through a callback ref (`onSlot`).
2. `src/App.jsx`:
   - keep the slot node in state;
   - render `CopilotPage` for `page === "copilot"`;
   - pass the slot to `<ChatBot slot={...} />`;
   - give `main-scroll` the existing `is-fixed` layout on the Copilot page,
     the same mode Schedule uses;
   - change `KEY_TO_PAGE` so `"8"` goes to settings, and update `SHORTCUTS`.
3. `src/navigation.jsx`: add `{ id: "copilot", label: "Copilot", icon: <LuSparkles />, key: "7" }`
   to `NAV`, and set the settings key in `PAGE_META` to `"8"`.
4. `src/components/ChatBot.jsx`: when `slot` is set, hide the floating button
   and render the panel into the slot with `createPortal` from `react-dom`,
   always open, with an extra class such as `is-page`. When `slot` is null,
   it's the floating bubble exactly as today.
5. `src/styles/chat.css`: the `.chat-panel.is-page` styles. No fixed
   position, no floating shadow, it fills its container, the column is
   centered and capped at about 760px, and it works at 390px phone width.

## Read these first

1. `src/components/ChatBot.jsx`: the chat, its state and its effects
2. `src/App.jsx`: page routing, `KEY_TO_PAGE`, `SHORTCUTS`, the `is-fixed` layout
3. `src/navigation.jsx` and `src/components/Sidebar.jsx`: how nav items render
4. `src/styles/chat.css` and `src/styles/app.css` (`.main-scroll`, `.page`, the
   phone rules around line 1590)

## Hard rules

1. **Stay on the `desktop-app` branch.** Commit once at the end, with a short
   imperative message such as "Add a Copilot tab to the sidebar". **Don't
   push.**
2. **Never open, print or commit** `google-oauth.json`, `calendash-key.txt`,
   `.env*`, `.calendash/` or `src/data/*.json`.
3. **`npm run lint`, `npm test` and `npm run build` must pass** before the
   commit.
4. **No extra features.** No new AI abilities, no redesign of the chat, no
   changes to how AI sources work.
5. **Don't use a real AI agent or API key to test.** Check the chat in local
   mode, which needs no AI source. Real agent calls use Justin's quota.
6. **Prove it.** The report includes command output and screenshots. Anything
   not checked gets marked "not verified", with the reason.

## Known traps

- **The chat's effects key off `open`.** That covers focusing the message box
  (`useEffect` on `open`) and starting a chosen agent early (`warmAgent`).
  On the Copilot page the panel counts as open, so both should run there too.
- **Close the floating panel when you go to the Copilot page.** Otherwise it
  pops back open on the next page.
- **The `page-motion` wrapper is keyed by page and fades in.** The portal target
  lives inside it, so the slot node is created and destroyed as you switch
  pages. Your callback ref must handle `null` cleanly.
- **`ChatBot` is lazy-loaded**, so the Copilot page can appear a moment before
  the chat does. That's fine; just make sure nothing crashes in that gap.
- **The last page you visited is restored on launch** (`calendash-page` in
  `localStorage`). Launching straight into Copilot must work.
- **Phones:** the sidebar becomes a slide-out menu, and `.main-scroll` gets
  `padding-top: 62px` at narrow widths. The message box must stay visible
  above the fold at 390px.
- **Typing `7`, `8` or `n` in the message box must not switch pages.** The
  existing `typing` check in `App.jsx` should already handle this, but test it.

## Done when (show evidence for each)

1. `npm run lint`, `npm test` and `npm run build` pass. Paste the summary lines.
2. The Copilot tab is in the sidebar, highlighted when active, and **7** opens
   it. **8** opens Settings. Show screenshots of the expanded and collapsed
   sidebar.
3. **Shared conversation:**
   - send "What's due today?" in the bubble on Overview;
   - open the Copilot tab and see the same messages;
   - send another message there;
   - go back to Overview, open the bubble and see both.

   Show screenshots.
4. The floating button is hidden on the Copilot page and back on other pages.
5. The ⚙ settings panel opens and scrolls on the Copilot page.
6. **Screenshots:** the Copilot page at desktop width and at 390px, in light
   and dark mode, with no horizontal scrolling.
7. Reloading while on the Copilot page lands back on it with no console errors.

**Final report:** one line per item above, marked ✅ verified (with evidence),
⚠️ not verified (with reason) or ❌ failed. Include the commit hash.
