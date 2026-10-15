import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { detectOllama } from "../server/ai/ollama.js";
import { createAiHandler } from "../server/ai.js";

const TOOLS = [{ type: "function", function: { name: "add_task", description: "Add a task", parameters: { type: "object", properties: {} } } }];

function listen(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler).listen(0, "127.0.0.1", () => {
      resolve({ url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) });
    });
  });
}

/** A port nothing is listening on. */
async function closedPortUrl() {
  const s = await listen(() => {});
  await s.close();
  return s.url;
}

/** A stand-in for Ollama with one tool-capable model and one that can't use tools. */
async function fakeOllama() {
  const seen = [];
  const server = await listen(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : null;
    seen.push({ path: req.url, headers: req.headers, body });
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/api/tags") return res.end(JSON.stringify({ models: [{ name: "qwen3:latest" }, { name: "llava:7b" }] }));
    if (req.url === "/api/show") {
      return res.end(JSON.stringify({ capabilities: body.model === "qwen3:latest" ? ["completion", "tools"] : ["completion", "vision"] }));
    }
    if (req.url === "/v1/chat/completions") {
      return res.end(JSON.stringify({ choices: [{ message: { content: "Okay.", tool_calls: [
        { id: "t1", function: { name: "add_task", arguments: '{"title":"Lab"}' } },
      ] } }] }));
    }
    res.statusCode = 404;
    res.end("{}");
  });
  return { ...server, seen };
}

async function withRelay(options, fn) {
  const relay = await listen(createAiHandler(options));
  try {
    return await fn(relay.url);
  } finally {
    await relay.close();
  }
}

const call = (base, path, body) => fetch(`${base}${path}`, {
  method: body ? "POST" : "GET",
  headers: { "Content-Type": "application/json", "X-CalenDash": "1" },
  body: body ? JSON.stringify(body) : undefined,
});

test("detectOllama lists installed models and which ones can use tools", async () => {
  const ollama = await fakeOllama();
  try {
    const found = await detectOllama({ baseUrl: ollama.url });
    assert.deepEqual(found, { running: true, models: [{ name: "qwen3:latest", tools: true }, { name: "llava:7b", tools: false }] });
  } finally {
    await ollama.close();
  }
});

test("detectOllama reports not running, quickly, when nothing answers", async () => {
  const started = Date.now();
  const found = await detectOllama({ baseUrl: await closedPortUrl() });
  assert.deepEqual(found, { running: false, models: [] });
  assert.ok(Date.now() - started < 2000);
});

test("GET /detect includes Ollama", async () => {
  const ollama = await fakeOllama();
  try {
    await withRelay({ ollamaUrl: ollama.url, agents: [] }, async (base) => {
      const res = await call(base, "/detect");
      assert.equal(res.status, 200);
      assert.deepEqual((await res.json()).ollama, { running: true, models: [{ name: "qwen3:latest", tools: true }, { name: "llava:7b", tools: false }] });
    });
  } finally {
    await ollama.close();
  }
});

test("an Ollama chat goes to its OpenAI-compatible endpoint without a key", async () => {
  const ollama = await fakeOllama();
  try {
    await withRelay({ ollamaUrl: ollama.url, agents: [] }, async (base) => {
      const res = await call(base, "/chat", { source: { kind: "ollama", model: "qwen3:latest" }, system: "s", messages: [{ role: "user", content: "hi" }], tools: TOOLS });
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), { text: "Okay.", toolCalls: [{ id: "t1", name: "add_task", arguments: '{"title":"Lab"}' }] });
    });
    const chat = ollama.seen.find((r) => r.path === "/v1/chat/completions");
    assert.equal(chat.body.model, "qwen3:latest");
    assert.equal(chat.headers.authorization, undefined);
  } finally {
    await ollama.close();
  }
});

test("an Ollama chat needs a model, and says so when Ollama isn't running", async () => {
  await withRelay({ ollamaUrl: await closedPortUrl() }, async (base) => {
    const chat = { system: "s", messages: [{ role: "user", content: "hi" }], tools: TOOLS };
    const noModel = await call(base, "/chat", { ...chat, source: { kind: "ollama" } });
    assert.equal(noModel.status, 400);
    const down = await call(base, "/chat", { ...chat, source: { kind: "ollama", model: "qwen3" } });
    assert.match((await down.json()).error, /Ollama isn't running/);
  });
});

test("a slow but running Ollama is still detected", async () => {
  const slow = await listen(async (req, res) => {
    for await (const chunk of req) void chunk;
    await new Promise((r) => setTimeout(r, 2000));
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/api/tags") return res.end(JSON.stringify({ models: [{ name: "qwen3:latest" }] }));
    return res.end(JSON.stringify({ capabilities: ["completion", "tools"] }));
  });
  try {
    assert.deepEqual(await detectOllama({ baseUrl: slow.url }), { running: true, models: [{ name: "qwen3:latest", tools: true }] });
  } finally {
    await slow.close();
  }
});
