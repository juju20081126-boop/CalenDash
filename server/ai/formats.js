/**
 * Request builders and response parsers for the three API formats Copilot
 * speaks. Every builder returns { url, headers, body }; every parser returns
 * { text, toolCalls: [{ id, name, arguments }] } with arguments as a JSON string.
 *
 * Inputs: messages are [{ role: "user" | "assistant", content }] and tools use
 * the OpenAI chat shape from src/utils/assistantTools.js.
 */
// Generous, because thinking models count their reasoning against this limit.
const MAX_TOKENS = 4096;

const trimSlash = (url) => String(url || "").replace(/\/+$/, "");
const asJsonString = (value) => (typeof value === "string" ? value : JSON.stringify(value ?? {}));
const EMPTY = () => ({ text: "", toolCalls: [] });

function bearer(apiKey) {
  return apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
}

/* ── OpenAI Chat Completions (OpenRouter, Gemini, Groq, Ollama, custom) ── */

export function buildChat({ baseUrl, apiKey, model, system, messages, tools }) {
  return {
    url: `${trimSlash(baseUrl)}/chat/completions`,
    headers: { "Content-Type": "application/json", ...bearer(apiKey) },
    body: {
      model,
      messages: [{ role: "system", content: system }, ...messages],
      tools,
      tool_choice: "auto",
      max_tokens: MAX_TOKENS,
      temperature: 0.3,
    },
  };
}

export function parseChat(json) {
  const msg = json?.choices?.[0]?.message;
  if (!msg) return EMPTY();
  return {
    text: (msg.content || "").trim(),
    toolCalls: (msg.tool_calls || []).map((call, i) => ({
      id: call.id || String(i),
      name: call.function?.name || "",
      arguments: asJsonString(call.function?.arguments),
    })),
  };
}

/* ── OpenAI Responses API (OpenAI, xAI) ── */

export function buildResponses({ baseUrl, apiKey, model, system, messages, tools }) {
  return {
    url: `${trimSlash(baseUrl)}/responses`,
    headers: { "Content-Type": "application/json", ...bearer(apiKey) },
    body: {
      model,
      instructions: system,
      input: messages,
      tools: tools.map((t) => ({
        type: "function",
        name: t.function.name,
        description: t.function.description,
        parameters: t.function.parameters,
      })),
      max_output_tokens: MAX_TOKENS,
      store: false,
    },
  };
}

export function parseResponses(json) {
  if (!Array.isArray(json?.output)) return EMPTY();
  const texts = [];
  const toolCalls = [];
  json.output.forEach((item, i) => {
    if (item.type === "message") {
      for (const part of item.content || []) if (part.type === "output_text" && part.text) texts.push(part.text);
    } else if (item.type === "function_call") {
      toolCalls.push({ id: item.call_id || item.id || String(i), name: item.name || "", arguments: asJsonString(item.arguments) });
    }
  });
  return { text: texts.join("\n").trim(), toolCalls };
}

/* ── Anthropic Messages API (Claude) ── */

/** Claude wants turns that start with the user and alternate, so tidy the history. */
function claudeMessages(messages) {
  const out = [];
  for (const m of messages) {
    if (!out.length && m.role !== "user") continue;
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content = `${last.content}\n\n${m.content}`;
    else out.push({ role: m.role, content: m.content });
  }
  return out;
}

export function buildClaude({ baseUrl, apiKey, model, system, messages, tools }) {
  return {
    url: `${trimSlash(baseUrl)}/messages`,
    headers: { "Content-Type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    body: {
      model,
      max_tokens: MAX_TOKENS,
      system,
      messages: claudeMessages(messages),
      tools: tools.map((t) => ({ name: t.function.name, description: t.function.description, input_schema: t.function.parameters })),
    },
  };
}

export function parseClaude(json) {
  if (!Array.isArray(json?.content)) return EMPTY();
  const texts = [];
  const toolCalls = [];
  json.content.forEach((block, i) => {
    if (block.type === "text" && block.text) texts.push(block.text);
    else if (block.type === "tool_use") toolCalls.push({ id: block.id || String(i), name: block.name || "", arguments: asJsonString(block.input) });
  });
  return { text: texts.join("\n").trim(), toolCalls };
}

export const FORMATS = {
  chat: { build: buildChat, parse: parseChat },
  responses: { build: buildResponses, parse: parseResponses },
  claude: { build: buildClaude, parse: parseClaude },
};
