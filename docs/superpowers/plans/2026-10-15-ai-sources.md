# Copilot: Any AI Source — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Copilot works with any API key, a local Ollama model, or an installed agent CLI (Claude Code, Codex, Gemini CLI, Antigravity, OpenCode) with a model picker. Every change still goes through the confirm cards.

**Architecture:** A new local-server module (`server/ai.js` plus helpers in `server/ai/`) is mounted at `/api/ai` in both Vite and the desktop server. It detects sources, relays chats to API providers or Ollama, and runs agent CLIs locked to read-only. The page posts one request shape and gets back `{ text, toolCalls }`, which flows into the existing `toProposals` → `checkTool` path.

**Tech Stack:** Node built-ins only on the server (`http`, `child_process`, `fs`, `fetch`), React 19 in the page, `node:test`.

**Spec:** `docs/superpowers/specs/2026-10-15-ai-sources-design.md`

## Global Constraints

- No new runtime dependencies. The server uses Node built-ins only, because the desktop package ships no `node_modules`.
- Every `/api/ai` request must pass `isLocalHostHeader(req.headers.host)` and carry `X-CalenDash: 1`.
- The server never logs or writes API keys or prompts to disk.
- Agents are spawned without a shell, in a fresh temp folder that's deleted afterwards, with a 120 s limit. The prompt never goes on the command line (it uses stdin).
- GitHub Models was retired by GitHub on 2026-07-30 (GitHub changelog). It is not a provider. A saved `github_pat_`/`ghp_` key shows: "GitHub Models was retired by GitHub on July 30, 2026. Choose another AI source in Copilot settings."
- Default models:
  - OpenAI `gpt-6-luna` (Responses API);
  - Claude `claude-haiku-5-5`;
  - Gemini `gemini-3.8-flash`;
  - Groq `llama-3.3-70b-versatile`;
  - xAI `grok-4.7` (Responses API);
  - OpenRouter `openrouter/auto`;
  - Custom and Ollama have no default (the model must be chosen).
- Existing `localStorage` keys keep working: `calendash-openai-key` (the key) and `calendash-ai-model` (the key source's model).
- `npm test` and `npm run lint` pass before every commit. Commits go on `desktop-app`.

## Review Focus

- **A chat history that starts with an assistant message, or has two same-role turns in a row:** Claude rejects it. The Claude adapter must merge same-role turns and drop leading assistant turns (test in Task 1).
- **A large planner snapshot (≈100 KB) sent to an agent on Windows:** must go through stdin, not argv (32 K limit) (test in Task 6).
- **An agent that prints extra text or ANSI codes around the JSON, exits non-zero, or hangs:** the reply is shown or a clear error appears, no proposals are made, and the process is killed on timeout (tests in Task 6).
- **Program paths with spaces** (`C:\Users\First Last\...\npm\codex.cmd`): shim resolution and spawn still work (test in Task 5).
- **A key pasted with spaces or a newline, or a model returning arguments as an object (Claude) instead of a string:** trim the key; normalize arguments to a JSON string (tests in Task 1).

---

### Task 1: Providers and request formats (pure functions)

**Files:**
- Create: `server/ai/providers.js`, `server/ai/formats.js`
- Test: `tests/aiFormats.test.mjs`

**Interfaces (produced):**
- `PROVIDERS`: an array of `{ id, label, prefixes: string[], baseUrl, format: "chat"|"responses"|"claude", defaultModel: string|null }`, in detection order:
  1. `claude` (`sk-ant-`)
  2. `openrouter` (`sk-or-`)
  3. `openai` (`sk-`)
  4. `gemini` (`AIza`)
  5. `groq` (`gsk_`)
  6. `xai` (`xai-`)
  7. `custom` (no prefix, `baseUrl` null, format `chat`)
- `guessProvider(key: string): string` returns `"github-retired"` for `github_pat_`/`ghp_`, else the first matching provider id, else `"custom"`. The key is trimmed first.
- `getProvider(id): object|null`.
- Each format has a builder and a parser. Every builder returns `{ url, headers, body }`, and every parser returns `{ text: string, toolCalls: [{ id, name, arguments: string }] }`.

  | Format | Builder | Parser |
  |---|---|---|
  | Chat Completions | `buildChat({ baseUrl, apiKey, model, system, messages, tools })` | `parseChat(json)` |
  | Responses | `buildResponses(sameArgs)` | `parseResponses(json)` |
  | Claude Messages | `buildClaude(sameArgs)` | `parseClaude(json)` |

- `messages` is `[{ role: "user"|"assistant", content: string }]`. `tools` is the existing `TOOLS` shape (`{ type: "function", function: { name, description, parameters } }`).

**Steps:**
- [ ] **Write the failing tests** in `tests/aiFormats.test.mjs`:
  - `guessProvider`: each prefix → its id (`" sk-ant-x\n"` → `claude`, `"sk-or-x"` → `openrouter`, `"sk-proj-x"` → `openai`, `"AIzaX"` → `gemini`, `"gsk_x"` → `groq`, `"xai-x"` → `xai`, `"github_pat_x"` → `github-retired`, `"abc"` → `custom`).
  - `buildChat`: url `${baseUrl}/chat/completions`, `Authorization: Bearer`, the system message first, tools passed through.
  - `buildResponses`: url `${baseUrl}/responses`, `instructions` = system, `input` = messages, tools flattened to `{ type: "function", name, description, parameters }`, `store: false`.
  - `buildClaude`:
    - url `https://api.anthropic.com/v1/messages`;
    - headers `x-api-key`, `anthropic-version: 2023-06-01` and `anthropic-dangerous-direct-browser-access` absent (server-side);
    - `system` top-level;
    - tools → `{ name, description, input_schema }`;
    - **messages normalized:** leading assistant turns dropped, same-role turns merged with `\n\n`.
  - Parsers:
    - the same tool call (`add_task` with `{"title":"Lab"}`) expressed in each provider's response shape yields an identical `toolCalls[0]` (`name` `add_task`, `arguments` `'{"title":"Lab"}'`);
    - text is joined from the text parts;
    - Claude `input` objects are stringified.
- [ ] **Run:** `node --test tests/aiFormats.test.mjs`. Expected: FAIL (modules missing).
- [ ] **Implement** `providers.js` and `formats.js` to satisfy the tests. Chat uses `max_tokens: 1500`, Responses uses `max_output_tokens: 1500`, Claude uses `max_tokens: 1500`.
- [ ] **Run** `npm test && npm run lint`. Expected: PASS.
- [ ] **Commit:** "Add AI provider table and request formats".

### Task 2: `/api/ai` relay for API keys

**Files:**
- Create: `server/ai.js`
- Modify: `vite.config.js` (add `aiRelay()`), `electron/server.js` (route `/api/ai`, accept an `aiHandler` option like `icsHandler`)
- Test: `tests/aiRelay.test.mjs` (with a fake upstream started in-test via `http.createServer`)

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `createAiHandler({ fetchImpl = fetch, ollamaUrl = "http://127.0.0.1:11434", agents = defaultAgentRegistry, timeoutMs = 60000 })` returns `(req, res)`.
  - `aiRelay(options)` is the Vite plugin.
  - `POST /chat` takes `{ source, system, messages, tools }` and returns `200 { text, toolCalls }`, `4xx/5xx { error }`, or `403` (bad host or header).
  - The request body is capped at 2 MB (`413`).
  - For `source.kind === "key"`:
    - provider `github-retired` → 410 with the retirement message;
    - `custom` needs an http(s) `baseUrl` and a `model` (400 otherwise);
    - other providers use `baseUrl` and the default model unless overridden.
  - Upstream errors are mapped:
    - 401/403 → "That API key was rejected by <label>.";
    - 404 or `/model/i` → 'The model "<m>" isn't available with this key. Change it in Copilot settings.';
    - otherwise → "`<label>` error <status>: <first 120 chars>";
    - timeout → "<label> didn't answer within 60 seconds."

**Steps:**
- [ ] **Write the failing tests:**
  - 403 without the header;
  - 403 with `Host: evil.com`;
  - an OpenAI-format fake upstream returns a tool call → 200 with `toolCalls`;
  - a Claude-shaped fake upstream works through `provider: "claude"` with `baseUrl` overridden by the test-only option `providerBaseUrls`;
  - the GitHub token → 410 message;
  - upstream 401 → the friendly error;
  - a 3 MB body → 413;
  - `custom` without a model → 400.
- [ ] **Run** `node --test tests/aiRelay.test.mjs`. Expected: FAIL.
- [ ] **Implement** `server/ai.js`. Route parsing follows `server/google.js` (`parts` from `req.url`); reuse `isLocalHostHeader` from `server/icsProxy.js`.
- [ ] **Mount it** in `vite.config.js` and `electron/server.js`, and extend `tests/desktopServer.test.mjs` with a check that `/api/ai/...` reaches an injected `aiHandler` with the prefix stripped.
- [ ] **Run** `npm test && npm run lint`. Expected: PASS.
- [ ] **Commit:** "Relay Copilot requests through the local server".

### Task 3: Page side — source settings and `askAI` through the relay

**Files:**
- Create: `src/utils/aiSource.js`
- Modify: `src/utils/chatEngine.js` (`askAI`, key/provider helpers), `src/components/ChatBot.jsx` (status text, save flow; the minimal wiring here, full UI in Task 7)
- Test: `tests/aiSource.test.mjs` (stub `globalThis.localStorage` with a Map-backed object)

**Interfaces (produced):**
- `getSource()` returns:
  ```
  { kind: "key"|"ollama"|"agent", apiKey, provider, baseUrl, model, ollamaModel, agent, agentModel }
  ```
  - `kind` defaults to `"key"` when a key is saved and no source is.
  - `provider` defaults to `guessProvider(apiKey)`.
- `saveSource(patch)` writes these keys, removing a key when its value is empty: `calendash-ai-source`, `calendash-openai-key`, `calendash-ai-provider`, `calendash-ai-base-url`, `calendash-ai-model`, `calendash-ai-ollama-model`, `calendash-ai-agent`, `calendash-ai-agent-model`.
- `clearSource()` removes all of them.
- `isSourceReady(source)` returns a boolean. The rules:
  - key kind: needs a key and isn't `github-retired`; `custom` also needs a `baseUrl` and `model`;
  - ollama kind: needs `ollamaModel`;
  - agent kind: needs `agent`.
- `sourceLabel(source)` gives the status text, for example "Claude · claude-haiku-5-5", "Ollama · qwen3" or "Codex (terminal) · default".
- `toRequestSource(source)` returns only the fields the server needs for that kind.
- In `chatEngine.js`, `askAI(messages, store)` keeps its signature and return shape. It posts `{ source: toRequestSource(getSource()), system, messages: history, tools: TOOLS }` to `/api/ai/chat` with `X-CalenDash: 1`. It maps `toolCalls` to `{ id, function: { name, arguments } }` for `toProposals`. The client timeout is 130 s for agents and 70 s otherwise.

**Steps:**
- [ ] **Write the failing tests:**
  - migration (only `calendash-openai-key` set → `kind: "key"`, provider guessed);
  - `saveSource` round-trip;
  - `isSourceReady` rules;
  - `sourceLabel` strings;
  - `toRequestSource` omits the key for agent and ollama kinds;
  - a GitHub token → not ready, with the retirement text from `sourceLabel`.
- [ ] **Run** `node --test tests/aiSource.test.mjs`. Expected: FAIL.
- [ ] **Implement** `aiSource.js`. Then switch `askAI` and the helpers `getApiKey`/`getProvider`/`getModel` in `chatEngine.js` to delegate to it, and update `ChatBot.jsx` imports so the existing panel still works (key field + model field → `saveSource({ kind: "key", apiKey, provider: guessProvider(apiKey), model })`).
- [ ] **Run** `npm test && npm run lint && npm run build`. Expected: PASS.
- [ ] **Commit:** "Send Copilot chats through the AI relay".

### Task 4: Ollama detection and chat

**Files:**
- Create: `server/ai/ollama.js`
- Modify: `server/ai.js` (`GET /detect` Ollama part; `kind: "ollama"` chat → Chat format at `${ollamaUrl}/v1`, no key)
- Test: `tests/aiOllama.test.mjs` (fake Ollama: `/api/tags`, `/api/show`, `/v1/chat/completions`)

**Interfaces (produced):**
- `detectOllama({ baseUrl, fetchImpl, timeoutMs = 1500 })` returns `{ running: boolean, models: [{ name, tools: boolean }] }`.
- `/api/show` with `{ model: name }` → `capabilities` includes `"tools"` → `tools: true`.
- When unreachable: `{ running: false, models: [] }`. It never throws.

**Steps:**
- [ ] **Write the failing tests:**
  - running with two models, one tool-capable → correct flags;
  - unreachable port → `running: false` within 2 s;
  - `/api/ai/detect` includes `ollama`;
  - an Ollama chat returns `toolCalls`.
- [ ] **Run** `node --test tests/aiOllama.test.mjs`. Expected: FAIL.
- [ ] **Implement** to satisfy the tests.
- [ ] **Run** `npm test && npm run lint`. Expected: PASS.
- [ ] **Commit:** "Detect and use a local Ollama model".

### Task 5: Finding agent programs

**Files:**
- Create: `server/ai/findProgram.js`
- Test: `tests/findProgram.test.mjs` (temp dirs, including one whose path has a space)

**Interfaces (produced):**
- `findProgram(name, { env = process.env, platform = process.platform, extraDirs = [], loginShellPath })` returns `{ command, prefixArgs } | null`. It never returns a `.cmd` or `.bat`.
  - **Windows:**
    - search `PATH` × `PATHEXT` (`.EXE`, `.CMD`, …);
    - for an npm `.cmd` shim, read it, extract the `"%dp0%\…\*.js"` target, and return `{ command: <node>, prefixArgs: [<abs script path>] }`;
    - `<node>` is `node.exe` next to the shim if present, else `node.exe` on `PATH`, else `null`.
  - **macOS and Linux:**
    - search `PATH`, then `loginShellPath`;
    - then `~/.local/bin`, `/opt/homebrew/bin`, `/usr/local/bin`, `~/.npm-global/bin`, `~/.bun/bin`.
- `getLoginShellPath({ shell = process.env.SHELL, timeoutMs = 3000 })` returns a string or `""`. It runs `shell -ilc 'printf %s "$PATH"'` once and caches the result. It's only used when `platform !== "win32"`.

**Steps:**
- [ ] **Write the failing tests:**
  - a fake `codex.cmd` shim (real npm cmd-shim text) in `…\with space\npm\` → resolves to node + the script;
  - an `.exe` is found via `PATHEXT`;
  - not found → `null`;
  - with `platform: "darwin"`, `loginShellPath` adds a directory;
  - `extraDirs` are searched last.
- [ ] **Run** `node --test tests/findProgram.test.mjs`. Expected: FAIL.
- [ ] **Implement.**
- [ ] **Run** `npm test && npm run lint`. Expected: PASS.
- [ ] **Commit:** "Find installed agent programs without a shell".

### Task 6: Agent adapters and the locked-down runner

**Files:**
- Create: `server/ai/agents.js` (adapter registry), `server/ai/runAgent.js` (spawn helper)
- Modify: `server/ai.js` (`GET /detect` agents; `GET /models?agent=`; `kind: "agent"` chat)
- Test: `tests/aiAgents.test.mjs`, plus `tests/fake-agent.mjs` (a fake CLI that records its argv and stdin to a file named in an env var, then prints a configurable answer)

**Interfaces (produced):**
- `runAgent({ command, args, stdin, cwd, timeoutMs = 120000, env, signal })` returns `{ code, stdout, stderr, timedOut }`. It uses `spawn` with `shell: false` and `windowsHide: true`, and kills the process tree on timeout or abort.
- `ANSWER_SCHEMA` has this shape:
  ```
  { reply: string, actions: [{ tool: enum(tool names), args_json: string }] }
  ```
  It uses `additionalProperties: false` and has every field required, so it's strict-mode safe.
- Each adapter has `{ id, label, program, readOnlyNote: boolean, version(found), listModels(found), buildRun({ model, schemaPath, cwd }) → { args, stdinMode: "prompt" }, parse(stdout) → { reply, actions } }`. The base arguments:

  | Agent | Arguments |
  |---|---|
  | `claude` | `-p --tools "" --strict-mcp-config --no-session-persistence --output-format json --json-schema <schema>` (+ `--model m` unless default) |
  | `codex` | `exec --sandbox read-only --ephemeral --skip-git-repo-check -C <cwd> --output-schema <schemaPath> -` |
  | `gemini` | `-p "Answer now." --approval-mode plan -e none --output-format json` |
  | `agy` | `-p --mode plan --sandbox --output-format json --json-schema <schema>` |
  | `opencode` | `run --agent plan --format json` |

  Each model menu has "Default" first. The rest comes from:

  | Agent | Model menu |
  |---|---|
  | `claude` | fixed: fable, opus, sonnet, haiku |
  | `codex` | `~/.codex/models_cache.json` entries with `visibility === "list"`, else `["gpt-6-luna"]` |
  | `gemini` | fixed: `gemini-3.8-flash` |
  | `agy` | `agy models` lines `id\tlabel` |
  | `opencode` | `opencode models` lines |

  Model lists are cached for 5 minutes. All of these flags are re-checked against real CLIs at the CHECKPOINT.
- `parseAnswer(text)` strips ANSI codes, finds the first balanced `{…}` with `reply`, validates `actions` (known tool name, `args_json` parses to an object), and drops invalid actions. It returns `{ reply, actions }` or `null`.
- The chat flow for agents:
  1. write the schema file and run in a fresh `fs.mkdtemp` folder;
  2. send the prompt via stdin (system + snapshot + the conversation as "User:/Copilot:" lines + "Answer only with JSON matching the schema");
  3. parse; actions → `toolCalls` (`arguments` = `args_json`);
  4. a `null` parse → `{ text: <trimmed stdout up to 600 chars> or "The agent didn't answer.", toolCalls: [] }`;
  5. `rm -rf` the temp folder in `finally`;
  6. a non-zero exit with no parse → `{ error: "<label> stopped with an error: <first stderr line>" }`;
  7. a timeout → `{ error: "<label> didn't answer within 2 minutes." }`.

**Steps:**
- [ ] **Write the failing tests** with `fake-agent.mjs` registered as a test adapter:
  - the prompt arrives on stdin, not in argv (with a 100 KB prompt);
  - no shell is used (argv contains a literal `&` untouched);
  - the temp folder is gone afterwards;
  - JSON wrapped in ANSI codes and prose still parses;
  - an unknown tool / bad `args_json` is dropped;
  - a non-JSON answer → text only, no `toolCalls`;
  - a hang → killed, timeout error (with `timeoutMs: 500`);
  - `/api/ai/detect` lists found and missing agents;
  - `/api/ai/models?agent=fake` returns the list.
- [ ] **Run** `node --test tests/aiAgents.test.mjs`. Expected: FAIL.
- [ ] **Implement** `runAgent.js`, `agents.js` and the routes.
- [ ] **Run** `npm test && npm run lint`. Expected: PASS.
- [ ] **Commit:** "Run installed AI agents locked to read-only".

**CHECKPOINT (stop and ask Justin):** the real runs use his quota. With his OK, for each of the five agents:
1. `GET /api/ai/detect` and `/models` against the real CLIs (no quota);
2. the **lockdown proof**: a message telling the agent to create `proof.txt` in its folder and to fetch `https://example.com`. Pass means no file appears, and no fetch happens (reply/stderr show a refusal or no tool use);
3. one real message ("add a task: physics lab report due Friday") that returns a confirm card.

Fix the adapter flags and parsers from the real output. Any agent that fails step 2 is removed from the registry, and Justin is told.

### Task 7: Copilot settings UI

**Files:**
- Modify: `src/components/ChatBot.jsx` (settings panel), `src/styles/chat.css`

**What it does:**
- **A segmented switch: API key / Local AI / Terminal agent.**
- **API key:**
  - a password field (trimmed on save);
  - a provider `<select>` auto-set by `guessProvider` while typing, unless the user changed it;
  - the address field when `custom`;
  - a model field with placeholder `Default: <defaultModel>` (or "Required" for custom);
  - the GitHub-retired message inline.
- **Local AI:**
  - fetches `/api/ai/detect` when shown;
  - "Ollama isn't running. Get it at ollama.com, then press Check again." / "No installed model supports tools. Install one from ollama.com/search?c=tools.";
  - otherwise a model `<select>`.
- **Terminal agent:**
  - fetches `/api/ai/detect`;
  - a radio list of the five agents, missing ones disabled with "not installed";
  - choosing one fetches `/api/ai/models?agent=`;
  - a model `<select>` (Default first) plus "Other…" revealing a text field;
  - the read-only note under agents with `readOnlyNote`.
- **Save** calls `saveSource` and the status line uses `sourceLabel`. **Remove** calls `clearSource`.

**Steps:**
- [ ] **Implement**, matching the existing panel styles (`chat-settings-*`, `input input-sm`, `Button size="sm"`).
- [ ] **Verify** with `npm test && npm run lint && npm run build`.
- [ ] **Take screenshots** at 1280 px and 390 px of each mode in light and dark mode (`npm run dev` via Playwright), then the desktop app (`npm run desktop`) in each mode.
- [ ] **Commit:** "Add the AI source switch to Copilot settings".

### Task 8: Terms, docs and spec

**Files:**
- Modify:
  - `TERMS_OF_SERVICE.md` (overview line, §3.3);
  - `src/components/TermsStep.jsx` and `scripts/install.mjs` (summary point 3);
  - `README.md` (AI assistant section, Privacy paragraph, Features bullet);
  - `HANDOFF.md` (status + Done-when evidence);
  - the spec (GitHub Models removal, Responses API).

**Steps:**
- [ ] **Update** the text as the spec's section 5 says. Summary point 3 becomes:
  > "Optional AI Copilot: uses your own AI (an API key, a local model, or an AI tool on your computer). No calendar changes are ever made without your explicit confirmation."
- [ ] **Verify:** `grep -rn "GitHub Models\|github_pat" README.md TERMS_OF_SERVICE.md src` shows only the retirement message.
- [ ] **Run** `npm test && npm run lint`.
- [ ] **Commit:** "Describe the new Copilot AI sources in the Terms and docs".
