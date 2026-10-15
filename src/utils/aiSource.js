/**
 * Which AI Copilot uses, saved in this browser's localStorage:
 * an API key, a local Ollama model, or an agent CLI installed on this computer.
 *
 * "calendash-openai-key" and "calendash-ai-model" keep their old names, so
 * keys saved by earlier versions keep working.
 */
import { guessProvider, getProvider, GITHUB_RETIRED } from "../../server/ai/providers.js";
import { AGENT_LABELS } from "../../server/ai/agentNames.js";

const KEYS = {
  kind: "calendash-ai-source",
  apiKey: "calendash-openai-key",
  provider: "calendash-ai-provider",
  baseUrl: "calendash-ai-base-url",
  model: "calendash-ai-model",
  ollamaModel: "calendash-ai-ollama-model",
  agent: "calendash-ai-agent",
  agentModel: "calendash-ai-agent-model",
};

function read(field) {
  try {
    return localStorage.getItem(KEYS[field]) || "";
  } catch {
    return "";
  }
}

export function getSource() {
  const apiKey = read("apiKey");
  const guessed = apiKey ? guessProvider(apiKey) : "";
  return {
    kind: read("kind") || (apiKey ? "key" : ""),
    apiKey,
    // A GitHub token can't work any more, whatever provider was saved with it.
    provider: guessed === GITHUB_RETIRED ? GITHUB_RETIRED : read("provider") || guessed,
    baseUrl: read("baseUrl"),
    model: read("model"),
    ollamaModel: read("ollamaModel"),
    agent: read("agent"),
    agentModel: read("agentModel"),
  };
}

/** Saves the given fields; an empty value removes that setting. */
export function saveSource(patch) {
  for (const [field, value] of Object.entries(patch)) {
    if (!KEYS[field]) continue;
    const v = String(value ?? "").trim();
    try {
      if (v) localStorage.setItem(KEYS[field], v);
      else localStorage.removeItem(KEYS[field]);
    } catch {
      /* storage unavailable: settings last until the page closes */
    }
  }
}

export function clearSource() {
  saveSource(Object.fromEntries(Object.keys(KEYS).map((field) => [field, ""])));
}

export function isSourceReady(s) {
  if (s.kind === "key") {
    if (!s.apiKey || s.provider === GITHUB_RETIRED || !getProvider(s.provider)) return false;
    return s.provider !== "custom" || (!!s.baseUrl && !!s.model);
  }
  if (s.kind === "ollama") return !!s.ollamaModel;
  if (s.kind === "agent") return !!s.agent;
  return false;
}

function hostOf(url) {
  try {
    return new URL(url).host;
  } catch {
    return "Custom";
  }
}

/** The status line under "Copilot", e.g. "Claude · claude-haiku-5-5". */
export function sourceLabel(s) {
  if (s.kind === "key" && s.provider === GITHUB_RETIRED) return "GitHub Models was retired · choose another AI source";
  if (!isSourceReady(s)) return "AI off · choose an AI source in settings";
  if (s.kind === "ollama") return `Ollama · ${s.ollamaModel}`;
  if (s.kind === "agent") return `${AGENT_LABELS[s.agent] || s.agent} (terminal) · ${s.agentModel || "default"}`;
  const provider = getProvider(s.provider);
  const name = provider.id === "custom" ? hostOf(s.baseUrl) : provider.label;
  return `${name} · ${s.model || provider.defaultModel}`;
}

/** The part of the source the local server needs for one chat. */
export function toRequestSource(s) {
  if (s.kind === "ollama") return { kind: "ollama", model: s.ollamaModel };
  if (s.kind === "agent") return { kind: "agent", agent: s.agent, model: s.agentModel };
  return { kind: "key", provider: s.provider, apiKey: s.apiKey, baseUrl: s.baseUrl, model: s.model };
}

/** The relay answers with { id, name, arguments }; toProposals reads the OpenAI chat shape. */
export function fromRelayToolCalls(toolCalls) {
  return (toolCalls || []).map((c) => ({ id: c.id, function: { name: c.name, arguments: c.arguments } }));
}

/** How long the page waits: agents start a program per message, so they get longer. */
export function chatTimeoutMs(source) {
  return source.kind === "agent" ? 130000 : 70000;
}
