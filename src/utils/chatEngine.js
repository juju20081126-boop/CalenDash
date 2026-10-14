import { format, addDays, startOfDay, parseISO } from "date-fns";
import { stripMarkdown } from "./stripMarkdown.js";
import { TOOLS, checkTool } from "./assistantTools.js";
import { isTaskDone } from "./events.js";

const API_KEY_STORAGE = "calendash-openai-key";
const MODEL_STORAGE = "calendash-ai-model";

/** Used until a model is chosen in the chat settings. */
export const DEFAULT_MODELS = { openai: "gpt-4o-mini", github: "gpt-4o" };

export function getApiKey() {
  return localStorage.getItem(API_KEY_STORAGE) || "";
}

export function setApiKey(key) {
  localStorage.setItem(API_KEY_STORAGE, key);
}

export function clearApiKey() {
  localStorage.removeItem(API_KEY_STORAGE);
}

function isGitHubPAT(key) {
  return key.startsWith("github_pat_") || key.startsWith("ghp_");
}

export function getProvider() {
  const key = getApiKey();
  if (!key) return null;
  return isGitHubPAT(key) ? "github" : "openai";
}

/** The model chosen in settings, or the provider's default. */
export function getModel(provider = getProvider()) {
  return localStorage.getItem(MODEL_STORAGE) || DEFAULT_MODELS[provider] || DEFAULT_MODELS.openai;
}

/** Saves the model name; an empty value goes back to the default. */
export function setModel(name) {
  const v = (name || "").trim();
  if (v) localStorage.setItem(MODEL_STORAGE, v);
  else localStorage.removeItem(MODEL_STORAGE);
}

export function getSavedModel() {
  return localStorage.getItem(MODEL_STORAGE) || "";
}

/* ── Context snapshot for the AI ── */

const CONTEXT_PAST_DAYS = 7;
const CONTEXT_FUTURE_DAYS = 60;
const CONTEXT_MAX_EVENTS = 200;

function buildContext(data) {
  const today = startOfDay(new Date());
  const fromKey = format(addDays(today, -CONTEXT_PAST_DAYS), "yyyy-MM-dd");
  const toKey = format(addDays(today, CONTEXT_FUTURE_DAYS), "yyyy-MM-dd");
  const tasks = (data.tasks || []).map((t) => ({
    id: String(t.id),
    title: t.title,
    due: t.due,
    class: t.class || undefined,
    done: isTaskDone(t),
    overdue: !!t.overdue,
  }));
  // Only events stored in CalenDash (local and Google) can be changed; a window keeps the prompt small.
  const events = Object.entries(data.events || {})
    .filter(([date]) => date >= fromKey && date <= toKey)
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([date, items]) => items.map((e) => ({
      uid: e.uid, date, title: e.title, time: e.time, duration_minutes: e.duration, location: e.location || undefined,
    })))
    .slice(0, CONTEXT_MAX_EVENTS);
  return {
    name: data.profile?.name || undefined,
    school: data.profile?.school || undefined,
    classes: (data.classes || []).map((c) => c.name),
    tasks,
    events,
    todos: (data.todos || []).map((t) => ({ id: String(t.id), date: t.date, text: t.text, done: !!t.done })),
    emails: (data.gmail || []).map((m) => ({ from: m.from, subject: m.subject })),
  };
}

/* ─── AI call with tool support ─── */

const AI_TIMEOUT = 60000;

async function apiFetch(url, body, signal) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${getApiKey()}` },
    body: JSON.stringify(body),
    signal,
  });
  return res;
}

/** Turns the model's tool calls into proposals the user confirms. Nothing is run here. */
export function toProposals(toolCalls, store) {
  return (toolCalls || []).map((call, i) => {
    const name = call.function?.name || "";
    let args;
    try {
      args = JSON.parse(call.function?.arguments || "{}");
    } catch {
      return { id: call.id || String(i), name, args: null, ok: false, error: "The request was malformed." };
    }
    const checked = checkTool(name, args, store);
    return {
      id: call.id || String(i),
      name,
      args,
      ok: checked.ok,
      summary: checked.summary,
      destructive: checked.destructive,
      error: checked.error,
    };
  });
}

/**
 * Asks the model. Returns { text, proposals } where proposals are changes
 * waiting for the user's confirmation, or { error }.
 */
export async function askAI(messages, store) {
  const apiKey = getApiKey();
  if (!apiKey) return { error: "No API key found. Add one in settings." };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), AI_TIMEOUT);

  const data = store || {};
  const ctx = buildContext(data);
  const now = new Date();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const systemPrompt = `You are Copilot, the assistant inside ${ctx.name ? `${ctx.name}'s` : "a"} CalenDash planner.
Right now it is ${format(now, "EEEE, yyyy-MM-dd, h:mm a")} (${zone}).

Current data: ${JSON.stringify(ctx)}

Rules:
- Be concise. No markdown, no bold, no symbols, no italics.
- For lists, use simple dashes.
- To add, change, complete or delete tasks, events or to-dos, call the tools. Do not ask for confirmation in text: CalenDash shows the user a confirm card before anything changes.
- Use ids and uids exactly as they appear in the data. Work out dates like "Friday" from today's date; "Friday" means the next one coming up.
- If a request is unclear (which task? what day?), ask a short question instead of guessing.
- Do not mention that you are an AI.`;

  const provider = isGitHubPAT(apiKey) ? "github" : "openai";
  const url = provider === "github"
    ? "https://models.inference.ai.azure.com/chat/completions"
    : "https://api.openai.com/v1/chat/completions";

  const history = [];
  const recent = messages.slice(-12);
  for (const m of recent) {
    history.push({ role: m.role === "assistant" ? "assistant" : "user", content: m.historyText ?? m.text });
  }

  const requestBody = {
    model: getModel(provider),
    messages: [{ role: "system", content: systemPrompt }, ...history],
    tools: TOOLS,
    tool_choice: "auto",
    max_tokens: 600,
    temperature: 0.3,
  };

  try {
    const res = await apiFetch(url, requestBody, ctrl.signal);
    clearTimeout(timer);

    if (!res.ok) {
      const err = await res.text();
      if (res.status === 401 || res.status === 403) {
        if (provider === "github") return { error: "GitHub PAT needs `models:read` scope. Create a new fine-grained PAT at github.com/settings/tokens" };
        return { error: "Invalid API key" };
      }
      if (res.status === 404 || /model/i.test(err)) {
        return { error: `The model "${requestBody.model}" isn't available with this key. Change it in Copilot settings.` };
      }
      return { error: `API error ${res.status}: ${err.slice(0, 100)}` };
    }

    const body = await res.json();
    const msg = body.choices?.[0]?.message || {};
    return {
      text: stripMarkdown((msg.content || "").trim()),
      proposals: toProposals(msg.tool_calls, data),
    };
  } catch (e) {
    clearTimeout(timer);
    if (e.name === "AbortError") {
      return { error: "Request timed out after 60s. The API may be unreachable. Try:\n- Check your internet connection\n- Verify the API key is correct\n- Try switching to a different key" };
    }
    return { error: `Error: ${e.message}` };
  }
}

/* ── Rule-based fallback (unchanged, used when AI is off) ── */

import tasksData from "../data/tasks.json";
import eventsData from "../data/events.json";
import classesData from "../data/classes.json";
import gmailData from "../data/gmail.json";

const MONTHS = "january|february|march|april|may|june|july|august|september|october|november|december";
const MONTHS_SHORT = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec";

function tokenize(text) {
  return text.toLowerCase().replace(/[.,?!]/g, "").split(/\s+/).filter(Boolean);
}

function matchAny(tokens, words) {
  return words.some((w) => tokens.includes(w));
}

function extractDate(text) {
  const dateRegex = /(\d{4})-(\d{1,2})-(\d{1,2})/;
  const m = text.match(dateRegex);
  if (m) {
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    if (!isNaN(d.getTime())) return d;
  }
  const natural = new RegExp(`(${MONTHS}|${MONTHS_SHORT})\\s+(\\d{1,2})(?:st|nd|rd|th)?`, "i");
  const n = text.match(natural);
  if (n) {
    const monStr = n[1].slice(0, 3);
    const mon = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(monStr.toLowerCase());
    if (mon >= 0) {
      const day = parseInt(n[2]);
      const now = new Date();
      let year = now.getFullYear();
      const d = new Date(year, mon, day);
      if (d < now) d.setFullYear(year + 1);
      if (!isNaN(d.getTime())) return d;
    }
  }
  return null;
}

function formatDate(d) {
  return format(d, "MMM d");
}

function today() {
  return startOfDay(new Date());
}

function thisWeek() {
  const now = today();
  return { start: now, end: addDays(now, 7) };
}

function clean(msg) {
  return stripMarkdown(msg);
}

function fmtTaskList(list) {
  return list.map((t) => {
    const due = format(parseISO(t.due), "MMM d, h:mm a");
    return `- ${t.title} (${t.class.split(" (")[0]}) — due ${due}`;
  }).join("\n");
}

export function processQuery(text) {
  const tokens = tokenize(text);

  if (matchAny(tokens, ["hi", "hello", "hey", "help"])) {
    return {
      type: "help",
      message: clean(
        `Ask me about anything on your dashboard:\n\n` +
        `- Upcoming tasks, what's overdue, what's due this week\n` +
        `- Calendar events on a specific date\n` +
        `- Your enrolled classes\n` +
        `- Academic emails\n` +
        `- A full academic summary\n\n` +
        `Try: "What's due today?" or "Give me a summary"`
      ),
    };
  }

  if (matchAny(tokens, ["summary", "overview", "status"])) {
    const totalTasks = tasksData.tasks.length;
    const overdue = tasksData.tasks.filter((t) => t.overdue).length;
    const soon = tasksData.tasks.filter((t) => t.soon).length;
    const eventsCount = Object.values(eventsData).flat().length;
    return {
      type: "summary",
      message: clean(
        `Here's your academic snapshot:\n\n` +
        `- ${totalTasks} total tasks\n` +
        `- ${overdue} overdue, ${soon} due soon\n` +
        `- ${eventsCount} events this month\n` +
        `- ${classesData.length} enrolled classes\n` +
        `- ${gmailData.length} academic emails`
      ),
    };
  }

  if (matchAny(tokens, ["class", "classes", "subjects", "enrolled"])) {
    const names = classesData.map((c) => `- ${c.name.split(" (")[0]}`).join("\n");
    return {
      type: "classes",
      message: clean(`You're enrolled in ${classesData.length} classes:\n\n${names}`),
    };
  }

  if (matchAny(tokens, ["email", "emails", "gmail", "mail"])) {
    if (gmailData.length === 0) return { type: "gmail", message: "No academic emails right now." };
    const list = gmailData.slice(0, 4).map((m) => `- ${m.subject.split("\r")[0].slice(0, 70)}`).join("\n");
    const more = gmailData.length > 4 ? `\n  ...and ${gmailData.length - 4} more` : "";
    return {
      type: "gmail",
      message: clean(`You have ${gmailData.length} academic emails:\n\n${list}${more}`),
    };
  }

  if (matchAny(tokens, ["overdue", "late", "missed", "lagging"])) {
    const overdue = tasksData.tasks.filter((t) => t.overdue);
    if (overdue.length === 0) return { type: "tasks", message: "No overdue tasks. You're all caught up!" };
    return {
      type: "tasks",
      message: clean(`${overdue.length} overdue task${overdue.length > 1 ? "s" : ""}:\n\n${fmtTaskList(overdue)}`),
    };
  }

  if (matchAny(tokens, ["soon", "upcoming", "approaching", "near"])) {
    const soon = tasksData.tasks.filter((t) => t.soon);
    if (soon.length === 0) return { type: "tasks", message: "Nothing due soon. You have some breathing room." };
    return {
      type: "tasks",
      message: clean(`${soon.length} task${soon.length > 1 ? "s" : ""} due soon:\n\n${fmtTaskList(soon)}`),
    };
  }

  if (matchAny(tokens, ["today", "todays"]) && (matchAny(tokens, ["due", "task", "tasks", "do"]))) {
    const todayTasks = tasksData.tasks.filter((t) => {
      const d = parseISO(t.due);
      return d.toDateString() === today().toDateString();
    });
    if (todayTasks.length === 0) return { type: "tasks", message: "Nothing due today. You're clear!" };
    return {
      type: "tasks",
      message: clean(`${todayTasks.length} task${todayTasks.length > 1 ? "s" : ""} due today:\n\n${fmtTaskList(todayTasks)}`),
    };
  }

  if ((matchAny(tokens, ["this week", "week"])) && matchAny(tokens, ["due", "task", "tasks", "do"])) {
    const wk = thisWeek();
    const weekTasks = tasksData.tasks.filter((t) => {
      const d = parseISO(t.due);
      return d >= wk.start && d <= wk.end;
    });
    if (weekTasks.length === 0) return { type: "tasks", message: "Nothing due this week." };
    return {
      type: "tasks",
      message: clean(`${weekTasks.length} task${weekTasks.length > 1 ? "s" : ""} this week:\n\n${fmtTaskList(weekTasks)}`),
    };
  }

  if (matchAny(tokens, ["tasks", "task", "assignments", "homework"]) && matchAny(tokens, ["how many", "count", "total", "all", "list"])) {
    const total = tasksData.tasks.length;
    return {
      type: "tasks",
      message: clean(`You have ${total} total task${total > 1 ? "s" : ""} on your plate.`),
    };
  }

  if (matchAny(tokens, ["events", "event", "calendar", "schedule"]) && !matchAny(tokens, ["on", "at"])) {
    const count = Object.values(eventsData).flat().length;
    return {
      type: "events",
      message: clean(`There are ${count} events on your calendar this month. Tap the Calendar section to see them.`),
    };
  }

  const date = extractDate(text);
  if (date && (matchAny(tokens, ["events", "event", "on", "at", "calendar", "show", "what"]))) {
    const key = format(date, "yyyy-MM-dd");
    const dayEvents = eventsData[key];
    if (!dayEvents || dayEvents.length === 0) {
      return { type: "events", message: `No events on ${formatDate(date)}.` };
    }
    const list = dayEvents.map((e) => `- ${e.title} at ${e.time}`).join("\n");
    return {
      type: "events",
      message: clean(`${dayEvents.length} event${dayEvents.length > 1 ? "s" : ""} on ${formatDate(date)}:\n\n${list}`),
    };
  }

  if (matchAny(tokens, ["all tasks", "show all", "full list"])) {
    const list = tasksData.tasks.map((t) => `- ${t.title}`).join("\n");
    return {
      type: "tasks",
      message: clean(`All ${tasksData.tasks.length} tasks:\n\n${list}`),
    };
  }

  return {
    type: "unknown",
    message: `Try asking about your tasks, events, classes, or say "help" to see what I can do.`,
  };
}
