/**
 * Finds data that older versions of CalenDash copied into the browser once
 * from src/data/*.json (for example a one-time ManageBac export) and that
 * never refreshes. Only items that match that snapshot are touched; anything
 * the user created stays.
 */
import tasksFile from "../data/tasks.json";
import eventsFile from "../data/events.json";
import classesFile from "../data/classes.json";

const fileTasks = new Set((tasksFile.tasks || []).map((t) => `${t.id}|${t.title}`));
const fileEvents = new Set(
  Object.entries(eventsFile || {}).flatMap(([date, list]) => (list || []).map((e) => `${date}|${e.title}`))
);
const fileClasses = new Set((classesFile || []).map((c) => c.name));

const isImportedTask = (t) => fileTasks.has(`${t.id}|${t.title}`) || /managebac\.com/i.test(t.link || "");
const isImportedEvent = (date, e) => fileEvents.has(`${date}|${e.title}`);
// The old app generated these to-dos from imported tasks and events.
const isAutoTodo = (t) => /^auto-(task|event)-/.test(String(t.id));

export function findImported(data) {
  const tasks = (data.tasks || []).filter(isImportedTask).length;
  const events = Object.entries(data.events || {})
    .reduce((n, [date, list]) => n + (list || []).filter((e) => isImportedEvent(date, e)).length, 0);
  const classes = (data.classes || []).filter((c) => fileClasses.has(c.name)).length;
  const todos = (data.todos || []).filter(isAutoTodo).length;
  const emails = (data.gmail || []).length;
  return { tasks, events, classes, todos, emails, total: tasks + events + classes + todos + emails };
}

export function withoutImported(data) {
  const events = {};
  for (const [date, list] of Object.entries(data.events || {})) {
    const kept = (list || []).filter((e) => !isImportedEvent(date, e));
    if (kept.length) events[date] = kept;
  }
  return {
    ...data,
    tasks: (data.tasks || []).filter((t) => !isImportedTask(t)),
    events,
    classes: (data.classes || []).filter((c) => !fileClasses.has(c.name)),
    todos: (data.todos || []).filter((t) => !isAutoTodo(t)),
    gmail: [],
  };
}
