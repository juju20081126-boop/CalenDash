/**
 * Copilot's built-in answers when no AI source is chosen. Rule-based, and it
 * reads the live planner (tasks, CalenDash events, subscribed calendars), the
 * same things the Schedule shows.
 */
import { format, addDays, startOfDay, parseISO, isValid } from "date-fns";
import { stripMarkdown } from "./stripMarkdown.js";
import { isTaskDone, normalizeLocalEvents, normalizeSyncedEvents } from "./events.js";

const SOON_DAYS = 3;
const MONTHS = "january|february|march|april|may|june|july|august|september|october|november|december";
const MONTHS_SHORT = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec";
// Calendar items that look like work that's due, for week-long answers (a full timetable would drown them).
const DUE_LIKE = /due|assignment|homework|hw\b|test|quiz|exam|project|essay|lab|report|deadline|submission/i;

function tokenize(text) {
  return text.toLowerCase().replace(/[.,?!']/g, "").split(/\s+/).filter(Boolean);
}

function matchAny(tokens, words) {
  return words.some((w) => tokens.includes(w));
}

function extractDate(text, now) {
  const m = text.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    if (!isNaN(d.getTime())) return d;
  }
  const n = text.match(new RegExp(`(${MONTHS}|${MONTHS_SHORT})\\s+(\\d{1,2})(?:st|nd|rd|th)?`, "i"));
  if (n) {
    const mon = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(n[1].slice(0, 3).toLowerCase());
    if (mon >= 0) {
      const d = new Date(now.getFullYear(), mon, parseInt(n[2], 10));
      if (d < startOfDay(now)) d.setFullYear(now.getFullYear() + 1);
      if (!isNaN(d.getTime())) return d;
    }
  }
  return null;
}

const clean = (msg) => stripMarkdown(msg);
const dayKey = (d) => format(d, "yyyy-MM-dd");
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : word.endsWith("s") ? "es" : "s"}`;

function planner(store, now) {
  const all = (store.tasks || []).map((t) => ({ ...t, dueDate: t.due ? parseISO(t.due) : null }));
  const open = all.filter((t) => t.dueDate && isValid(t.dueDate) && !isTaskDone(t));
  const items = [
    ...normalizeLocalEvents(store.events),
    ...(store.calendars || []).flatMap((cal) => normalizeSyncedEvents(store.syncCache?.[cal.id]?.events, cal)),
  ];
  const overdue = open.filter((t) => t.overdue || t.dueDate < now);
  return { all, open, overdue, items, classes: store.classes || [], gmail: store.gmail || [] };
}

function fmtTask(t) {
  const cls = t.class ? ` (${String(t.class).split(" (")[0]})` : "";
  const when = /T\d/.test(t.due) ? format(t.dueDate, "EEE MMM d, h:mm a") : format(t.dueDate, "EEE MMM d");
  return `- ${t.title}${cls}, due ${when}`;
}

function fmtItem(it) {
  const at = it.allDay ? "" : ` at ${format(new Date(2000, 0, 1, Math.floor(it.start / 60), it.start % 60), "h:mm a")}`;
  const from = it.calendarName ? ` (${it.calendarName})` : "";
  return `- ${it.title}${at}${from}`;
}

/** Tasks due on a day plus everything on the calendar that day. */
function dayAnswer(p, day, label) {
  const key = dayKey(day);
  const tasks = p.open.filter((t) => dayKey(t.dueDate) === key);
  const items = p.items.filter((it) => it.date === key);
  if (!tasks.length && !items.length) return { type: "tasks", message: `Nothing due ${label}. You're clear!` };
  const parts = [];
  if (tasks.length) parts.push(`${plural(tasks.length, "task")} due ${label}:\n${tasks.map(fmtTask).join("\n")}`);
  if (items.length) parts.push(`On your calendar ${label}:\n${items.map(fmtItem).join("\n")}`);
  return { type: "tasks", message: clean(parts.join("\n\n")) };
}

export function processQuery(text, store = {}, now = new Date()) {
  const tokens = tokenize(text);
  const p = planner(store, now);
  const today = startOfDay(now);

  if (matchAny(tokens, ["hi", "hello", "hey", "help"])) {
    return {
      type: "help",
      message: clean(
        "Ask me about anything on your dashboard:\n\n" +
        "- What's due today, tomorrow or this week, and what's overdue\n" +
        "- What's on your calendar on a date\n" +
        "- Your classes and emails\n" +
        "- A quick summary\n\n" +
        'Try: "What\'s due tomorrow?" or "Give me a summary"'
      ),
    };
  }

  if (matchAny(tokens, ["summary", "overview", "status"])) {
    const soon = p.open.filter((t) => t.dueDate >= now && t.dueDate < addDays(today, SOON_DAYS + 1));
    const weekItems = p.items.filter((it) => it.date >= dayKey(today) && it.date < dayKey(addDays(today, 7)));
    return {
      type: "summary",
      message: clean(
        "Here's your snapshot:\n\n" +
        `- ${plural(p.open.length, "open task")}\n` +
        `- ${p.overdue.length} overdue, ${soon.length} due in the next ${SOON_DAYS} days\n` +
        `- ${plural(weekItems.length, "calendar item")} in the next 7 days\n` +
        `- ${plural(p.classes.length, "class")}\n` +
        `- ${plural(p.gmail.length, "email")}`
      ),
    };
  }

  if (matchAny(tokens, ["class", "classes", "subjects", "enrolled"])) {
    const names = p.classes.map((c) => `- ${String(c.name).split(" (")[0]}`).join("\n");
    return { type: "classes", message: clean(`You're in ${plural(p.classes.length, "class")}:\n\n${names}`) };
  }

  if (matchAny(tokens, ["email", "emails", "gmail", "mail"])) {
    if (!p.gmail.length) return { type: "gmail", message: "No academic emails right now." };
    const list = p.gmail.slice(0, 4).map((m) => `- ${String(m.subject || "").split("\r")[0].slice(0, 70)}`).join("\n");
    const more = p.gmail.length > 4 ? `\n  ...and ${p.gmail.length - 4} more` : "";
    return { type: "gmail", message: clean(`You have ${plural(p.gmail.length, "academic email")}:\n\n${list}${more}`) };
  }

  if (matchAny(tokens, ["overdue", "late", "missed", "lagging"])) {
    if (!p.overdue.length) return { type: "tasks", message: "No overdue tasks. You're all caught up!" };
    return { type: "tasks", message: clean(`${plural(p.overdue.length, "overdue task")}:\n\n${p.overdue.map(fmtTask).join("\n")}`) };
  }

  if (matchAny(tokens, ["tomorrow", "tmr", "tomorrows"])) return dayAnswer(p, addDays(today, 1), "tomorrow");

  if (matchAny(tokens, ["today", "todays", "tonight"])) return dayAnswer(p, today, "today");

  if (matchAny(tokens, ["soon", "upcoming", "approaching", "near"])) {
    const soon = p.open.filter((t) => t.dueDate >= now && t.dueDate < addDays(today, SOON_DAYS + 1));
    if (!soon.length) return { type: "tasks", message: "Nothing due soon. You have some breathing room." };
    return { type: "tasks", message: clean(`${plural(soon.length, "task")} due soon:\n\n${soon.map(fmtTask).join("\n")}`) };
  }

  if (matchAny(tokens, ["week", "weeks"]) && matchAny(tokens, ["due", "task", "tasks", "do", "assignment", "assignments", "homework"])) {
    const end = addDays(today, 7);
    const tasks = p.open.filter((t) => t.dueDate >= today && t.dueDate < end);
    const items = p.items.filter((it) => it.date >= dayKey(today) && it.date < dayKey(end) && DUE_LIKE.test(it.title));
    if (!tasks.length && !items.length) return { type: "tasks", message: "Nothing due this week." };
    const parts = [];
    if (tasks.length) parts.push(`${plural(tasks.length, "task")} this week:\n${tasks.map(fmtTask).join("\n")}`);
    if (items.length) parts.push(`From your calendars:\n${items.map((it) => `${fmtItem(it)}, ${format(parseISO(it.date), "EEE MMM d")}`).join("\n")}`);
    return { type: "tasks", message: clean(parts.join("\n\n")) };
  }

  if (matchAny(tokens, ["tasks", "task", "assignments", "homework"]) && matchAny(tokens, ["many", "count", "total", "all", "list"])) {
    return { type: "tasks", message: clean(`You have ${plural(p.open.length, "open task")} on your plate.`) };
  }

  const date = extractDate(text, now);
  if (date) {
    const key = dayKey(date);
    const items = p.items.filter((it) => it.date === key);
    const tasks = p.open.filter((t) => dayKey(t.dueDate) === key);
    if (!items.length && !tasks.length) return { type: "events", message: `Nothing on ${format(date, "MMM d")}.` };
    const lines = [...tasks.map(fmtTask), ...items.map(fmtItem)];
    return { type: "events", message: clean(`On ${format(date, "EEE MMM d")}:\n\n${lines.join("\n")}`) };
  }

  if (matchAny(tokens, ["events", "event", "calendar", "schedule"])) {
    const count = p.items.filter((it) => it.date >= dayKey(today) && it.date < dayKey(addDays(today, 7))).length;
    return { type: "events", message: clean(`You have ${plural(count, "calendar item")} in the next 7 days. Open Schedule to see them.`) };
  }

  return {
    type: "unknown",
    message: 'Try asking what\'s due today, tomorrow or this week, or say "help" to see what I can do.',
  };
}
