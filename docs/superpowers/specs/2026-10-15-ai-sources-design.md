# CalenDash Copilot: Any AI Source — Design

**Date:** 2026-10-15
**Status:** Draft for review
**Ships in:** 2.0.0, before the first desktop release (branch `desktop-app`)

## Goal

Copilot works with whatever AI a student already has:

- **any API key** (OpenAI, Claude, Gemini, OpenRouter, Groq, xAI, or any OpenAI-compatible address);
- a **local AI** (Ollama) running on the computer, with no key;
- an **AI agent CLI** installed on the computer (Claude Code, Codex, Gemini CLI, Antigravity, OpenCode), with no key, where the student picks the agent and then the model.

Whatever the source, every change still goes through Copilot's existing confirm cards.

## Done when

Each item is shown with evidence (test output, screenshot, or command output), not just claimed.

1. `npm test` and `npm run lint` pass, including the new tests listed under Testing.
2. Someone who already saved an OpenAI key keeps working without re-entering it. A saved GitHub token shows a clear message that GitHub Models was retired (see the note under the provider table).
3. Pasting a key picks the right provider for each prefix in the table below (unit tests).
4. For the same tool call, all three adapters (Chat Completions, Responses, Claude) produce identical proposals (unit tests).
5. Ollama detection and chat work against a fake Ollama server. A real Ollama is **not verified**, because it isn't installed on this PC.
6. On this PC, the agent list shows all five installed agents. The Antigravity and OpenCode model menus are filled from their own model lists.
7. **Lockdown proof for each agent:** with the agent's real CLI, a prompt telling it to create a file and to fetch a web page does neither (no file appears; no fetch happens). An agent that fails this isn't offered, and Justin is told.
8. One real message through each agent returns a reply and a confirm card. Items 7 and 8 use Justin's quota, so they're run only with his OK.
9. The same features work in the desktop app (`npm run desktop`): screenshots of the settings panel in all three modes.
10. Terms, the Terms summary, README and HANDOFF describe the new sources accurately.

## Decisions already made

| Decision | Choice | Why |
|---|---|---|
| Sources | API keys, Ollama, and agent CLIs | Justin's call: cover students with a key, with a local model, or with an agent already installed. |
| Request path | **All AI requests go through CalenDash's local server** (`/api/ai`) | One path for all three sources. Avoids providers that block requests from web pages (CORS). Agents must be started by the server anyway. |
| Agents offered | Every supported agent, each locked to read-only | Justin's call. The safety rule below still applies. |
| Supported agents | The five installed on this PC | Only agents that can be tested here. Others (GitHub Copilot CLI, Cursor) can be added later the same way. |
| Ship timing | In 2.0.0, before release | The Terms text changes before any student accepts it, so nobody has to accept twice. |

## 1. Architecture

- **`server/ai.js`**: a new module in the same style as `server/google.js`.
  - It exports `createAiHandler(options)` (a plain request handler) and `aiRelay()` (the Vite plugin wrapper).
  - Like the other handlers, it rejects requests that aren't addressed to localhost or don't carry the `X-CalenDash: 1` header.
- **Mounting:** `vite.config.js` adds the plugin, and `electron/server.js` routes `/api/ai` to the handler (prefix stripped), next to `/api/ics` and `/api/google`.
- **Endpoints:**
  - `GET /api/ai/detect` returns `{ ollama: { running, models: [{ name, tools }] }, agents: [{ id, label, found, version }] }`.
  - `GET /api/ai/models?agent=<id>` returns `{ models: [{ id, label }] }` for that agent.
  - `POST /api/ai/chat` takes `{ source, system, messages, tools }` and returns `{ text, toolCalls: [{ id, name, arguments }] }` or `{ error }`.
  - `source` is one of:
    - `{ kind: "key", provider, apiKey, baseUrl?, model }`
    - `{ kind: "ollama", model }`
    - `{ kind: "agent", agent, model? }`
- **`src/utils/chatEngine.js`:**
  - `askAI` builds the same system prompt and tool list as today, then posts to `/api/ai/chat` instead of calling OpenAI directly.
  - `toolCalls` from every source go through the existing `toProposals` → `checkTool` path, so the confirm cards and their checks stay the single gate.
- **Keys are never logged or written to disk by the server.** They stay in `localStorage` and travel to the local server only with each request.

## 2. The three sources

### API keys

| Provider | Key starts with | Address | Format |
|---|---|---|---|
| Claude (Anthropic) | `sk-ant-` | `https://api.anthropic.com/v1/messages` | Anthropic Messages API (own adapter) |
| OpenRouter | `sk-or-` | `https://openrouter.ai/api/v1` | OpenAI |
| OpenAI | `sk-` | `https://api.openai.com/v1` | OpenAI Responses API |
| Gemini | `AIza` | `https://generativelanguage.googleapis.com/v1beta/openai` | OpenAI (Google's compatible endpoint) |
| Groq | `gsk_` | `https://api.groq.com/openai/v1` | OpenAI |
| xAI | `xai-` | `https://api.x.ai/v1` | OpenAI Responses API |
| Custom | anything else | the address the user types | OpenAI |

- **Detection order:** the most specific prefix wins (`sk-ant-` and `sk-or-` before `sk-`).
  - The guess fills a provider menu the user can change. For example, DeepSeek keys also start with `sk-`, so a DeepSeek user picks Custom.
  - "Custom" shows an address field, for Mistral, DeepSeek, LM Studio or any OpenAI-compatible service.
- **Default models:** each provider gets a cheap, fast, tool-capable default. The exact model names are checked against each provider's docs during the build.
- **Three adapters:** OpenAI Chat Completions (`tools`), the OpenAI Responses API (used by OpenAI and xAI, whose current models support function calling fully only there), and Claude (`tools` with `input_schema`, `tool_use` blocks). All three return the same `{ text, toolCalls }`.
- **GitHub Models is not a provider.** GitHub retired it on July 30, 2026 ([changelog](https://github.blog/changelog/2026-07-30-github-models-is-now-retired/)), so today's GitHub token option already fails. A saved `github_pat_`/`ghp_` key shows: "GitHub Models was retired by GitHub on July 30, 2026. Choose another AI source in Copilot settings."
- **Defaults (checked October 15, 2026):** OpenAI `gpt-6-luna`, Claude `claude-haiku-5-5`, Gemini `gemini-3.8-flash`, Groq `llama-3.3-70b-versatile`, xAI `grok-4.7`, OpenRouter `openrouter/auto`. Custom needs a model name.
- **Errors:** the existing error messages (bad key, unknown model, timeout) are kept and worded per provider.

### Local AI (Ollama)

- **Detection:** `GET http://127.0.0.1:11434/api/tags` lists the installed models, and `/api/show` reports which ones support tools. Only tool-capable models appear in the menu.
- **Chat:** goes to Ollama's OpenAI-compatible `/v1/chat/completions`, through the same OpenAI adapter.
- **When Ollama isn't found:**
  - Settings shows "Ollama isn't running" with a link to ollama.com.
  - If no installed model supports tools, it shows "Install a model that supports tools", naming one example model that is checked at build time.

### Agent CLIs

Each agent has a small adapter with a fixed shape:
- how to find it and read its version;
- how to list its models;
- the exact arguments for one locked-down, non-interactive run;
- how to read its output.

| Agent | Command | Model menu | Locked-down run (verified during the build) |
|---|---|---|---|
| Claude Code | `claude` | Fixed: default, fable, opus, sonnet, haiku | `-p`, `--tools ""`, `--strict-mcp-config`, `--no-session-persistence`, `--output-format json`, `--json-schema` |
| Codex | `codex` | Live from Codex's own model cache (`~/.codex/models_cache.json`), else a built-in list | `exec`, `--sandbox read-only`, `--ephemeral`, `--skip-git-repo-check`, `--output-schema` |
| Gemini CLI | `gemini` | Fixed: default, gemini-3.8-flash | `-p`, `--approval-mode plan`, no extensions, web tools blocked, `--output-format json` |
| Antigravity | `agy` | Live from `agy models` | `-p`, `--mode plan`, `--sandbox`, `--output-format json`, `--json-schema` |
| OpenCode | `opencode` | Live from `opencode models` | `run` with its read-only plan agent, `--format json` |

- **Every model menu** also has a "type a model name" box, and "Default" leaves the choice to the agent.
- **Finding agents:**
  - The server searches `PATH`. On macOS it also reads the login shell's `PATH` once, because apps opened from Finder don't inherit it, and checks the common install folders (`~/.local/bin`, `/opt/homebrew/bin`, `/usr/local/bin`).
  - On Windows, npm-installed agents are `.cmd` shims. They're resolved to the real program or `node` + script, so no shell is ever used.
- **Running:**
  - One process per message, in a new empty temporary folder that's deleted afterwards, with a 2-minute limit.
  - No shell. The prompt is sent through standard input wherever the CLI accepts it; otherwise it's passed as one argument in the argument list, never through a shell.
  - The process is killed if the request is cancelled or times out.
- **Prompt and answer:**
  - The agent gets the same system prompt and planner snapshot as the API sources, plus the list of allowed actions.
  - It must answer as JSON: `{ "reply": string, "actions": [{ "tool": <one of the tool names>, "args": object }] }`. That's enforced by `--json-schema` / `--output-schema` where the CLI supports it, and checked by CalenDash for every agent.
  - `actions` become `toolCalls`. If the output isn't valid, Copilot shows the reply text (or an error) and **no changes are proposed**.

## 3. Settings (Copilot ⚙ panel)

- **An "AI source" switch: API key / Local AI / Terminal agent.**
  - **API key:** the key (hidden), the provider menu (auto-picked), an address field (Custom only) and a model field.
  - **Local AI:** the Ollama status, plus the model menu or the "how to get it" text.
  - **Terminal agent:** the agents found (missing ones greyed out, with their names shown), then the model menu for the chosen agent. Every agent except Claude Code (whose tools are fully off) shows one line: "Read-only: this agent can read files on your computer, but can't change them or go online."
- **The status line** shows the source in use, for example "Claude · haiku", "Ollama · qwen3" or "Codex (terminal) · default".
- **Saved in `localStorage`:**
  - `calendash-ai-source` (`key` / `ollama` / `agent`);
  - `calendash-openai-key` (kept as the key's storage name, so existing keys keep working);
  - `calendash-ai-model` (existing; the model for the API-key source);
  - new: `calendash-ai-provider`, `calendash-ai-base-url`, `calendash-ai-agent`, `calendash-ai-agent-model`, `calendash-ai-ollama-model`.
- **Migration:** a saved key with no saved source counts as `key`, with the provider guessed from the key.

## 4. Safety

- **The rule:** an agent is offered only if its locked-down run demonstrably can't change files, run anything that changes the computer, or reach the internet (Done when item 7). An agent that fails is left out, and Justin is told.
- **Remaining risk (accepted by Justin):** read-only agents can still *read* files on the computer if text in a calendar event or imported email tricks them. Nothing they read can leave the computer except through a proposed change, and every proposed change needs the user's Confirm.
- **No direct access:** the server never gives an agent access to CalenDash's data except the snapshot in its prompt, and never runs anything an agent outputs.
- **Request guards:** `/api/ai` keeps the localhost-only and `X-CalenDash` checks, so other websites can't drive the agents or use a saved key.

## 5. Terms and docs

- **`TERMS_OF_SERVICE.md` §3.3 and the overview line:** AI can come from your own API key, a local model, or an AI tool on your computer. Requests go from CalenDash's local server on your computer to the provider you chose (or to the local tool). The provider's own terms apply.
- **The 4-point summary** (in `TermsStep.jsx` and `scripts/install.mjs`), point 3 becomes: "Optional AI Copilot: uses your own AI (an API key, a local model, or an AI tool on your computer). No calendar changes are ever made without your explicit confirmation."
- **`TERMS_VERSION` stays `2026-10-15`.** The Terms step hasn't shipped to anyone yet, so nobody has accepted the old text.
- **README:** update the AI assistant section (sources, setup, where things are saved, what is sent and through what) and the Privacy paragraph.
- **HANDOFF:** record what's verified, including which agents passed the lockdown proof.

## Testing

- **Automated (`node --test`):**
  - key → provider guessing for every prefix, plus the menu override;
  - the OpenAI-format and Claude-format request builders and response parsers, with identical proposals for the same tool call;
  - `/api/ai/chat` against a fake AI server (in the style of `tests/fake-google-server.mjs`), plus the localhost and header guards;
  - Ollama detection and the tool-capable filter against a fake Ollama;
  - the agent runner against a fake CLI script: arguments, stdin prompt, no shell, temp folder cleaned up, timeout kills the process, invalid JSON means no actions;
  - detection on Windows `.cmd` shims, and macOS `PATH` handling (unit-tested with injected values).
- **Manual on this PC (Claude, with screenshots):**
  - the settings panel in all three modes in the browser and desktop versions;
  - agent detection and model menus.
- **Real runs (only with Justin's OK, since they use his quota):** the lockdown proof and one real message for each agent; a real API key if Justin provides one.

## Out of scope

- Agents that aren't installed on this PC.
- Auto-detecting LM Studio (the Custom address covers it).
- Streaming replies word by word.
- Installing Ollama or agents for the user.
- Changing an agent's own settings or login.

## Milestones

1. **Relay and keys:** `server/ai.js` with both adapters and the provider table; `chatEngine.js` switched to `/api/ai/chat`; migration for saved keys; tests.
2. **Ollama:** detection, model filter, chat; tests with a fake Ollama.
3. **Agents:** detection (Windows shims, macOS PATH), model lists, the locked-down runner, JSON answers; tests with a fake CLI. **CHECKPOINT:** ask Justin before the real lockdown proofs and real messages.
4. **Settings UI:** the source switch and the three panels; screenshots in light and dark mode, browser and desktop.
5. **Terms and docs:** Terms, summary, README, HANDOFF.

Each milestone ends with `npm test` and `npm run lint` passing and a commit on `desktop-app`.
