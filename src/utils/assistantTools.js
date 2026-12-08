/**
 * What the AI assistant is allowed to change, and how.
 *
 * Every tool call goes through checkTool() first: it validates the arguments
 * against the current data and returns a plain-English summary for the
 * confirm card. Nothing changes until executeTool() runs, which the chat only
 * does after the user clicks Confirm. Pure functions over the data store, so
 * they can be tested without a browser.
 */
import { format, isValid, parse } from "date-fns";
import { findByUid } from "./googleSync.js";
import { PALETTE } from "./colors.js";

const MAX_TEXT = 200;
const MAX_DURATION = 24 * 60;

/* ── Argument checks (each returns the cleaned value or throws a readable message) ── */

class ArgError extends Error {}

function text(value, field, { optional = false } = {}) {
  if (value === undefined || value === null) {
    if (optional) return undefined;
    throw new ArgError(`${field} is missing`);
  }
  if (typeof value !== "string" || !value.trim()) throw new ArgError(`${field} must be some text`);
  if (value.trim().length > MAX_TEXT) throw new ArgError(`${field} is too long`);
  return value.trim();
}

function dateKey(value, field = "date", opts) {
  const v = text(value, field, opts);
  if (v === undefined) return undefined;
  const d = parse(v, "yyyy-MM-dd", new Date());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || !isValid(d)) throw new ArgError(`${field} must be a date like 2026-10-16`);
  return v;
}

/** "2026-10-16" or "2026-10-16T15:00" -> "2026-10-16T15:00:00" (local time, like the task editor saves). */
function dueDate(value, opts) {
  const v = text(value, "due", opts);
  if (v === undefined) return undefined;
  const m = v.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2})?)?$/);
  if (!m) throw new ArgError("due must be a date like 2026-10-16 or 2026-10-16T15:00");
  const [, day, hh = "23", mm = "59"] = m;
  const out = `${day}T${hh}:${mm}:00`;
  if (!isValid(parse(out, "yyyy-MM-dd'T'HH:mm:ss", new Date())) || Number(hh) > 23 || Number(mm) > 59) {
    throw new ArgError("due is not a real date and time");
  }
  return out;
}

/** "All day", "9:05 AM" or "14:30" -> the app's "9:05 AM" / "All day" format. */
function eventTime(value, opts) {
  const v = text(value, "time", opts);
  if (v === undefined) return undefined;
  if (/^all[ -]?day$/i.test(v)) return "All day";
  let m = v.match(/^(\d{1,2}):([0-5]\d)\s*([AaPp])\.?[Mm]\.?$/);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) return `${Number(m[1])}:${m[2]} ${m[3].toUpperCase()}M`;
  m = v.match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
  if (m) {
    const h = Number(m[1]);
    return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
  }
  throw new ArgError('time must look like "9:30 AM" or "All day"');
}

function duration(value) {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string" && /^\d+$/.test(value.trim())) value = Number(value);
  if (!Number.isInteger(value) || value < 1 || value > MAX_DURATION) {
    throw new ArgError("duration_minutes must be a whole number of minutes, up to a day");
  }
  return value;
}

function flag(value, field) {
  if (value === undefined || value === null) return true;
  if (typeof value !== "boolean") throw new ArgError(`${field} must be true or false`);
  return value;
}

function findTask(store, id) {
  if (id === undefined || id === null || id === "") throw new ArgError("id is missing");
  const task = (store.tasks || []).find((t) => String(t.id) === String(id));
  if (!task) throw new ArgError(`there is no task with id ${id}`);
  return task;
}

function findTodo(store, id) {
  if (id === undefined || id === null || id === "") throw new ArgError("id is missing");
  const todo = (store.todos || []).find((t) => String(t.id) === String(id));
  if (!todo) throw new ArgError(`there is no to-do with id ${id}`);
  return todo;
}

function findEvent(store, uid) {
  const v = text(uid, "uid");
  const hit = findByUid(store.events, v);
  if (!hit) throw new ArgError(`there is no event with uid ${v}`);
  return hit;
}

function hexColor(value) {
  const v = text(value, "color", { optional: true });
  if (v === undefined) return undefined;
  if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) throw new ArgError('color must be a hex color like "#5ab4ef"');
  return v.toLowerCase();
}

/** Matches a class by exact name, or by a unique partial match ("physics" -> "Physics 101"). */
function findClass(store, name, { optional = true } = {}) {
  const v = text(name, "class", { optional });
  if (v === undefined) return undefined;
  const classes = store.classes || [];
  const lower = v.toLowerCase();
  const exact = classes.find((c) => c.name.toLowerCase() === lower);
  if (exact) return exact;
  const partial = classes.filter((c) => c.name.toLowerCase().includes(lower));
  if (partial.length === 1) return partial[0];
  const names = classes.map((c) => c.name).join(", ") || "none yet";
  throw new ArgError(`no class called "${v}" (your classes: ${names})`);
}

/** Class names are unique, ignoring case, like the Classes page enforces. */
function freeClassName(store, name, except) {
  const taken = (store.classes || []).find((c) => c !== except && c.name.toLowerCase() === name.toLowerCase());
  if (taken) throw new ArgError(`there's already a class called ${q(taken.name)}`);
  return name;
}

function noChanges(patch) {
  if (Object.values(patch).every((v) => v === undefined)) throw new ArgError("nothing to change was given");
}

/* ── Wording for the confirm card ── */

const q = (s) => `“${s}”`;
const fmtDue = (due) => format(parse(due, "yyyy-MM-dd'T'HH:mm:ss", new Date()), "EEE, MMM d 'at' h:mm a");
const fmtDay = (key) => format(parse(key, "yyyy-MM-dd", new Date()), "EEE, MMM d");
const fmtWhen = (key, time) => (time && time !== "All day" ? `${fmtDay(key)} at ${time}` : `${fmtDay(key)} (all day)`);

let lastTaskId = 0;
/** Task ids are numbers (Date.now()); two adds in one confirm must not collide. */
function nextTaskId() {
  lastTaskId = Math.max(Date.now(), lastTaskId + 1);
  return lastTaskId;
}

/* ── The tools ── */

const SPECS = {
  add_task: {
    description: "Add a task or assignment with a due date.",
    parameters: {
      title: { type: "string", description: "Task title" },
      due: { type: "string", description: "Due date, local time: 2026-10-16 (end of day) or 2026-10-16T15:00" },
      class: { type: "string", description: "Optional class name; must be one of the user's classes" },
    },
    required: ["title", "due"],
    check(args, store) {
      const title = text(args.title, "title");
      const due = dueDate(args.due);
      const cls = findClass(store, args.class);
      return {
        summary: `Add task ${q(title)}, due ${fmtDue(due)}${cls ? ` (${cls.name})` : ""}`,
        run() {
          store.addTask({
            id: nextTaskId(), title, due,
            class: cls?.name || "", classColor: cls?.color || "#9a9aa2",
            type: "", subtype: "Task", status: "",
          });
          return `Added task ${q(title)}.`;
        },
      };
    },
  },

  update_task: {
    description: "Change a task's title, due date or class.",
    parameters: {
      id: { type: "string", description: "The task's id" },
      title: { type: "string", description: "New title" },
      due: { type: "string", description: "New due date: 2026-10-16 or 2026-10-16T15:00" },
      class: { type: "string", description: "New class name" },
    },
    required: ["id"],
    check(args, store) {
      const task = findTask(store, args.id);
      const title = text(args.title, "title", { optional: true });
      const due = dueDate(args.due, { optional: true });
      const cls = findClass(store, args.class);
      noChanges({ title, due, cls });
      const changes = [
        title && `title to ${q(title)}`,
        due && `due date to ${fmtDue(due)}`,
        cls && `class to ${cls.name}`,
      ].filter(Boolean);
      return {
        summary: `Change task ${q(task.title)}: ${changes.join(", ")}`,
        run() {
          store.updateTask(task.id, {
            ...(title && { title }),
            ...(due && { due }),
            ...(cls && { class: cls.name, classColor: cls.color }),
          });
          return `Updated task ${q(title || task.title)}.`;
        },
      };
    },
  },

  complete_task: {
    description: "Mark a task as done, or as not done.",
    parameters: {
      id: { type: "string", description: "The task's id" },
      done: { type: "boolean", description: "true = done (default), false = not done" },
    },
    required: ["id"],
    check(args, store) {
      const task = findTask(store, args.id);
      const done = flag(args.done, "done");
      return {
        summary: `Mark task ${q(task.title)} as ${done ? "done" : "not done"}`,
        run() {
          store.updateTask(task.id, { status: done ? "Done" : "" });
          return `Marked ${q(task.title)} as ${done ? "done" : "not done"}.`;
        },
      };
    },
  },

  delete_task: {
    description: "Delete a task.",
    parameters: { id: { type: "string", description: "The task's id" } },
    required: ["id"],
    destructive: true,
    check(args, store) {
      const task = findTask(store, args.id);
      return {
        summary: `Delete task ${q(task.title)}`,
        run() {
          store.deleteTask(task.id);
          return `Deleted task ${q(task.title)}.`;
        },
      };
    },
  },

  add_event: {
    description: "Add an event to the calendar.",
    parameters: {
      date: { type: "string", description: "Date: 2026-10-16" },
      title: { type: "string", description: "Event title" },
      time: { type: "string", description: 'Start time like "9:30 AM", or "All day" (default)' },
      duration_minutes: { type: "integer", description: "Length in minutes (timed events only)" },
      location: { type: "string", description: "Optional location" },
      notes: { type: "string", description: "Optional notes" },
    },
    required: ["date", "title"],
    check(args, store) {
      const date = dateKey(args.date);
      const title = text(args.title, "title");
      const time = eventTime(args.time, { optional: true }) || "All day";
      const mins = time === "All day" ? undefined : duration(args.duration_minutes) || 60;
      const location = text(args.location, "location", { optional: true });
      const notes = text(args.notes, "notes", { optional: true });
      return {
        summary: `Add event ${q(title)} on ${fmtWhen(date, time)}${mins ? ` for ${mins} min` : ""}`,
        run() {
          store.addEvent(date, { title, time, color: "#4f7cff", duration: mins, location, notes });
          return `Added event ${q(title)}.`;
        },
      };
    },
  },

  update_event: {
    description: "Change an event's title, date, time, length, location or notes.",
    parameters: {
      uid: { type: "string", description: "The event's uid" },
      title: { type: "string", description: "New title" },
      date: { type: "string", description: "New date: 2026-10-16" },
      time: { type: "string", description: 'New start time like "9:30 AM", or "All day"' },
      duration_minutes: { type: "integer", description: "New length in minutes" },
      location: { type: "string", description: "New location" },
      notes: { type: "string", description: "New notes" },
    },
    required: ["uid"],
    check(args, store) {
      const hit = findEvent(store, args.uid);
      const patch = {
        title: text(args.title, "title", { optional: true }),
        date: dateKey(args.date, "date", { optional: true }),
        time: eventTime(args.time, { optional: true }),
        duration: duration(args.duration_minutes),
        location: text(args.location, "location", { optional: true }),
        notes: text(args.notes, "notes", { optional: true }),
      };
      noChanges(patch);
      const newDate = patch.date || hit.dateKey;
      const changes = [
        patch.title && `title to ${q(patch.title)}`,
        (patch.date || patch.time) && `time to ${fmtWhen(newDate, patch.time || hit.event.time)}`,
        patch.duration && `length to ${patch.duration} min`,
        patch.location && `location to ${q(patch.location)}`,
        patch.notes && "notes",
      ].filter(Boolean);
      return {
        summary: `Change event ${q(hit.event.title)}: ${changes.join(", ")}`,
        run() {
          const next = { ...hit.event };
          for (const [k, v] of Object.entries(patch)) if (v !== undefined && k !== "date") next[k] = v;
          if (next.time === "All day") delete next.duration;
          if (newDate !== hit.dateKey) delete next.endDate; // a moved multi-day event becomes a single day
          store.updateEvent(hit.dateKey, hit.index, newDate, next);
          return `Updated event ${q(next.title)}.`;
        },
      };
    },
  },

  delete_event: {
    description: "Delete an event from the calendar.",
    parameters: { uid: { type: "string", description: "The event's uid" } },
    required: ["uid"],
    destructive: true,
    check(args, store) {
      const hit = findEvent(store, args.uid);
      return {
        summary: `Delete event ${q(hit.event.title)} on ${fmtWhen(hit.dateKey, hit.event.time)}`,
        run() {
          store.deleteEvent(hit.dateKey, hit.index, hit.event.uid);
          return `Deleted event ${q(hit.event.title)}.`;
        },
      };
    },
  },

  add_todo: {
    description: "Add a to-do for a day.",
    parameters: {
      date: { type: "string", description: "Date: 2026-10-16" },
      text: { type: "string", description: "What to do" },
    },
    required: ["date", "text"],
    check(args, store) {
      const date = dateKey(args.date);
      const body = text(args.text, "text");
      return {
        summary: `Add to-do ${q(body)} for ${fmtDay(date)}`,
        run() {
          store.addTodo(date, body);
          return `Added to-do ${q(body)}.`;
        },
      };
    },
  },

  update_todo: {
    description: "Change a to-do's text or day.",
    parameters: {
      id: { type: "string", description: "The to-do's id" },
      text: { type: "string", description: "New text" },
      date: { type: "string", description: "New date: 2026-10-16" },
    },
    required: ["id"],
    check(args, store) {
      const todo = findTodo(store, args.id);
      const body = text(args.text, "text", { optional: true });
      const date = dateKey(args.date, "date", { optional: true });
      noChanges({ body, date });
      const changes = [body && `text to ${q(body)}`, date && `day to ${fmtDay(date)}`].filter(Boolean);
      return {
        summary: `Change to-do ${q(todo.text)}: ${changes.join(", ")}`,
        run() {
          store.updateTodo(todo.id, { ...(body && { text: body }), ...(date && { date }) });
          return `Updated to-do ${q(body || todo.text)}.`;
        },
      };
    },
  },

  complete_todo: {
    description: "Tick a to-do off, or untick it.",
    parameters: {
      id: { type: "string", description: "The to-do's id" },
      done: { type: "boolean", description: "true = done (default), false = not done" },
    },
    required: ["id"],
    check(args, store) {
      const todo = findTodo(store, args.id);
      const done = flag(args.done, "done");
      return {
        summary: `${done ? "Tick off" : "Untick"} to-do ${q(todo.text)}`,
        run() {
          store.updateTodo(todo.id, { done });
          return `${done ? "Ticked off" : "Unticked"} ${q(todo.text)}.`;
        },
      };
    },
  },

  delete_todo: {
    description: "Delete a to-do.",
    parameters: { id: { type: "string", description: "The to-do's id" } },
    required: ["id"],
    destructive: true,
    check(args, store) {
      const todo = findTodo(store, args.id);
      return {
        summary: `Delete to-do ${q(todo.text)}`,
        run() {
          store.deleteTodo(todo.id);
          return `Deleted to-do ${q(todo.text)}.`;
        },
      };
    },
  },

  // Class tools also return `classes`, the list after the change, so later calls in the same batch can use it.
  add_class: {
    description: "Add a class (school subject), so tasks can be grouped and colored by it.",
    parameters: {
      name: { type: "string", description: "Class name, e.g. AP Environmental Science" },
      color: { type: "string", description: 'Optional hex color like "#5ab4ef"; one is picked if left out' },
    },
    required: ["name"],
    check(args, store) {
      const classes = store.classes || [];
      const name = freeClassName(store, text(args.name, "name"));
      const color = hexColor(args.color) || PALETTE[classes.length % PALETTE.length];
      return {
        summary: `Add class ${q(name)}`,
        classes: [...classes, { name, color }],
        run() {
          store.addClass({ name, color });
          return `Added class ${q(name)}.`;
        },
      };
    },
  },

  update_class: {
    description: "Rename a class or change its color. Its tasks follow.",
    parameters: {
      class: { type: "string", description: "The class's current name" },
      name: { type: "string", description: "New name" },
      color: { type: "string", description: 'New hex color like "#5ab4ef"' },
    },
    required: ["class"],
    check(args, store) {
      const cls = findClass(store, args.class, { optional: false });
      const name = text(args.name, "name", { optional: true });
      if (name) freeClassName(store, name, cls);
      const color = hexColor(args.color);
      noChanges({ name, color });
      const next = { ...cls, ...(name && { name }), ...(color && { color }) };
      const index = store.classes.indexOf(cls);
      const changes = [name && `name to ${q(name)}`, color && "color"].filter(Boolean);
      return {
        summary: `Change class ${q(cls.name)}: ${changes.join(", ")}`,
        classes: store.classes.map((c) => (c === cls ? next : c)),
        run() {
          store.updateClass(index, { ...(name && { name }), ...(color && { color }) });
          return `Updated class ${q(next.name)}.`;
        },
      };
    },
  },

  delete_class: {
    description: "Delete a class.",
    parameters: { class: { type: "string", description: "The class's name" } },
    required: ["class"],
    destructive: true,
    check(args, store) {
      const cls = findClass(store, args.class, { optional: false });
      const index = store.classes.indexOf(cls);
      return {
        summary: `Delete class ${q(cls.name)}`,
        classes: store.classes.filter((c) => c !== cls),
        run() {
          store.deleteClass(index);
          return `Deleted class ${q(cls.name)}.`;
        },
      };
    },
  },
};

/** Tool definitions in the OpenAI chat format; server/ai/formats.js converts them for other APIs. */
export const TOOLS = Object.entries(SPECS).map(([name, spec]) => ({
  type: "function",
  function: {
    name,
    description: spec.description,
    parameters: { type: "object", properties: spec.parameters, required: spec.required },
  },
}));

/**
 * Validates a tool call without changing anything.
 * Returns { ok: true, summary, destructive, run } or { ok: false, error }.
 */
export function checkTool(name, args, store) {
  const spec = Object.hasOwn(SPECS, name) ? SPECS[name] : null;
  if (!spec) return { ok: false, error: `Unknown action "${name}".` };
  if (!args || typeof args !== "object" || Array.isArray(args)) return { ok: false, error: "The request was malformed." };
  try {
    const { summary, run, classes } = spec.check(args, store);
    return { ok: true, summary, destructive: !!spec.destructive, run, classes };
  } catch (err) {
    if (err instanceof ArgError) return { ok: false, error: `Can't do that: ${err.message}.` };
    throw err;
  }
}

/** Runs a tool call. Re-checks against the current data first, since it may have changed since the card was shown. */
export function executeTool(name, args, store) {
  const checked = checkTool(name, args, store);
  if (!checked.ok) return checked;
  return { ok: true, message: checked.run() };
}

/** Checks calls in order, each seeing the classes the earlier ones leave behind. */
function inOrder(calls, store, each) {
  let view = { ...store, classes: store.classes || [] };
  return calls.map(({ name, args }) => {
    const checked = checkTool(name, args, view);
    if (!checked.ok) return checked;
    if (checked.classes) view = { ...view, classes: checked.classes };
    return each(checked);
  });
}

/**
 * Validates several tool calls as one batch without changing anything, so a
 * task can use a class added earlier in the same batch. One result per call.
 */
export function checkBatch(calls, store) {
  return inOrder(calls, store, (checked) => checked);
}

/** Runs several tool calls in order, re-checking each against the current data first. */
export function executeBatch(calls, store) {
  return inOrder(calls, store, (checked) => ({ ok: true, message: checked.run() }));
}
