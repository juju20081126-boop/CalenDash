import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createAiHandler } from "../server/ai.js";

const TOOLS = [{ type: "function", function: { name: "add_task", description: "Add a task", parameters: { type: "object", properties: {} } } }];
const CHAT = { system: "You are Copilot.", messages: [{ role: "user", content: "add Lab" }], tools: TOOLS };

function listen(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler).listen(0, "127.0.0.1", () => {
      resolve({ url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) });
    });
  });
}

/** A fake AI provider that records each request and answers with `reply(req, body)`. */
async function fakeUpstream(reply) {
  const seen = [];
  const server = await listen(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : null;
    seen.push({ path: req.url, headers: req.headers, body });
    const out = await reply(req, body);
    if (out === "hang") return;
    res.writeHead(out.status || 200, { "Content-Type": "application/json" });
    res.end(typeof out.body === "string" ? out.body : JSON.stringify(out.body));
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

function postChat(base, source, extra = {}) {
  return fetch(`${base}/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CalenDash": "1", ...extra.headers },
    body: extra.rawBody ?? JSON.stringify({ ...CHAT, source }),
  });
}

test("rejects requests without the X-CalenDash header", async () => {
  await withRelay({}, async (base) => {
    const res = await fetch(`${base}/chat`, { method: "POST", body: "{}" });
    assert.equal(res.status, 403);
  });
});

test("rejects requests addressed to another host", async () => {
  await withRelay({}, async (base) => {
    const { port } = new URL(base);
    const status = await new Promise((resolve, reject) => {
      const req = http.request({ host: "127.0.0.1", port, path: "/chat", method: "POST", headers: { Host: "evil.com", "X-CalenDash": "1" } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on("error", reject);
      req.end("{}");
    });
    assert.equal(status, 403);
  });
});

test("relays an OpenAI key through the Responses API with the default model", async () => {
  const upstream = await fakeUpstream(() => ({ body: { output: [
    { type: "message", content: [{ type: "output_text", text: "Sure." }] },
    { type: "function_call", call_id: "c1", name: "add_task", arguments: '{"title":"Lab"}' },
  ] } }));
  try {
    await withRelay({ providerBaseUrls: { openai: upstream.url } }, async (base) => {
      const res = await postChat(base, { kind: "key", provider: "openai", apiKey: "sk-test" });
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), { text: "Sure.", toolCalls: [{ id: "c1", name: "add_task", arguments: '{"title":"Lab"}' }] });
    });
    assert.equal(upstream.seen[0].path, "/responses");
    assert.equal(upstream.seen[0].headers.authorization, "Bearer sk-test");
    assert.equal(upstream.seen[0].body.model, "gpt-6-luna");
  } finally {
    await upstream.close();
  }
});

test("relays a Claude key through the Messages API with a chosen model", async () => {
  const upstream = await fakeUpstream(() => ({ body: { content: [{ type: "text", text: "Done." }] } }));
  try {
    await withRelay({ providerBaseUrls: { claude: upstream.url } }, async (base) => {
      const res = await postChat(base, { kind: "key", provider: "claude", apiKey: "sk-ant-test", model: " claude-sonnet-5-5 " });
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), { text: "Done.", toolCalls: [] });
    });
    assert.equal(upstream.seen[0].path, "/messages");
    assert.equal(upstream.seen[0].headers["x-api-key"], "sk-ant-test");
    assert.equal(upstream.seen[0].body.model, "claude-sonnet-5-5");
  } finally {
    await upstream.close();
  }
});

test("relays a custom OpenAI-compatible address with chat completions", async () => {
  const upstream = await fakeUpstream(() => ({ body: { choices: [{ message: { content: "Hi." } }] } }));
  try {
    await withRelay({}, async (base) => {
      const res = await postChat(base, { kind: "key", provider: "custom", apiKey: "abc", baseUrl: `${upstream.url}/v1/`, model: "mistral-small" });
      assert.equal(res.status, 200);
      assert.equal((await res.json()).text, "Hi.");
    });
    assert.equal(upstream.seen[0].path, "/v1/chat/completions");
  } finally {
    await upstream.close();
  }
});

test("a custom provider without a model or a valid address is refused", async () => {
  await withRelay({}, async (base) => {
    const noModel = await postChat(base, { kind: "key", provider: "custom", apiKey: "abc", baseUrl: "https://x.test/v1" });
    assert.equal(noModel.status, 400);
    assert.match((await noModel.json()).error, /model/i);
    const badUrl = await postChat(base, { kind: "key", provider: "custom", apiKey: "abc", baseUrl: "file:///etc/passwd", model: "m" });
    assert.equal(badUrl.status, 400);
  });
});

test("a GitHub token gets the retirement message", async () => {
  await withRelay({}, async (base) => {
    const res = await postChat(base, { kind: "key", provider: "github-retired", apiKey: "github_pat_x" });
    assert.equal(res.status, 410);
    assert.match((await res.json()).error, /retired by GitHub on July 30, 2026/);
  });
});

test("a rejected key and an unknown model get friendly errors", async () => {
  const upstream = await fakeUpstream((req, body) => (body.model === "nope"
    ? { status: 404, body: { error: { message: "model not found" } } }
    : { status: 401, body: { error: { message: "bad key" } } }));
  try {
    await withRelay({ providerBaseUrls: { groq: upstream.url } }, async (base) => {
      const rejected = await postChat(base, { kind: "key", provider: "groq", apiKey: "gsk_bad" });
      assert.equal((await rejected.json()).error, "That API key was rejected by Groq.");
      const missing = await postChat(base, { kind: "key", provider: "groq", apiKey: "gsk_ok", model: "nope" });
      assert.equal((await missing.json()).error, 'The model "nope" isn\'t available with this key. Change it in Dash\'s AI settings.');
    });
  } finally {
    await upstream.close();
  }
});

test("a provider that never answers times out with a clear error", async () => {
  const upstream = await fakeUpstream(() => "hang");
  try {
    await withRelay({ providerBaseUrls: { xai: upstream.url }, timeoutMs: 300 }, async (base) => {
      const res = await postChat(base, { kind: "key", provider: "xai", apiKey: "xai-x" });
      assert.equal(res.status, 504);
      assert.match((await res.json()).error, /xAI didn't answer/);
    });
  } finally {
    await upstream.close();
  }
});

test("bodies over 2 MB are refused", async () => {
  await withRelay({}, async (base) => {
    const res = await postChat(base, null, { rawBody: JSON.stringify({ pad: "x".repeat(3 * 1024 * 1024) }) });
    assert.equal(res.status, 413);
  });
});

test("an unknown provider or source kind is refused", async () => {
  await withRelay({}, async (base) => {
    assert.equal((await postChat(base, { kind: "key", provider: "nope", apiKey: "x" })).status, 400);
    assert.equal((await postChat(base, { kind: "teleport" })).status, 400);
  });
});
