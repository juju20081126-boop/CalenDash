import { format, addDays, startOfDay, parseISO } from "date-fns";
import { stripMarkdown } from "./stripMarkdown.js";
import keyConfig from "../data/api-key.json";

const API_KEY_STORAGE = "calendash-openai-key";

// Seed localStorage from bundled config on first load
if (keyConfig?.key && !localStorage.getItem(API_KEY_STORAGE)) {
  localStorage.setItem(API_KEY_STORAGE, keyConfig.key);
}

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

/* ── Tool definitions for AI function calling ── */

const TOOLS = [
  {
    type: "function",
    function: {
      name: "add_task",
      description: "Add a new academic task/assignment",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Task title" },
          due: { type: "string", description: "Due date in ISO format (e.g. 2026-06-15T23:55:00)" },
          class: { type: "string", description: "Class name (e.g. 11-4-Phys-A.Chiang)" },
          classColor: { type: "string", description: "Hex color for the class (e.g. #2563eb)" },
          type: { type: "string", enum: ["Formative", "Summative"], description: "Assessment type" },
          subtype: { type: "string", description: "Subtype (e.g. Homework, Test, Essay)" },
        },
        required: ["title", "due"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_task",
      description: "Delete a task by its ID number",
      parameters: {
        type: "object",
        properties: {
          id: { type: "number", description: "The task ID to delete" },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "mark_task_status",
      description: "Update a task's status (e.g. mark as submitted, not assessed yet, etc.)",
      parameters: {
        type: "object",
        properties: {
          id: { type: "number", description: "The task ID" },
          status: { type: "string", description: "New status: Submitted, Not Assessed Yet, Not Submitted, or empty string to reset" },
        },
        required: ["id", "status"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "add_event",
      description: "Add a calendar event on a specific date",
      parameters: {
        type: "object",
        properties: {
          date: { type: "string", description: "Date in YYYY-MM-DD format (e.g. 2026-06-15)" },
          title: { type: "string", description: "Event title" },
          time: { type: "string", description: "Time string (e.g. 10:25 AM)" },
          color: { type: "string", description: "Hex color for the event dot" },
        },
        required: ["date", "title"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_event",
      description: "Delete a calendar event by date and index",
      parameters: {
        type: "object",
        properties: {
          date: { type: "string", description: "Date in YYYY-MM-DD format" },
          index: { type: "number", description: "Index of the event on that date (0-based)" },
        },
        required: ["date", "index"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "add_todo",
      description: "Add a personal to-do item for a specific date",
      parameters: {
        type: "object",
        properties: {
          date: { type: "string", description: "Date in YYYY-MM-DD format" },
          text: { type: "string", description: "Todo text" },
        },
        required: ["date", "text"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "toggle_todo",
      description: "Toggle a todo item between done and not done",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "The todo's unique ID" },
        },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_todo",
      description: "Delete a todo item by its ID",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "The todo's unique ID" },
        },
        required: ["id"],
      },
    },
  },
];

/* ── Build context snapshot for the AI ── */

function buildContext(data) {
  const tasks = (data.tasks || []).map((t) => ({
    id: t.id,
    title: t.title,
    due: t.due,
    class: t.class ? t.class.split(" (")[0] : t.class,
    type: t.type,
    status: t.status || "not started",
    overdue: t.overdue,
    soon: t.soon,
  }));
  const events = Object.entries(data.events || {}).flatMap(([date, items]) =>
    items.map((e, i) => ({ index: i, date, title: e.title, time: e.time }))
  );
  return {
    student: "Justin Yeh",
    grade: "11",
    school: "KCIS",
    tasks,
    events,
    classes: (data.classes || []).map((c) => c.name.split(" (")[0]),
    emails: (data.gmail || []).map((m) => ({ from: m.from, subject: m.subject })),
    todos: (data.todos || []).map((t) => ({ id: t.id, date: t.date, text: t.text, done: t.done })),
  };
}

/* ─── Tool executor ─── */

function executeTool(name, args, store) {
  switch (name) {
    case "add_task":
      store.addTask(args);
      return `Task added: "${args.title}" due ${args.due}`;
    case "delete_task":
      store.deleteTask(args.id);
      return `Task ${args.id} deleted`;
    case "mark_task_status":
      store.updateTask(args.id, { status: args.status });
      return `Task ${args.id} status set to "${args.status}"`;
    case "add_event":
      store.addEvent(args.date, { title: args.title, time: args.time || "All day", color: args.color || "#007aff" });
      return `Event added: "${args.title}" on ${args.date}`;
    case "delete_event":
      store.deleteEvent(args.date, args.index);
      return `Event deleted on ${args.date} at index ${args.index}`;
    case "add_todo":
      store.addTodo(args.date, args.text);
      return `Todo added: "${args.text}" on ${args.date}`;
    case "toggle_todo":
      store.toggleTodo(args.id);
      return `Todo ${args.id} toggled`;
    case "delete_todo":
      store.deleteTodo(args.id);
      return `Todo ${args.id} deleted`;
    default:
      return `Unknown tool: ${name}`;
  }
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

async function tryFetch(url, body, signal) {
  const res = await apiFetch(url, { ...body, tools: undefined, tool_choice: undefined }, signal);
  return res;
}

export async function askAI(messages, store) {
  const apiKey = getApiKey();
  if (!apiKey) return { error: "No API key found. Add one in settings." };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), AI_TIMEOUT);

  const data = store || {};
  const ctx = buildContext(data);
  const now = new Date().toLocaleString("en-US", {
    weekday: "long", year: "numeric", month: "long", day: "numeric",
  });

  const systemPrompt = `You are Copilot, an admin assistant for Justin Yeh's academic planner.
Today is ${now}.

Current data: ${JSON.stringify(ctx)}

Rules:
- Be concise. No markdown, no bold, no symbols, no italics.
- For lists, use simple dashes.
- If the user asks to add or change something, say what you would do and ask for confirmation.
- Do not mention that you are an AI.`;

  const isGitHub = isGitHubPAT(apiKey);
  const url = isGitHub
    ? "https://models.inference.ai.azure.com/chat/completions"
    : "https://api.openai.com/v1/chat/completions";

  const history = [];
  const recent = messages.slice(-12);
  for (const m of recent) {
    history.push({ role: m.role === "assistant" ? "assistant" : "user", content: m.text });
  }

  const requestBody = {
    model: isGitHub ? "gpt-4o" : "gpt-4o-mini",
    messages: [{ role: "system", content: systemPrompt }, ...history],
    max_tokens: 600,
    temperature: 0.7,
  };

  try {
    const res = await apiFetch(url, requestBody, ctrl.signal);
    clearTimeout(timer);

    if (!res.ok) {
      const err = await res.text();
      if (res.status === 401 || res.status === 403) {
        if (isGitHub) return { error: "GitHub PAT needs `models:read` scope. Create a new fine-grained PAT at github.com/settings/tokens" };
        return { error: "Invalid API key" };
      }
      return { error: `API error ${res.status}: ${err.slice(0, 100)}` };
    }

    const body = await res.json();
    const msg = body.choices[0].message;
    return { text: stripMarkdown(msg.content.trim()) };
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
  const lower = text.toLowerCase();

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
