# Dash: a Claude-style chat and a new name for Copilot — Design

**Date:** 2026-11-23
**Status:** Approved by Justin on 2026-11-23
**Branch:** `claude/dash-chat-redesign`, stacked on PR #3 (`copilot-class-tools`)

## Why

Justin wants CalenDash's AI chat to look and work like the AI chat apps he uses every day (the
reference is the Claude app): a clean conversation, and a big message box with the model shown
clearly at the bottom. Today the chat looks like a messaging widget. Every reply sits in a box with
a type label (HELP, TASKS) and a time, and the model is a small grey line under the header
("Claude Code (terminal) · haiku").

He also wants a new name. "Copilot" is Microsoft's AI brand. The assistant is now **Dash**.

## Done when

Each item is shown with evidence (test output, screenshots or command output), not just claimed.

1. `npm test`, `npm run lint` and `npm run build` pass, including the new tests under Testing.
2. Nothing a user sees says "Copilot" any more (sidebar, page title, chat, error messages,
   shortcuts list, README), except the Terms and the installer (follow-up, see Rename). The AI
   calls itself Dash.
3. The chat matches the sketches below, on the Dash page and in the floating bubble, in light
   and dark themes.
4. The model picker shows the model in use and switches models in one click. "Switch AI…" opens
   the full AI settings.
5. AI settings saved before this change keep working without re-entering anything.
6. Confirm cards work exactly as before: a proposal, then Confirm saves it, or Cancel changes nothing.
7. Checked in the installed desktop app, with screenshots.

## Decisions already made

| Decision | Choice | Why |
|---|---|---|
| Name | **Dash** | Justin's pick (Nov 23) from Dash, CalenDash AI and Assistant. |
| Model picker | Lists the models of the AI in use, plus "Switch AI…" | Justin's pick (Nov 23), approach A below. |
| Where it's built | Reshape the existing chat (`ChatBot.jsx`) | The Dash page and the bubble keep sharing one conversation. |
| Base branch | Stacked on PR #3 | #3 changes the same lines of `ChatBot.jsx` and `chatEngine.js`. The PR's base is `copilot-class-tools`, like #6. |

## Approaches considered

**Model picker**

- **A. Models of the AI in use, plus "Switch AI…" (picked).** With Claude Code the menu lists
  Fable, Opus, Sonnet and Haiku. It opens instantly. Moving from Claude Code to Codex takes a
  couple more clicks, through the settings dialog.
- **B. Every AI on the PC in one menu.** One click to switch to anything, but the first time it
  opens it waits for a scan of the PC (a few seconds), and some lists are long (Antigravity has
  about 10 models, OpenCode 172).

**How to build it**

- **Reshape the existing chat in place (picked).** One component, so the page and the bubble
  stay in sync, and confirm cards keep their tested logic.
- A separate chat just for the Dash page: it would split the conversation in two. Today the
  bubble and the page share one.
- A ready-made chat UI kit: a new dependency with its own look, which would clash with CalenDash.

## Goals, non-goals, anti-goals

**Goals:** the rename; a Claude-style conversation and message box; the model picker; an empty
screen with a greeting and suggestions; replies that show simple formatting.

**Not in this change:** choosing between all installed AIs in the picker (approach B); replies
that stream in word by word (the local server returns whole answers); copy, retry, edit and stop
buttons; attachments; saved chat history; anything about what Dash can do.

**Must not happen:** Dash changing data without a confirm card; the page and the bubble showing
different conversations; saved AI settings being lost; replies being able to inject HTML.

## The design

### 1. Layout

The Dash page, before the first message (the top bar is the existing page header):

```
  Justin › ✦ Dash                                          ⟳  ☾  +
 ─────────────────────────────────────────────────────────────────

                                 ✦
                      How can I help, Justin?
            Ask about your schedule, or tell me what to add.

        ╭─────────────────────────────────────────────────────╮
        │ Ask Dash anything…                                  │
        │                                     Haiku ⌄    (↑)  │
        ╰─────────────────────────────────────────────────────╯
         What's due today?  What's overdue?  What's due this week?  …
```

The Dash page in a conversation:

```
  Justin › ✦ Dash                                          ⟳  ☾  +
 ─────────────────────────────────────────────────────────────────
                                                     ✎ New chat
                                       ╭───────────────────────╮
                                       │ What's due this week? │
                                       ╰───────────────────────╯
        You have 3 tasks due this week:
        • Physics lab report, Fri at 11:59 PM
        • …

        ✦ Thinking…

        ╭─────────────────────────────────────────────────────╮
        │ Reply to Dash…                                      │
        │                                     Haiku ⌄    (↑)  │
        ╰─────────────────────────────────────────────────────╯
            Dash can make mistakes. Nothing changes until you confirm.
```

The floating bubble (380 px wide) is the same chat, smaller: a slim top row with ✦ "Dash" and a
New chat button, then the messages and the message box. No line under the box.

### 2. Messages

- **Your messages:** on the right, in a soft grey bubble (`--fill`), normal text colour, up to
  about 80% of the width.
- **Dash's replies:** on the left, plain text across the column. No bubble, no type label, no time.
- **Formatting in replies:** paragraphs, **bold**, *italic*, `code`, lists that start with `-`,
  `*`, `•` or `1.`, and headings shown as bold lines. A small parser (`src/utils/chatFormat.js`)
  turns the text into React elements, never into HTML, so a reply can't inject anything. Links
  stay plain text.
- **Errors** (no answer, the local server isn't running, a missing key): a soft red note in
  Dash's column, so they don't read like answers.
- **Confirm card:** the same rows and buttons as now (Confirm and Cancel, a red icon for
  deletions, grey for changes that can't be made, then "Confirmed" or "Cancelled, nothing
  changed"), drawn as a bordered card under Dash's text.
- **Thinking:** a small ✦ that softly pulses, with "Thinking…", where the reply will appear.
  It stays still with reduced motion.
- The "Copilot ready…" welcome message and the "… connected" and "AI turned off" notes go away.
  The empty screen and the picker show that instead.

### 3. The message box

- A rounded box (about 22 px corners) in the card colour, with a thin border and a soft shadow.
  The border darkens a little while you type.
- The text area grows with what you type, up to about 8 lines, then scrolls. Enter sends,
  Shift+Enter starts a new line.
- Placeholder: "Ask Dash anything…" on the empty screen, "Reply to Dash…" in a conversation.
- On the bottom row, inside the box, on the right: the model picker, then the send button (round,
  in the accent colour; grey and disabled when the box is empty or Dash is thinking).
- On the page only, a small grey line under the box: "Dash can make mistakes. Nothing changes
  until you confirm."

### 4. The model picker

- **Button text:** the model's name ("Haiku"). With the AI's default model, the AI's name
  ("Claude Code"). With no AI set up, "Set up AI", which opens the settings dialog directly.
- **The menu** opens upward from the button, lined up with its right edge. The top line is the
  AI's name in grey ("Claude Code", "OpenAI", "Ollama", or the host of a custom address). Then:
  - Agent CLI: "Default", then the agent's models (`/api/ai/models?agent=…`).
  - Ollama: the models on this PC that can use tools (`/api/ai/detect`).
  - API key: only the current model, since providers don't give us a list. Change it in Switch AI.
  - A divider, then **Switch AI…**
- A ✓ marks the model in use. Picking another saves it right away (same storage key as today),
  closes the menu, and pre-starts the agent with that model (the existing `warmAgent`). The next
  message goes to it, and the conversation stays.
- Long lists scroll inside the menu (about 300 px tall at most). Long names end in "…".
- Keyboard: Enter, Space or ↓ opens it; ↑ and ↓ move; Enter picks; Escape closes and puts focus
  back on the button. Clicking outside closes it.
- Claude Code's model ids get proper names on the server (`fable` → Fable). Other AIs keep the
  names they report.
- If the list can't load, the menu shows "Default", the current model if there is one, and Switch AI.

### 5. Settings dialog ("Switch AI…")

- The existing AI source form (`AiSourceSettings.jsx`: API key, Local AI or Agent CLI, then Save,
  Check again and Turn off), unchanged, inside the app's existing `Modal` (a bottom sheet on narrow
  windows). Title: "Dash's AI settings".
- Saving or turning the AI off closes the dialog, and the picker shows the new AI and model.
- The ⚙ button and the slide-down settings panel in the chat go away.

### 6. Empty screen

- Shown while the conversation is empty: at the start, and after New chat.
- On the page, a centred stack: ✦, "How can I help, Justin?" (the first name from the profile, as
  on Overview; "How can I help?" without a name), and one line: "Ask about your schedule, or tell
  me what to add." The message box sits under it, then the same five suggestion chips as today.
- Without an AI, the line reads "Dash answers a few set questions until you set up an AI.", and the
  picker reads "Set up AI".
- In the bubble, the same, smaller, just above the message box.
- Sending the first message removes the greeting and moves the box to the bottom, with a short
  animation (none with reduced motion).

### 7. Header and New chat

- **Page:** no header inside the chat, since the page header already says "Justin › Dash". A
  "New chat" button sits at the top right of the chat column once there are messages.
- **Bubble:** a slim top row with ✦ "Dash" and a New chat icon button (hidden while the chat is
  empty). The floating button still opens and closes it.
- New chat clears the conversation, like the bin button today, and shows the empty screen.

### 8. What the AI is told

- "You are Dash, the assistant inside Justin's CalenDash planner."
- The formatting rule changes from "No markdown, no bold, no symbols, no italics. For lists, use
  simple dashes." to "Be concise. You can use **bold** for key words and `-` lists. No headings,
  tables or code blocks."
- Replies are no longer run through `stripMarkdown`; the chat draws the formatting. The built-in
  answers (no AI) are unchanged.
- Agents see Dash's earlier turns labelled "Dash:" instead of "Copilot:".
- Everything else (the tools, the planner snapshot, the last 12 messages) is unchanged.

## Rename

**Changes**

| Where | Now | After |
|---|---|---|
| Sidebar, page title, breadcrumb | Copilot | Dash |
| Shortcuts list | "…, Classes, Copilot" | "…, Classes, Dash" |
| Chat labels | "Message Copilot", "Copilot is typing", "Open Copilot" | "Message Dash", "Dash is thinking", "Open Dash" |
| AI instructions | "You are Copilot…" | "You are Dash…" |
| Error messages | "…in Copilot settings." | "…in Dash's AI settings." |
| README, CLAUDE.md, PROJECT_HANDOFF.md | Copilot | Dash (the handoff notes it was called Copilot before) |

**Stays the same, on purpose**

- The page id `copilot` and its shortcut 7, `CopilotPage.jsx`, `ChatBot.jsx`, CSS class names and
  the `calendash-ai-*` storage keys. They're internal; renaming them would churn code and could
  lose saved settings.
- `TERMS_OF_SERVICE.md`, the Terms step ("Optional AI Copilot:") and the installer text. PR #5
  rewrites those same lines, so they're renamed in a follow-up after #5 merges.
- Test fixtures that say "You are Copilot." in fake requests (they test the relay, not the name).

## Files

| File | Change |
|---|---|
| `src/components/ChatBot.jsx` | New layout (empty screen, messages, thinking, New chat) and the settings dialog. Sending, confirming, cancelling and pre-starting agents stay as they are. |
| `src/components/ChatComposer.jsx` (new) | The message box: growing text area, picker, send button. |
| `src/components/ModelPicker.jsx` (new) | The picker button and its menu. |
| `src/utils/chatFormat.js` (new) | Turns reply text into blocks and inline pieces. Plain functions, tested. |
| `src/utils/aiSource.js` | Helpers for the picker: the AI's name and the button text. |
| `src/utils/chatEngine.js` | The AI's name and formatting rule; no more stripping; error wording. |
| `server/ai/agents.js` | Claude Code model names; "Dash:" in the conversation text. |
| `server/ai.js`, `server/ai/providers.js` | Error wording. |
| `src/navigation.jsx`, `src/App.jsx` | The name in the sidebar and the shortcuts list. |
| `src/styles/chat.css`, `src/styles/app.css` | The new look; the page chat drops its card. |
| `tests/*` | New and updated tests (below). |
| `README.md`, `CLAUDE.md`, `PROJECT_HANDOFF.md` | The name. |

## Testing

- **New unit tests:** `chatFormat` (bold, italic, code, lists, numbered lists, headings, plain
  lines, and `<b>` staying text); the picker's button text for each kind of AI (agent with a
  model, agent default, Ollama, API key, custom address, nothing set, retired GitHub token);
  Claude Code's model names from `/api/ai/models`; the AI's instructions start with "You are Dash"
  and allow bold.
- **Updated:** tests that quote "Copilot settings" in error messages.
- `npm test`, `npm run lint` and `npm run build` pass.
- **In the installed app** (rebuilt with `update.bat`): screenshots of the empty page, a
  conversation with a formatted reply, a confirm card confirmed, the picker open, the settings
  dialog, the bubble, and dark mode. One real reply from Claude Code with Haiku.
- **Justin checks** how typing and picking a model feel, and whether the name reads right.

## Calls made while writing this (check these)

1. Replies may show bold and lists, and the AI is told it may use them.
2. No copy, retry, edit or stop buttons, and no saved chat history. Easy to add later.
3. The greeting is "How can I help, Justin?", since Overview already says "Good afternoon".
4. The "Dash can make mistakes…" line sits under the box on the page only.
5. The Terms and the installer get the new name in a follow-up after PR #5.
6. Internal code names stay as they are.
7. No new packages: the formatting parser is a small file in the project.
8. Errors show as a soft red note.
9. The menu row is "Switch AI…" and the dialog is titled "Dash's AI settings".

## Left to the builder

Exact spacing, sizes and animation timing (within the app's existing colours, radii and motion
presets), how the chat is split into component files, and the column width on the page.
