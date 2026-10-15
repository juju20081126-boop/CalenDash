/**
 * Local relay for Copilot's AI requests (dev + preview server, and the
 * desktop app's server).
 *
 *   GET  /api/ai/detect                                     -> { ollama: { running, models }, agents }
 *   POST /api/ai/chat   { source, system, messages, tools } -> { text, toolCalls } | { error }
 *
 * The page sends every AI request here instead of straight to a provider, so
 * every provider works (many block requests from web pages) and the same path
 * can later reach a local model or an installed agent. Keys arrive with each
 * request and are never logged or written to disk.
 */
import { isLocalHostHeader } from "./icsProxy.js";
import { getProvider, GITHUB_RETIRED, GITHUB_RETIRED_MESSAGE } from "./ai/providers.js";
import { FORMATS } from "./ai/formats.js";
import { detectOllama, OLLAMA_URL } from "./ai/ollama.js";

const MAX_BODY = 2 * 1024 * 1024;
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
        throw new HttpError(502, `The model "${model}" isn't available with this key. Change it in Copilot settings.`);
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
    if (!provider) throw new HttpError(400, "Choose an AI provider in Copilot settings.");
    const apiKey = String(source.apiKey || "").trim();
    if (!apiKey) throw new HttpError(400, "Add an API key in Copilot settings.");
    let baseUrl = baseUrls[provider.id] || provider.baseUrl;
    let label = provider.label;
    if (provider.id === "custom") {
      baseUrl = checkedBaseUrl(source.baseUrl);
      label = new URL(baseUrl).host;
    }
    const model = String(source.model || "").trim() || provider.defaultModel;
    if (!model) throw new HttpError(400, "Enter a model name for this provider in Copilot settings.");
    return callApi({ format: provider.format, baseUrl, apiKey, model, label, chat });
  }

  async function chatWithOllama(source, chat) {
    const model = String(source.model || "").trim();
    if (!model) throw new HttpError(400, "Choose an Ollama model in Copilot settings.");
    return callApi({
      format: "chat", baseUrl: `${ollamaUrl}/v1`, apiKey: "", model, label: "Ollama", chat,
      unreachable: "Ollama isn't running. Start it, then try again.",
    });
  }

  async function route(req, res) {
    if (!isLocalHostHeader(req.headers.host) || req.headers["x-calendash"] !== "1") throw new HttpError(403, "Forbidden");
    const url = new URL(req.url, "http://localhost");
    const parts = url.pathname.replace(/^\/+|\/+$/g, "").split("/"); // after /api/ai

    if (parts[0] === "detect" && req.method === "GET") {
      return send(res, 200, { ollama: await detectOllama({ baseUrl: ollamaUrl, fetchImpl }), agents: [] });
    }

    if (parts[0] === "chat" && req.method === "POST") {
      const body = await readJson(req);
      const chat = checkedChat(body);
      const source = body.source || {};
      if (source.kind === "key") return send(res, 200, await chatWithKey(source, chat));
      if (source.kind === "ollama") return send(res, 200, await chatWithOllama(source, chat));
      throw new HttpError(400, "Choose an AI source in Copilot settings.");
    }

    throw new HttpError(404, "Not found.");
  }

  return (req, res) => {
    route(req, res).catch((err) => send(res, err.status || 500, { error: err.status ? err.message : "Unexpected error in Copilot." }));
  };
}

export function aiRelay(options = {}) {
  const handler = createAiHandler(options);
  const mount = (server) => {
    server.middlewares.use("/api/ai", handler);
  };
  return { name: "calendash-ai", configureServer: mount, configurePreviewServer: mount };
}
