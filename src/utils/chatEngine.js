import { format } from "date-fns";
import { stripMarkdown } from "./stripMarkdown.js";
import { TOOLS, checkBatch } from "./assistantTools.js";
import { buildContext } from "./aiContext.js";
import { getSource, isSourceReady, toRequestSource, fromRelayToolCalls, chatTimeoutMs } from "./aiSource.js";
import { GITHUB_RETIRED, GITHUB_RETIRED_MESSAGE } from "../../server/ai/providers.js";

/* ─── AI call with tool support ─── */

/**
 * Turns the model's tool calls into proposals the user confirms. Nothing is run
 * here. They're checked as one batch, so a task can use a class proposed above it.
 */
export function toProposals(toolCalls, store) {
  const calls = (toolCalls || []).map((call, i) => {
    let args;
    try {
      args = JSON.parse(call.function?.arguments || "{}");
    } catch {
      args = null;
    }
    return { id: call.id || String(i), name: call.function?.name || "", args };
  });
  // Unparseable arguments stay null, which checkBatch rejects as malformed.
  const checked = checkBatch(calls, store);
  return calls.map((call, i) => ({
    ...call,
    ok: checked[i].ok,
    summary: checked[i].summary,
    destructive: checked[i].destructive,
    error: checked[i].error,
  }));
}

/**
 * Asks the local server to start the chosen agent ahead of time, so its loading
 * is done before the user's next message. Fire and forget.
 */
export function warmAgent(source = getSource()) {
  if (source.kind !== "agent" || !source.agent) return;
  fetch("/api/ai/warm", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-CalenDash": "1" },
    body: JSON.stringify({ agent: source.agent, model: source.agentModel || "", toolNames: TOOLS.map((t) => t.function.name) }),
  }).catch(() => {});
}

/** Copilot's instructions plus the planner snapshot, sent with every message. */
export function buildSystemPrompt(ctx, now = new Date()) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return `You are Copilot, the assistant inside ${ctx.name ? `${ctx.name}'s` : "a"} CalenDash planner.
Right now it is ${format(now, "EEEE, yyyy-MM-dd, h:mm a")} (${zone}).

Current data: ${JSON.stringify(ctx)}

Rules:
- Be concise. No markdown, no bold, no symbols, no italics.
- For lists, use simple dashes.
- To add, change, complete or delete tasks, events, to-dos or classes, call the tools. Do not ask for confirmation in text: CalenDash shows the user a confirm card before anything changes. You can call several tools at once. When you call tools, say what you'll do once they confirm, never that it's done.
- subscribed_events come from calendars the user subscribed to (school, Google, Outlook, Apple); assignments and deadlines often appear there. Include them when answering about the schedule or what's due. They are read-only: never propose changes to them, but you can turn subscribed items into tasks with add_task when the user asks.
- When the user asks you to set up their classes, work out the classes from the titles of their tasks and subscribed_events and call add_class for each one, using clear subject names (e.g. "AP Environmental Science" for APES). Your guesses are fine: the user reviews them on the confirm card. Then mention any titles you couldn't place.
- Use ids and uids exactly as they appear in the data. Work out dates like "Friday" from today's date; "Friday" means the next one coming up.
- If a request is unclear (which task? what day?), ask a short question instead of guessing.
- Do not mention that you are an AI.`;
}

/**
 * Asks the chosen AI (through CalenDash's local server). Returns
 * { text, proposals } where proposals are changes waiting for the user's
 * confirmation, or { error }.
 */
export async function askAI(messages, store) {
  const source = getSource();
  if (!isSourceReady(source)) {
    return { error: source.provider === GITHUB_RETIRED ? GITHUB_RETIRED_MESSAGE : "Choose an AI source in Copilot settings." };
  }

  const timeoutMs = chatTimeoutMs(source);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  const data = store || {};
  const systemPrompt = buildSystemPrompt(buildContext(data));

  const history = [];
  const recent = messages.slice(-12);
  for (const m of recent) {
    history.push({ role: m.role === "assistant" ? "assistant" : "user", content: m.historyText ?? m.text });
  }

  try {
    const res = await fetch("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CalenDash": "1" },
      body: JSON.stringify({ source: toRequestSource(source), system: systemPrompt, messages: history, tools: TOOLS }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.error) return { error: body.error || `Copilot couldn't get an answer (error ${res.status}).` };
    return {
      text: stripMarkdown((body.text || "").trim()),
      proposals: toProposals(fromRelayToolCalls(body.toolCalls), data),
    };
  } catch (e) {
    clearTimeout(timer);
    if (e.name === "AbortError") {
      return { error: `No answer after ${timeoutMs / 1000} seconds. Check your internet connection, or try another AI source in Copilot settings.` };
    }
    return { error: "Couldn't reach CalenDash's local server. Is CalenDash still running?" };
  }
}
