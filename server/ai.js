/**
 * Local relay for Copilot's AI requests (dev + preview server, and the
 * desktop app's server).
 *
 *   GET  /api/ai/detect                                     -> { ollama: { running, models }, agents }
 *   GET  /api/ai/models?agent=<id>                          -> { models: [{ id, label }] }
 *   POST /api/ai/chat   { source, system, messages, tools } -> { text, toolCalls } | { error }
 *
 * The page sends every AI request here instead of straight to a provider, so
 * every provider works (many block requests from web pages), and so a local
 * Ollama or an agent CLI installed on this computer can be used too. Keys
 * arrive with each request and are never logged or written to disk.
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { isLocalHostHeader } from "./icsProxy.js";
import { getProvider, GITHUB_RETIRED, GITHUB_RETIRED_MESSAGE } from "./ai/providers.js";
import { FORMATS } from "./ai/formats.js";
import { detectOllama, OLLAMA_URL } from "./ai/ollama.js";
import { AGENTS, answerSchema, buildAgentPrompt, readAnswer, fallbackText, agentErrorMessage } from "./ai/agents.js";
import { findProgram, agentEnv } from "./ai/findProgram.js";
import { runAgent, startAgent } from "./ai/runAgent.js";

const MAX_BODY = 2 * 1024 * 1024;
/** Agents with big default models can think for over a minute before answering. */
export const AGENT_TIMEOUT_MS = 180000;
const AGENT_DIR_PREFIX = "calendash-agent-";

/** Removes agent folders an earlier run couldn't delete (e.g. a hook in the agent's setup still held them). */
/** Every handler's dispose(), so warm agents are stopped when the app's process exits. */
const liveHandlers = new Set();
process.on("exit", () => {
  for (const dispose of [...liveHandlers]) dispose();
});

export async function sweepStaleAgentDirs({ dir = os.tmpdir(), olderThanMs = 3600 * 1000 } = {}) {
  let names;
  try {
    names = await fs.readdir(dir);
  } catch {
    return;
  }
  await Promise.all(names.filter((n) => n.startsWith(AGENT_DIR_PREFIX)).map(async (n) => {
    const p = path.join(dir, n);
    try {
      const st = await fs.stat(p);
      if (st.isDirectory() && Date.now() - st.mtimeMs > olderThanMs) await fs.rm(p, { recursive: true, force: true });
    } catch {
      /* still in use: try again next start */
    }
  }));
}
const DETECT_CACHE_MS = 60 * 1000;
const MODELS_CACHE_MS = 5 * 60 * 1000;
const ROLES = new Set(["user", "assistant"]);

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

/** Reads the whole body even when it's too large, so the 413 reaches the page cleanly. */
async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= MAX_BODY) chunks.push(chunk);
  }
  if (size > MAX_BODY) throw new HttpError(413, "That conversation is too large to send.");
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    throw new HttpError(400, "Bad request.");
  }
}

function checkedChat(body) {
  if (!Array.isArray(body.messages) || !Array.isArray(body.tools)) throw new HttpError(400, "Bad request.");
  return {
    system: String(body.system || ""),
    messages: body.messages
      .filter((m) => m && ROLES.has(m.role))
      .map((m) => ({ role: m.role, content: String(m.content ?? "") })),
    tools: body.tools,
  };
}

function checkedBaseUrl(value) {
  let url;
  try {
    url = new URL(String(value || "").trim());
  } catch {
    throw new HttpError(400, "Enter the provider's address, like https://api.example.com/v1.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new HttpError(400, "The address must start with https:// or http://.");
  return url.href;
}

export function createAiHandler(options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const timeoutMs = options.timeoutMs ?? 60000;
  const ollamaUrl = (options.ollamaUrl || OLLAMA_URL).replace(/\/+$/, "");
  // Test-only: point a provider at a fake server.
  const baseUrls = options.providerBaseUrls || {};
  const agents = options.agents || AGENTS;
  const find = options.find || ((name) => findProgram(name));
  const agentTimeoutMs = options.agentTimeoutMs ?? AGENT_TIMEOUT_MS;
  const warmIdleMs = options.warmIdleMs ?? 5 * 60 * 1000;
  let detectCache = null;
  if (options.sweep !== false) sweepStaleAgentDirs().catch(() => {});
  const modelsCache = new Map();

  /** Sends one chat to an HTTP API and turns the answer into { text, toolCalls }. */
  async function callApi({ format, baseUrl, apiKey, model, label, chat, unreachable }) {
    const { build, parse } = FORMATS[format];
    const { url, headers, body } = build({ baseUrl, apiKey, model, ...chat });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res;
    let text;
    try {
      res = await fetchImpl(url, { method: "POST", headers, body: JSON.stringify(body), signal: ctrl.signal });
      text = await res.text();
    } catch {
      if (ctrl.signal.aborted) {
        throw new HttpError(504, `${label} didn't answer within ${Math.max(1, Math.round(timeoutMs / 1000))} seconds.`);
      }
      throw new HttpError(502, unreachable || `Couldn't reach ${label}. Check your internet connection.`);
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      if (res.status === 401 || res.status === 403) throw new HttpError(502, `That API key was rejected by ${label}.`);
      if (res.status === 404 || /model/i.test(text)) {
        throw new HttpError(502, `The model "${model}" isn't available with this key. Change it in Dash's AI settings.`);
      }
      throw new HttpError(502, `${label} error ${res.status}: ${text.slice(0, 120)}`);
    }
    try {
      return parse(JSON.parse(text));
    } catch {
      throw new HttpError(502, `${label} sent an answer CalenDash couldn't read.`);
    }
  }

  async function chatWithKey(source, chat) {
    if (source.provider === GITHUB_RETIRED) throw new HttpError(410, GITHUB_RETIRED_MESSAGE);
    const provider = getProvider(source.provider);
    if (!provider) throw new HttpError(400, "Choose an AI provider in Dash's AI settings.");
    const apiKey = String(source.apiKey || "").trim();
    if (!apiKey) throw new HttpError(400, "Add an API key in Dash's AI settings.");
    let baseUrl = baseUrls[provider.id] || provider.baseUrl;
    let label = provider.label;
    if (provider.id === "custom") {
      baseUrl = checkedBaseUrl(source.baseUrl);
      label = new URL(baseUrl).host;
    }
    const model = String(source.model || "").trim() || provider.defaultModel;
    if (!model) throw new HttpError(400, "Enter a model name for this provider in Dash's AI settings.");
    return callApi({ format: provider.format, baseUrl, apiKey, model, label, chat });
  }

  async function chatWithOllama(source, chat) {
    const model = String(source.model || "").trim();
    if (!model) throw new HttpError(400, "Choose an Ollama model in Dash's AI settings.");
    return callApi({
      format: "chat", baseUrl: `${ollamaUrl}/v1`, apiKey: "", model, label: "Ollama", chat,
      unreachable: "Ollama isn't running. Start it, then try again.",
    });
  }

  /* ── Agent CLIs ── */

  function installedAgent(id) {
    const agent = agents.find((a) => a.id === id);
    if (!agent) throw new HttpError(400, "Choose an agent in Dash's AI settings.");
    const program = find(agent.program);
    if (!program) throw new HttpError(400, `${agent.label} isn't installed on this computer.`);
    return { agent, program };
  }

  /** Runs a quick, prompt-free command such as "--version" or "models". */
  const quickRun = (program, args, timeout) =>
    runAgent({ command: program.command, args: [...program.prefixArgs, ...args], cwd: os.tmpdir(), timeoutMs: timeout, env: agentEnv({ command: program.command }) });

  async function detectAgents() {
    if (detectCache && Date.now() - detectCache.at < DETECT_CACHE_MS) return detectCache.value;
    const value = await Promise.all(agents.map(async (agent) => {
      const program = find(agent.program);
      let version = null;
      if (program) {
        const run = await quickRun(program, ["--version"], 8000);
        version = run.stdout.trim().split(/\r?\n/)[0] || null;
      }
      return { id: agent.id, label: agent.label, found: !!program, version, readOnlyNote: agent.readOnlyNote };
    }));
    detectCache = { at: Date.now(), value };
    return value;
  }

  async function listAgentModels(id) {
    const { agent, program } = installedAgent(id);
    const cached = modelsCache.get(id);
    if (cached && Date.now() - cached.at < MODELS_CACHE_MS) return cached.models;
    let models;
    try {
      models = await agent.listModels((args) => quickRun(program, args, 20000));
    } catch {
      models = [];
    }
    modelsCache.set(id, { at: Date.now(), models });
    return models;
  }

  /** Deletes an agent's folder; on Windows an agent that just exited can hold it for a moment. */
  async function removeFolder(cwd) {
    await fs.rm(cwd, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {
      // Still held (often by a hook in the agent's own setup): try once more shortly; the start-up sweep is the backstop.
      setTimeout(() => fs.rm(cwd, { recursive: true, force: true }).catch(() => {}), 15000).unref();
    });
  }

  /** Creates the agent's folder and answer schema, and launches it; it then waits for the prompt on stdin. */
  async function launch(agent, program, model, toolNames) {
    const cwd = await fs.mkdtemp(path.join(os.tmpdir(), AGENT_DIR_PREFIX));
    const schema = answerSchema(toolNames);
    const schemaPath = path.join(cwd, "answer-schema.json");
    await fs.writeFile(schemaPath, JSON.stringify(schema));
    // Fast mode (low thinking effort, Claude Code without the user's plugins/hooks): on the same 5-question
    // test it kept 5/5 accuracy for Claude Code, Codex and Antigravity and was 1-6.5x faster (2026-10-15).
    const { args, outputFile } = agent.buildRun({ model, schemaPath, schemaJson: JSON.stringify(schema), cwd, fast: true });
    const proc = startAgent({
      command: program.command, args: [...program.prefixArgs, ...args], cwd, env: agentEnv({ command: program.command }), stdinAtStart: agent.stdinAtStart,
    });
    return { cwd, outputFile, proc };
  }

  /* ── Warm agents: the next agent process is started ahead of time, so its loading
     (sign-in, setup) happens while the user reads or types. One at a time, stopped when idle. ── */

  const warm = new Map(); // key -> { run, timer }
  const pending = new Map(); // key -> promise of a launch in progress
  let disposed = false;
  const warmKey = (agentId, model, toolNames) => `${agentId}|${model}|${toolNames.join(",")}`;

  function discard(run) {
    run.proc.kill();
    removeFolder(run.cwd);
  }

  function idleTimer(key) {
    const timer = setTimeout(() => {
      const entry = warm.get(key);
      if (entry) {
        warm.delete(key);
        discard(entry.run);
      }
    }, warmIdleMs);
    timer.unref?.();
    return timer;
  }

  /** A warm process for exactly this agent, model and tool list, if one is still running. */
  function takeWarm(key) {
    const entry = warm.get(key);
    if (!entry) return null;
    warm.delete(key);
    clearTimeout(entry.timer);
    if (entry.run.proc.alive) return entry.run;
    discard(entry.run);
    return null;
  }

  async function warmUp(agentId, model, toolNames) {
    const agent = agents.find((a) => a.id === agentId);
    if (!agent || agent.prewarm === false || disposed) return false;
    const program = find(agent.program);
    if (!program) return false;
    const key = warmKey(agentId, model, toolNames);
    const existing = warm.get(key);
    if (existing && existing.run.proc.alive) {
      clearTimeout(existing.timer);
      existing.timer = idleTimer(key);
      return true;
    }
    if (pending.has(key)) return pending.get(key);
    for (const [k, entry] of warm) {
      warm.delete(k);
      clearTimeout(entry.timer);
      discard(entry.run);
    }
    const started = launch(agent, program, model, toolNames).then((run) => {
      pending.delete(key);
      if (disposed) {
        discard(run);
        return false;
      }
      warm.set(key, { run, timer: idleTimer(key) });
      return true;
    }, () => {
      pending.delete(key);
      return false;
    });
    pending.set(key, started);
    return started;
  }

  function dispose() {
    disposed = true;
    liveHandlers.delete(dispose);
    for (const [k, entry] of warm) {
      warm.delete(k);
      clearTimeout(entry.timer);
      discard(entry.run);
    }
  }
  liveHandlers.add(dispose);

  async function chatWithAgent(source, chat, res) {
    const { agent, program } = installedAgent(source.agent);
    const toolNames = chat.tools.map((t) => t.function?.name).filter(Boolean);
    const model = String(source.model || "").trim();
    const run = takeWarm(warmKey(agent.id, model, toolNames)) || await launch(agent, program, model, toolNames);
    const ctrl = new AbortController();
    const onClose = () => { if (!res.writableEnded) ctrl.abort(); };
    res.on("close", onClose);
    try {
      const prompt = buildAgentPrompt(chat);
      const result = await run.proc.send(agent.stdin ? agent.stdin(prompt) : prompt, { timeoutMs: agentTimeoutMs, signal: ctrl.signal });
      if (result.timedOut) throw new HttpError(504, `${agent.label} didn't answer within ${Math.round(agentTimeoutMs / 1000)} seconds.`);
      if (result.spawnError) throw new HttpError(502, `${agent.label} couldn't be started: ${result.spawnError}`);
      const fileOutput = run.outputFile ? await fs.readFile(run.outputFile, "utf8").catch(() => "") : "";
      const answer = readAnswer([fileOutput, result.stdout], toolNames);
      if (answer) {
        return { text: answer.reply, toolCalls: answer.actions.map((a, i) => ({ id: `agent-${i}`, name: a.tool, arguments: a.args_json })) };
      }
      if (result.code !== 0) {
        const detail = agentErrorMessage(result.stderr, result.stdout) || `exit code ${result.code}`;
        throw new HttpError(502, `${agent.label} stopped with an error: ${detail}`);
      }
      return { text: fallbackText(fileOutput || result.stdout) || `${agent.label} didn't answer.`, toolCalls: [] };
    } finally {
      res.off("close", onClose);
      await removeFolder(run.cwd);
      // Get the next one ready while the user reads this answer.
      warmUp(agent.id, model, toolNames).catch(() => {});
    }
  }

  async function route(req, res) {
    if (!isLocalHostHeader(req.headers.host) || req.headers["x-calendash"] !== "1") throw new HttpError(403, "Forbidden");
    const url = new URL(req.url, "http://localhost");
    const parts = url.pathname.replace(/^\/+|\/+$/g, "").split("/"); // after /api/ai

    if (parts[0] === "detect" && req.method === "GET") {
      const [ollama, agentList] = await Promise.all([detectOllama({ baseUrl: ollamaUrl, fetchImpl }), detectAgents()]);
      return send(res, 200, { ollama, agents: agentList });
    }

    if (parts[0] === "models" && req.method === "GET") {
      return send(res, 200, { models: await listAgentModels(url.searchParams.get("agent")) });
    }

    if (parts[0] === "warm" && req.method === "POST") {
      const body = await readJson(req);
      const toolNames = Array.isArray(body.toolNames) ? body.toolNames.filter((n) => typeof n === "string" && n.length <= 64).slice(0, 50) : [];
      return send(res, 200, { warmed: await warmUp(String(body.agent || ""), String(body.model || "").trim(), toolNames) });
    }

    if (parts[0] === "chat" && req.method === "POST") {
      const body = await readJson(req);
      const chat = checkedChat(body);
      const source = body.source || {};
      if (source.kind === "key") return send(res, 200, await chatWithKey(source, chat));
      if (source.kind === "ollama") return send(res, 200, await chatWithOllama(source, chat));
      if (source.kind === "agent") return send(res, 200, await chatWithAgent(source, chat, res));
      throw new HttpError(400, "Choose an AI source in Dash's AI settings.");
    }

    throw new HttpError(404, "Not found.");
  }

  const handler = (req, res) => {
    route(req, res).catch((err) => send(res, err.status || 500, { error: err.status ? err.message : "Unexpected error in Dash." }));
  };
  /** Stops any warm agent; call when the server closes. */
  handler.dispose = dispose;
  return handler;
}

export function aiRelay(options = {}) {
  const handler = createAiHandler(options);
  const mount = (server) => {
    server.middlewares.use("/api/ai", handler);
    server.httpServer?.once("close", handler.dispose);
  };
  return { name: "calendash-ai", configureServer: mount, configurePreviewServer: mount };
}
