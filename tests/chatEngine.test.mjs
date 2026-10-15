import { test } from "node:test";
import assert from "node:assert/strict";

globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const { warmAgent } = await import("../src/utils/chatEngine.js");
const { TOOLS } = await import("../src/utils/assistantTools.js");

function captureFetch() {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return new Response("{}");
  };
  return calls;
}

test("warmAgent asks the local server to start the chosen agent and model ahead of time", () => {
  const calls = captureFetch();
  warmAgent({ kind: "agent", agent: "claude", agentModel: "haiku" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/api/ai/warm");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers["X-CalenDash"], "1");
  assert.deepEqual(JSON.parse(calls[0].init.body), { agent: "claude", model: "haiku", toolNames: TOOLS.map((t) => t.function.name) });
});

test("warmAgent does nothing for API keys, Ollama or an unfinished agent choice", () => {
  const calls = captureFetch();
  warmAgent({ kind: "key", apiKey: "sk-1", provider: "openai" });
  warmAgent({ kind: "ollama", ollamaModel: "qwen3" });
  warmAgent({ kind: "agent", agent: "" });
  assert.equal(calls.length, 0);
});
