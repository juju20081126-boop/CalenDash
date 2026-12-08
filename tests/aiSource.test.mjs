import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const { getSource, saveSource, clearSource, isSourceReady, toRequestSource, fromRelayToolCalls, chatTimeoutMs, sourceName, pickerLabel, modelChoices, isModelInUse, saveModel } = await import("../src/utils/aiSource.js");

beforeEach(() => store.clear());

test("a key saved by an older version is used as an API-key source", () => {
  store.set("calendash-openai-key", "sk-proj-1");
  const s = getSource();
  assert.equal(s.kind, "key");
  assert.equal(s.provider, "openai");
  assert.equal(s.apiKey, "sk-proj-1");
  assert.equal(isSourceReady(s), true);
});

test("with nothing saved, Copilot's AI is off", () => {
  const s = getSource();
  assert.equal(s.kind, "");
  assert.equal(isSourceReady(s), false);
  assert.equal(pickerLabel(s, []), "Set up AI");
});

test("a provider picked from the menu wins over the guess from the key", () => {
  saveSource({ kind: "key", apiKey: "sk-deepseek", provider: "custom", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" });
  assert.equal(getSource().provider, "custom");
});

test("a saved GitHub token always reports as retired", () => {
  saveSource({ kind: "key", apiKey: "ghp_abc", provider: "openai" });
  const s = getSource();
  assert.equal(s.provider, "github-retired");
  assert.equal(isSourceReady(s), false);
  assert.equal(pickerLabel(s, []), "Set up AI");
});

test("saveSource trims values, and an empty value removes the setting", () => {
  saveSource({ kind: "agent", agent: "codex", agentModel: " gpt-6-luna " });
  assert.equal(getSource().agentModel, "gpt-6-luna");
  assert.equal(store.get("calendash-ai-agent-model"), "gpt-6-luna");
  saveSource({ agentModel: "" });
  assert.equal(store.has("calendash-ai-agent-model"), false);
  assert.equal(getSource().agent, "codex");
});

test("clearSource removes every Copilot AI setting", () => {
  saveSource({ kind: "key", apiKey: "sk-1", provider: "openai", baseUrl: "x", model: "m", ollamaModel: "o", agent: "claude", agentModel: "opus" });
  clearSource();
  assert.equal(store.size, 0);
});

test("isSourceReady checks what each kind of source needs", () => {
  const ready = (s) => isSourceReady({ apiKey: "", provider: "", baseUrl: "", model: "", ollamaModel: "", agent: "", agentModel: "", ...s });
  assert.equal(ready({ kind: "key", apiKey: "sk-1", provider: "openai" }), true);
  assert.equal(ready({ kind: "key", apiKey: "", provider: "openai" }), false);
  assert.equal(ready({ kind: "key", apiKey: "abc", provider: "custom", model: "m" }), false);
  assert.equal(ready({ kind: "key", apiKey: "abc", provider: "custom", baseUrl: "https://x.test/v1" }), false);
  assert.equal(ready({ kind: "key", apiKey: "abc", provider: "custom", baseUrl: "https://x.test/v1", model: "m" }), true);
  assert.equal(ready({ kind: "ollama" }), false);
  assert.equal(ready({ kind: "ollama", ollamaModel: "qwen3" }), true);
  assert.equal(ready({ kind: "agent" }), false);
  assert.equal(ready({ kind: "agent", agent: "claude" }), true);
});

test("toRequestSource sends only what the server needs, and never a key to an agent or Ollama", () => {
  const base = { apiKey: "sk-secret", provider: "openai", baseUrl: "", model: "m1", ollamaModel: "qwen3", agent: "claude", agentModel: "opus" };
  assert.deepEqual(toRequestSource({ ...base, kind: "key" }), { kind: "key", provider: "openai", apiKey: "sk-secret", baseUrl: "", model: "m1" });
  assert.deepEqual(toRequestSource({ ...base, kind: "ollama" }), { kind: "ollama", model: "qwen3" });
  assert.deepEqual(toRequestSource({ ...base, kind: "agent" }), { kind: "agent", agent: "claude", model: "opus" });
});

test("fromRelayToolCalls turns the relay's tool calls into the shape toProposals reads", () => {
  assert.deepEqual(
    fromRelayToolCalls([{ id: "c1", name: "add_task", arguments: '{"title":"Lab"}' }]),
    [{ id: "c1", function: { name: "add_task", arguments: '{"title":"Lab"}' } }],
  );
  assert.deepEqual(fromRelayToolCalls(undefined), []);
});

test("agents get longer to answer than API keys and Ollama", () => {
  assert.equal(chatTimeoutMs({ kind: "agent" }), 190000);
  assert.equal(chatTimeoutMs({ kind: "key" }), 70000);
  assert.equal(chatTimeoutMs({ kind: "ollama" }), 70000);
});

const S = (s) => ({ kind: "", apiKey: "", provider: "", baseUrl: "", model: "", ollamaModel: "", agent: "", agentModel: "", ...s });
const CLAUDE = [{ id: "fable", label: "Fable" }, { id: "opus", label: "Opus" }, { id: "sonnet", label: "Sonnet" }, { id: "haiku", label: "Haiku" }];
const OLLAMA = [{ id: "qwen3", label: "qwen3" }, { id: "llama3.2", label: "llama3.2" }];

test("the picker button shows the model's name", () => {
  assert.equal(pickerLabel(S({ kind: "agent", agent: "claude", agentModel: "haiku" }), CLAUDE), "Haiku");
  assert.equal(pickerLabel(S({ kind: "agent", agent: "claude", agentModel: "haiku" }), []), "haiku");
  assert.equal(pickerLabel(S({ kind: "agent", agent: "claude", agentModel: "claude-opus-5-5" }), CLAUDE), "claude-opus-5-5");
  assert.equal(pickerLabel(S({ kind: "agent", agent: "claude" }), CLAUDE), "Claude Code");
  assert.equal(pickerLabel(S({ kind: "ollama", ollamaModel: "qwen3" }), OLLAMA), "qwen3");
  assert.equal(pickerLabel(S({ kind: "key", apiKey: "sk-1", provider: "openai" }), []), "gpt-6-luna");
  assert.equal(pickerLabel(S({ kind: "key", apiKey: "k", provider: "custom", baseUrl: "https://api.mistral.ai/v1", model: "mistral-small" }), []), "mistral-small");
  assert.equal(pickerLabel(S({}), []), "Set up AI");
  assert.equal(pickerLabel(S({ kind: "key", apiKey: "ghp_abc", provider: "github-retired" }), []), "Set up AI");
});

test("the menu's top line names the AI in use", () => {
  assert.equal(sourceName(S({ kind: "agent", agent: "claude" })), "Claude Code");
  assert.equal(sourceName(S({ kind: "ollama", ollamaModel: "qwen3" })), "Ollama");
  assert.equal(sourceName(S({ kind: "key", apiKey: "sk-1", provider: "openai" })), "OpenAI");
  assert.equal(sourceName(S({ kind: "key", apiKey: "k", provider: "custom", baseUrl: "https://api.mistral.ai/v1", model: "m" })), "api.mistral.ai");
  assert.equal(sourceName(S({})), "");
});

test("the menu lists Default and the agent's models, plus a typed-in model that isn't listed", () => {
  const DEFAULT = { id: "", label: "Default" };
  assert.deepEqual(modelChoices(S({ kind: "agent", agent: "claude", agentModel: "haiku" }), CLAUDE), [DEFAULT, ...CLAUDE]);
  assert.deepEqual(modelChoices(S({ kind: "agent", agent: "claude", agentModel: "claude-opus-5-5" }), CLAUDE),
    [DEFAULT, ...CLAUDE, { id: "claude-opus-5-5", label: "claude-opus-5-5" }]);
  assert.deepEqual(modelChoices(S({ kind: "agent", agent: "claude" }), []), [DEFAULT]);
});

test("Ollama lists its models, and an API key lists only the model in use", () => {
  assert.deepEqual(modelChoices(S({ kind: "ollama", ollamaModel: "qwen3" }), OLLAMA), OLLAMA);
  assert.deepEqual(modelChoices(S({ kind: "ollama", ollamaModel: "gone" }), OLLAMA), [...OLLAMA, { id: "gone", label: "gone" }]);
  assert.deepEqual(modelChoices(S({ kind: "key", apiKey: "sk-1", provider: "openai" }), []), [{ id: "gpt-6-luna", label: "gpt-6-luna" }]);
  assert.deepEqual(modelChoices(S({}), []), []);
});

test("the menu ticks the model in use: Default, a listed model, or a saved one that isn't listed", () => {
  const ticked = (s, models) => modelChoices(s, models).filter((row) => isModelInUse(s, row.id)).map((row) => row.id);
  assert.deepEqual(ticked(S({ kind: "agent", agent: "claude" }), CLAUDE), [""]);
  assert.deepEqual(ticked(S({ kind: "agent", agent: "claude", agentModel: "haiku" }), CLAUDE), ["haiku"]);
  assert.deepEqual(ticked(S({ kind: "agent", agent: "claude", agentModel: "haiku" }), []), ["haiku"]); // list still loading
  assert.deepEqual(ticked(S({ kind: "agent", agent: "claude", agentModel: "claude-opus-5-5" }), CLAUDE), ["claude-opus-5-5"]);
  assert.deepEqual(ticked(S({ kind: "ollama", ollamaModel: "qwen3" }), OLLAMA), ["qwen3"]);
  assert.deepEqual(ticked(S({ kind: "ollama", ollamaModel: "gone" }), OLLAMA), ["gone"]);
  assert.deepEqual(ticked(S({ kind: "key", apiKey: "sk-1", provider: "openai" }), []), ["gpt-6-luna"]);
  assert.equal(isModelInUse(S({}), ""), false);
});

test("picking a model saves it for the AI in use", () => {
  saveSource({ kind: "agent", agent: "claude", agentModel: "haiku" });
  assert.equal(saveModel(getSource(), "opus").agentModel, "opus");
  assert.equal(store.get("calendash-ai-agent-model"), "opus");
  assert.equal(saveModel(getSource(), "").agentModel, "");
  saveSource({ kind: "ollama", ollamaModel: "qwen3" });
  assert.equal(saveModel(getSource(), "llama3.2").ollamaModel, "llama3.2");
});
