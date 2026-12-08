/**
 * The agent CLIs Copilot can use, each locked to its read-only mode, plus the
 * prompt they get and how their answers are read.
 *
 * Agents can't call CalenDash's tools directly, so they answer with JSON:
 *   { "reply": "...", "actions": [{ "tool": "add_task", "args_json": "{...}" }] }
 * and the actions become proposals the user confirms, like any other source.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AGENT_LABELS } from "./agentNames.js";

/** Strict-mode safe (every field required, nothing extra), so Codex's --output-schema accepts it. */
export function answerSchema(toolNames) {
  return {
    type: "object",
    additionalProperties: false,
    required: ["reply", "actions"],
    properties: {
      reply: { type: "string" },
      actions: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["tool", "args_json"],
          properties: {
            tool: { type: "string", enum: toolNames },
            args_json: { type: "string" },
          },
        },
      },
    },
  };
}

function describeTool(t) {
  const { name, description, parameters = {} } = t.function || {};
  const props = Object.entries(parameters.properties || {})
    .map(([key, p]) => `"${key}" (${p.type || "any"}${p.description ? `: ${p.description}` : ""})`)
    .join(", ");
  const required = (parameters.required || []).join(", ");
  return `- ${name}: ${description}${props ? ` Arguments: ${props}.` : ""}${required ? ` Required: ${required}.` : ""}`;
}

export function buildAgentPrompt({ system, messages, tools }) {
  const conversation = messages.map((m) => `${m.role === "assistant" ? "Dash" : "User"}: ${m.content}`).join("\n\n");
  return `${system}

Actions you can propose (each one only happens after the user confirms it in CalenDash):
${tools.map(describeTool).join("\n")}

Conversation so far:
${conversation}

Reply to the user's last message. Answer with only one JSON object and no other text, in exactly this shape:
{"reply": "<your message to the user>", "actions": [{"tool": "<action name>", "args_json": "<the action's arguments as a JSON string>"}]}
Use "actions": [] when nothing should change. Don't use any tools, files, commands or the web: everything you need is above.`;
}

/* ── Reading answers ── */

const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;?]*[ -/]*[@-~]`, "g");
const MAX_SCAN = 200000;

/** Every balanced {...} in the text, in order, skipping braces inside strings. */
function* balancedObjects(text) {
  for (let start = text.indexOf("{"); start !== -1; start = text.indexOf("{", start + 1)) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === '"') inString = false;
      } else if (ch === '"') inString = true;
      else if (ch === "{") depth++;
      else if (ch === "}" && --depth === 0) {
        yield text.slice(start, i + 1);
        break;
      }
    }
  }
}

function validActions(actions, toolNames) {
  if (!Array.isArray(actions)) return [];
  const out = [];
  for (const a of actions) {
    if (!a || !toolNames.includes(a.tool)) continue;
    let args = a.args_json ?? a.args;
    if (typeof args === "string") {
      try {
        args = JSON.parse(args);
      } catch {
        continue;
      }
    }
    if (!args || typeof args !== "object" || Array.isArray(args)) continue;
    out.push({ tool: a.tool, args_json: JSON.stringify(args) });
  }
  return out;
}

/** The first { reply, actions } object in the text, or null. */
export function parseAnswer(text, toolNames) {
  const clean = String(text || "").replace(ANSI, "").slice(0, MAX_SCAN);
  for (const candidate of balancedObjects(clean)) {
    let obj;
    try {
      obj = JSON.parse(candidate);
    } catch {
      continue;
    }
    if (obj && typeof obj.reply === "string") return { reply: obj.reply.trim(), actions: validActions(obj.actions, toolNames) };
  }
  return null;
}

function jsonDocs(stdout) {
  try {
    return [JSON.parse(stdout)];
  } catch {
    const docs = [];
    for (const line of stdout.split(/\r?\n/)) {
      try {
        docs.push(JSON.parse(line));
      } catch {
        /* not a JSON line */
      }
    }
    return docs;
  }
}

/** Places the answer may hide in: the raw output, and every string inside JSON the agent printed. */
function answerCandidates(stdout) {
  const objects = [];
  const strings = [];
  const textParts = [];
  const walk = (v, key) => {
    if (typeof v === "string") {
      strings.push(v);
      if (key === "text") textParts.push(v);
    } else if (v && typeof v === "object") {
      if (typeof v.reply === "string") objects.push(JSON.stringify(v));
      for (const [k, child] of Object.entries(v)) walk(child, k);
    }
  };
  jsonDocs(stdout).forEach((d) => walk(d));
  return [...objects, ...strings, textParts.join(""), stdout];
}

export function readAnswer(outputs, toolNames) {
  for (const output of outputs) {
    if (!output) continue;
    for (const candidate of answerCandidates(output)) {
      const answer = parseAnswer(candidate, toolNames);
      if (answer) return answer;
    }
  }
  return null;
}

function errorText(value) {
  if (!value || typeof value !== "object") return null;
  if (typeof value.error === "string" && value.error) return value.error;
  if (value.error && typeof value.error === "object") return value.error.data?.message || value.error.message || errorText(value.error);
  for (const child of Object.values(value)) {
    const text = errorText(child);
    if (text) return text;
  }
  return null;
}

/**
 * The line that explains why an agent failed: skips warnings and stack frames
 * printed before it, and reads errors some agents print as JSON on stdout.
 */
export function agentErrorMessage(stderr, stdout) {
  const lines = String(stderr || "").replace(ANSI, "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    .filter((l) => !/^warn(ing)?\b/i.test(l) && !/^at\s/.test(l));
  const line = lines.find((l) => /error|failed|denied|not (logged|signed) in|unauthori[sz]ed/i.test(l)) || lines[0];
  if (line) return line.slice(0, 300);
  for (const doc of jsonDocs(String(stdout || ""))) {
    const text = errorText(doc);
    if (text) return String(text).slice(0, 300);
  }
  return null;
}

/** Something readable to show when the agent didn't answer in JSON. */
export function fallbackText(stdout) {
  try {
    const doc = JSON.parse(stdout);
    const text = doc.result ?? doc.response ?? doc.text;
    if (typeof text === "string") return text.trim().slice(0, 600);
  } catch {
    /* plain text */
  }
  return String(stdout || "").replace(ANSI, "").trim().slice(0, 600);
}

/** "id<TAB>label" lines (Antigravity) or bare "provider/model" lines (OpenCode). */
export function parseModelLines(stdout) {
  const models = [];
  for (const raw of String(stdout || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.includes("\t")) {
      const [id, label] = line.split("\t");
      if (id.trim()) models.push({ id: id.trim(), label: (label || id).trim() });
    } else if (/^[\w.:-]+(\/[\w.:-]+)*$/.test(line)) {
      models.push({ id: line, label: line });
    }
  }
  return models;
}

/** Codex keeps the list it shows in its own model picker. */
function codexModels() {
  try {
    const cache = JSON.parse(fs.readFileSync(path.join(os.homedir(), ".codex", "models_cache.json"), "utf8"));
    const list = (cache.models || [])
      .filter((m) => m.slug && m.visibility === "list")
      .map((m) => ({ id: m.slug, label: m.display_name || m.slug }));
    if (list.length) return list;
  } catch {
    /* no cache yet */
  }
  return [{ id: "gpt-6-luna", label: "GPT-6-Luna" }];
}

const fixed = (ids) => async () => ids.map((id) => ({ id, label: id }));
const withModel = (flag, model) => (model ? [flag, model] : []);

/**
 * Each agent: how to list its models and the exact arguments for one
 * locked-down, non-interactive run. The prompt always goes in on stdin.
 */
export const AGENTS = [
  {
    id: "claude",
    label: AGENT_LABELS.claude,
    program: "claude",
    readOnlyNote: false, // --tools "" switches every tool off
    // Claude Code stops waiting for stdin when nothing arrives within 3 s of starting (2.1.300 to at least
    // 2.1.316), which broke processes started ahead of time. Any first input cancels that limit.
    stdinAtStart: "\n",
    listModels: async () => [
      { id: "fable", label: "Fable" }, { id: "opus", label: "Opus" },
      { id: "sonnet", label: "Sonnet" }, { id: "haiku", label: "Haiku" },
    ],
    // fast: low thinking effort, and --safe-mode skips the user's plugins, hooks, MCP servers and CLAUDE.md
    // (--bare would be quicker still, but it ignores the user's Claude sign-in).
    buildRun: ({ model, schemaJson, fast }) => ({
      args: ["-p", "--tools", "", "--strict-mcp-config", "--no-session-persistence", "--output-format", "json", "--json-schema", schemaJson,
        ...(fast ? ["--effort", "low", "--safe-mode"] : []), ...withModel("--model", model)],
    }),
  },
  {
    id: "codex",
    label: AGENT_LABELS.codex,
    program: "codex",
    readOnlyNote: true,
    listModels: async () => codexModels(),
    buildRun: ({ model, schemaPath, cwd, fast }) => {
      const outputFile = path.join(cwd, "last-message.txt");
      return {
        args: ["exec", "--sandbox", "read-only", "--ephemeral", "--skip-git-repo-check", "-C", cwd, "--output-schema", schemaPath, "--output-last-message", outputFile,
          ...(fast ? ["-c", 'model_reasoning_effort="low"'] : []), ...withModel("-m", model), "-"],
        outputFile,
      };
    },
  },
  {
    id: "gemini",
    label: AGENT_LABELS.gemini,
    program: "gemini",
    readOnlyNote: true,
    listModels: fixed(["gemini-3.8-flash"]),
    buildRun: ({ model }) => ({
      args: ["-p", "Answer now, following the instructions above.", "--approval-mode", "plan", "-e", "none", "--output-format", "json", ...withModel("-m", model)],
    }),
  },
  {
    id: "agy",
    label: AGENT_LABELS.agy,
    program: "agy",
    // Started ahead of time it answered slower (model time 14-48 s vs 10-12 s cold, Oct 15), so it starts per message.
    prewarm: false,
    // Plan mode doesn't switch Antigravity's tools off: it can still run sandboxed commands, e.g. to list files.
    readOnlyNote: "Plan mode: Antigravity can still run sandboxed commands, for example to list files. In testing it refused to change files or go online, but CalenDash can't switch its tools off.",
    listModels: (run) => run(["models"]).then((r) => parseModelLines(r.stdout)),
    // -p needs its prompt attached, so the prompt goes on stdin as one stream-json message instead.
    stdin: (prompt) => `${JSON.stringify({ event: "user", message: { role: "user", content: prompt } })}\n`,
    // Antigravity model ids carry their own effort (e.g. "-low"), so fast mode only applies to the default model.
    buildRun: ({ model, schemaPath, fast }) => ({
      args: ["-p=", "--input-format", "stream-json", "--output-format", "stream-json", "--mode", "plan", "--sandbox", "--json-schema", schemaPath,
        ...(fast && !model ? ["--effort", "low"] : []), ...withModel("--model", model)],
    }),
  },
  {
    id: "opencode",
    label: AGENT_LABELS.opencode,
    program: "opencode",
    readOnlyNote: true,
    listModels: (run) => run(["models"]).then((r) => parseModelLines(r.stdout)),
    buildRun: ({ model }) => ({
      args: ["run", "--agent", "plan", "--format", "json", ...withModel("-m", model)],
    }),
  },
];
