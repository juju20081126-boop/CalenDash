import test from "node:test";
import assert from "node:assert/strict";
import { guessProvider, getProvider, PROVIDERS } from "../server/ai/providers.js";
import { buildChat, buildResponses, buildClaude, parseChat, parseResponses, parseClaude } from "../server/ai/formats.js";

const TOOLS = [{
  type: "function",
  function: {
    name: "add_task",
    description: "Add a task",
    parameters: { type: "object", properties: { title: { type: "string" } }, required: ["title"] },
  },
}];
const MESSAGES = [{ role: "user", content: "add a task: Lab" }];
const ARGS = { baseUrl: "https://x.test/v1", apiKey: "k-123", model: "m-1", system: "You are Copilot.", messages: MESSAGES, tools: TOOLS };
const EXPECTED_CALLS = [{ id: "call_1", name: "add_task", arguments: '{"title":"Lab"}' }];

test("guessProvider recognizes each key prefix", () => {
  const cases = {
    " sk-ant-abc\n": "claude",
    "sk-or-v1-abc": "openrouter",
    "sk-proj-abc": "openai",
    "sk-abc": "openai",
    "AIzaSyAbc": "gemini",
    "gsk_abc": "groq",
    "xai-abc": "xai",
    "github_pat_abc": "github-retired",
    "ghp_abc": "github-retired",
    "abc123": "custom",
    "": "custom",
  };
  for (const [key, id] of Object.entries(cases)) assert.equal(guessProvider(key), id, JSON.stringify(key));
});

test("every provider except custom has an address, a format and a default model", () => {
  for (const p of PROVIDERS) {
    assert.ok(["chat", "responses", "claude"].includes(p.format), p.id);
    if (p.id === "custom") {
      assert.equal(p.baseUrl, null);
      assert.equal(p.defaultModel, null);
    } else {
      assert.match(p.baseUrl, /^https:\/\//, p.id);
      assert.ok(p.defaultModel, p.id);
    }
  }
  assert.equal(getProvider("openai").defaultModel, "gpt-6-luna");
  assert.equal(getProvider("claude").defaultModel, "claude-haiku-5-5");
  assert.equal(getProvider("nope"), null);
});

test("buildChat sends an OpenAI chat completions request", () => {
  const { url, headers, body } = buildChat(ARGS);
  assert.equal(url, "https://x.test/v1/chat/completions");
  assert.equal(headers.Authorization, "Bearer k-123");
  assert.equal(body.model, "m-1");
  assert.deepEqual(body.messages, [{ role: "system", content: "You are Copilot." }, ...MESSAGES]);
  assert.deepEqual(body.tools, TOOLS);
});

test("buildChat leaves out the Authorization header when there is no key (Ollama)", () => {
  const { headers } = buildChat({ ...ARGS, apiKey: "" });
  assert.equal(headers.Authorization, undefined);
});

test("buildResponses sends an OpenAI Responses request with flat tools", () => {
  const { url, headers, body } = buildResponses(ARGS);
  assert.equal(url, "https://x.test/v1/responses");
  assert.equal(headers.Authorization, "Bearer k-123");
  assert.equal(body.instructions, "You are Copilot.");
  assert.deepEqual(body.input, MESSAGES);
  assert.equal(body.store, false);
  assert.deepEqual(body.tools, [{
    type: "function", name: "add_task", description: "Add a task",
    parameters: TOOLS[0].function.parameters,
  }]);
});

test("buildClaude sends an Anthropic Messages request", () => {
  const { url, headers, body } = buildClaude({ ...ARGS, baseUrl: "https://api.anthropic.com/v1" });
  assert.equal(url, "https://api.anthropic.com/v1/messages");
  assert.equal(headers["x-api-key"], "k-123");
  assert.equal(headers["anthropic-version"], "2023-06-01");
  assert.equal(headers.Authorization, undefined);
  assert.equal(body.system, "You are Copilot.");
  assert.ok(body.max_tokens > 0);
  assert.deepEqual(body.tools, [{ name: "add_task", description: "Add a task", input_schema: TOOLS[0].function.parameters }]);
});

test("buildClaude drops leading assistant turns and merges same-role turns", () => {
  const messages = [
    { role: "assistant", content: "Hi, I'm Copilot." },
    { role: "user", content: "one" },
    { role: "user", content: "two" },
    { role: "assistant", content: "ok" },
    { role: "assistant", content: "done" },
    { role: "user", content: "three" },
  ];
  const { body } = buildClaude({ ...ARGS, messages });
  assert.deepEqual(body.messages, [
    { role: "user", content: "one\n\ntwo" },
    { role: "assistant", content: "ok\n\ndone" },
    { role: "user", content: "three" },
  ]);
});

test("all three parsers turn the same tool call into identical toolCalls", () => {
  const chat = parseChat({ choices: [{ message: { content: "Sure.", tool_calls: [
    { id: "call_1", type: "function", function: { name: "add_task", arguments: '{"title":"Lab"}' } },
  ] } }] });
  const responses = parseResponses({ output: [
    { type: "reasoning", summary: [] },
    { type: "message", role: "assistant", content: [{ type: "output_text", text: "Sure." }] },
    { type: "function_call", call_id: "call_1", name: "add_task", arguments: '{"title":"Lab"}' },
  ] });
  const claude = parseClaude({ content: [
    { type: "text", text: "Sure." },
    { type: "tool_use", id: "call_1", name: "add_task", input: { title: "Lab" } },
  ] });
  for (const result of [chat, responses, claude]) {
    assert.equal(result.text, "Sure.");
    assert.deepEqual(result.toolCalls, EXPECTED_CALLS);
  }
});

test("parseChat stringifies arguments sent as an object and handles empty content", () => {
  const result = parseChat({ choices: [{ message: { content: null, tool_calls: [
    { id: "call_1", function: { name: "add_task", arguments: { title: "Lab" } } },
  ] } }] });
  assert.equal(result.text, "");
  assert.deepEqual(result.toolCalls, EXPECTED_CALLS);
});

test("parsers return empty results for unexpected shapes", () => {
  for (const parse of [parseChat, parseResponses, parseClaude]) {
    assert.deepEqual(parse({}), { text: "", toolCalls: [] });
    assert.deepEqual(parse(null), { text: "", toolCalls: [] });
  }
});

test("every format leaves room for models that think before answering", () => {
  assert.ok(buildChat(ARGS).body.max_tokens >= 4096);
  assert.ok(buildResponses(ARGS).body.max_output_tokens >= 4096);
  assert.ok(buildClaude(ARGS).body.max_tokens >= 4096);
});
