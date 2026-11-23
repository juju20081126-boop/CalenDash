/**
 * AI providers Copilot can use with an API key. Shared by the local server
 * (to route requests) and the page (to guess the provider from a pasted key).
 *
 * Order matters: the most specific key prefix comes first ("sk-ant-" before "sk-").
 * Default models were checked against each provider's docs on 2026-10-15.
 */
export const PROVIDERS = [
  { id: "claude", label: "Claude", prefixes: ["sk-ant-"], baseUrl: "https://api.anthropic.com/v1", format: "claude", defaultModel: "claude-haiku-5-5" },
  { id: "openrouter", label: "OpenRouter", prefixes: ["sk-or-"], baseUrl: "https://openrouter.ai/api/v1", format: "chat", defaultModel: "openrouter/auto" },
  { id: "openai", label: "OpenAI", prefixes: ["sk-"], baseUrl: "https://api.openai.com/v1", format: "responses", defaultModel: "gpt-6-luna" },
  { id: "gemini", label: "Gemini", prefixes: ["AIza"], baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", format: "chat", defaultModel: "gemini-3.8-flash" },
  { id: "groq", label: "Groq", prefixes: ["gsk_"], baseUrl: "https://api.groq.com/openai/v1", format: "chat", defaultModel: "llama-3.3-70b-versatile" },
  { id: "xai", label: "xAI", prefixes: ["xai-"], baseUrl: "https://api.x.ai/v1", format: "responses", defaultModel: "grok-4.7" },
  { id: "custom", label: "Custom (OpenAI-compatible)", prefixes: [], baseUrl: null, format: "chat", defaultModel: null },
];

/** GitHub retired GitHub Models on 2026-07-30, so its tokens can't be used any more. */
export const GITHUB_RETIRED = "github-retired";
export const GITHUB_RETIRED_MESSAGE = "GitHub Models was retired by GitHub on July 30, 2026. Choose another AI source in Dash's AI settings.";

/** Best guess at which provider a key belongs to; "custom" when nothing matches. */
export function guessProvider(key) {
  const k = String(key || "").trim();
  if (k.startsWith("github_pat_") || k.startsWith("ghp_")) return GITHUB_RETIRED;
  const match = PROVIDERS.find((p) => p.prefixes.some((prefix) => k.startsWith(prefix)));
  return match ? match.id : "custom";
}

export function getProvider(id) {
  return PROVIDERS.find((p) => p.id === id) || null;
}
