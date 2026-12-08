process.env.TZ = "Asia/Taipei";

import { test } from "node:test";
import assert from "node:assert/strict";
import { TOOLS, checkTool, executeTool, checkBatch, executeBatch } from "../src/utils/assistantTools.js";
import { PALETTE } from "../src/utils/colors.js";

/** Same methods and semantics as the real data store, kept in memory. */
function fakeStore() {
  let n = 0;
  const s = {
    classes: [{ name: "Physics 101", color: "#2563eb" }, { name: "World History", color: "#dc2626" }],
    tasks: [
      { id: 1, title: "Problem set", due: "2026-10-20T15:20:00", class: "Physics 101", classColor: "#2563eb", status: "" },
      { id: 2, title: "Essay draft", due: "2026-10-22T23:59:00", class: "", classColor: "#9a9aa2", status: "Done" },
    ],
    events: {
      "2026-10-15": [{ uid: "ev-lab", title: "Physics Lab", time: "8:50 AM", duration: 50, color: "#2563eb" }],
      "2026-10-17": [{ uid: "ev-trip", title: "Field trip", time: "All day", color: "#16a34a", endDate: "2026-10-18" }],
    },
    todos: [{ id: "td-1", date: "2026-10-14", text: "Pack lab notebook", done: false }],
    addTask(task) { s.tasks = [{ id: Date.now(), status: "", ...task }, ...s.tasks]; },
    updateTask(id, patch) { s.tasks = s.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)); },
    deleteTask(id) { s.tasks = s.tasks.filter((t) => t.id !== id); },
    addEvent(date, ev) { s.events = { ...s.events, [date]: [...(s.events[date] || []), { uid: `new-${++n}`, ...ev }] }; },
    updateEvent(fromKey, index, toKey, ev) {
      const from = [...s.events[fromKey]];
      if (toKey === fromKey) { from[index] = ev; s.events = { ...s.events, [fromKey]: from }; return; }
      from.splice(index, 1);
      s.events = { ...s.events, [fromKey]: from, [toKey]: [...(s.events[toKey] || []), ev] };
    },
    deleteEvent(dateKey, index) { s.events = { ...s.events, [dateKey]: s.events[dateKey].filter((_, i) => i !== index) }; },
    addTodo(date, text) { s.todos = [{ id: `td-new-${++n}`, date, text, done: false }, ...s.todos]; },
    updateTodo(id, patch) { s.todos = s.todos.map((t) => (t.id === id ? { ...t, ...patch } : t)); },
    deleteTodo(id) { s.todos = s.todos.filter((t) => t.id !== id); },
    addClass({ name, color }) { s.classes = [...s.classes, { name: name.trim(), color }]; },
    updateClass(index, patch) {
      const prev = s.classes[index];
      const next = { ...prev, ...patch };
      s.classes = s.classes.map((c, i) => (i === index ? next : c));
      s.tasks = s.tasks.map((t) => (t.class === prev.name ? { ...t, class: next.name, classColor: next.color } : t));
    },
    deleteClass(index) { s.classes = s.classes.filter((_, i) => i !== index); },
  };
  return s;
}

const snapshot = (s) => JSON.stringify({ classes: s.classes, tasks: s.tasks, events: s.events, todos: s.todos });

function assertRejected(store, name, args, pattern) {
  const before = snapshot(store);
  const r = executeTool(name, args, store);
  assert.equal(r.ok, false, `${name} should be rejected`);
  assert.match(r.error, pattern);
  assert.equal(snapshot(store), before, "a rejected call must not change anything");
}

/* ── Tasks ── */

test("add_task adds a task due at the end of the day and matches the class", () => {
  const s = fakeStore();
  const r = executeTool("add_task", { title: "Physics lab report", due: "2026-10-16", class: "physics" }, s);
  assert.equal(r.ok, true);
  assert.equal(s.tasks.length, 3);
  const t = s.tasks[0];
  assert.equal(t.title, "Physics lab report");
  assert.equal(t.due, "2026-10-16T23:59:00");
  assert.equal(t.class, "Physics 101");
  assert.equal(t.classColor, "#2563eb");
  assert.equal(t.status, "");
});

test("add_task keeps a time, and two adds in a row get different ids", () => {
  const s = fakeStore();
  executeTool("add_task", { title: "A", due: "2026-10-16T15:00" }, s);
  executeTool("add_task", { title: "B", due: "2026-10-16T15:00:00" }, s);
  assert.equal(s.tasks[0].due, "2026-10-16T15:00:00");
  assert.notEqual(s.tasks[0].id, s.tasks[1].id);
});

test("add_task rejects bad arguments", () => {
  const s = fakeStore();
  assertRejected(s, "add_task", { due: "2026-10-16" }, /title is missing/);
  assertRejected(s, "add_task", { title: "   ", due: "2026-10-16" }, /title must be some text/);
  assertRejected(s, "add_task", { title: "X", due: "next friday" }, /due must be a date/);
  assertRejected(s, "add_task", { title: "X", due: "2026-02-30" }, /due/);
  assertRejected(s, "add_task", { title: "X", due: "2026-10-16T25:00" }, /due/);
  assertRejected(s, "add_task", { title: "X", due: "2026-10-16", class: "Chemistry" }, /no class called "Chemistry"/);
  assertRejected(s, "add_task", { title: 42, due: "2026-10-16" }, /title must be some text/);
});

test("update_task changes only what was given", () => {
  const s = fakeStore();
  const r = executeTool("update_task", { id: "1", due: "2026-10-21T09:00", class: "World History" }, s);
  assert.equal(r.ok, true);
  const t = s.tasks.find((x) => x.id === 1);
  assert.equal(t.title, "Problem set");
  assert.equal(t.due, "2026-10-21T09:00:00");
  assert.equal(t.class, "World History");
  assert.equal(t.classColor, "#dc2626");
});

test("update_task rejects unknown ids and empty changes", () => {
  const s = fakeStore();
  assertRejected(s, "update_task", { id: 99, title: "X" }, /no task with id 99/);
  assertRejected(s, "update_task", { title: "X" }, /id is missing/);
  assertRejected(s, "update_task", { id: 1 }, /nothing to change/);
});

test("complete_task marks done by default and can undo", () => {
  const s = fakeStore();
  assert.equal(executeTool("complete_task", { id: 1 }, s).ok, true);
  assert.equal(s.tasks.find((t) => t.id === 1).status, "Done");
  assert.equal(executeTool("complete_task", { id: "2", done: false }, s).ok, true);
  assert.equal(s.tasks.find((t) => t.id === 2).status, "");
  assertRejected(s, "complete_task", { id: 1, done: "yes" }, /done must be true or false/);
});

test("delete_task removes the task and is flagged as destructive", () => {
  const s = fakeStore();
  const c = checkTool("delete_task", { id: 1 }, s);
  assert.equal(c.destructive, true);
  assert.match(c.summary, /Delete task “Problem set”/);
  assert.equal(executeTool("delete_task", { id: 1 }, s).ok, true);
  assert.deepEqual(s.tasks.map((t) => t.id), [2]);
  assertRejected(s, "delete_task", { id: 1 }, /no task with id 1/);
});

/* ── Events ── */

test("add_event normalizes the time and defaults to an hour", () => {
  const s = fakeStore();
  assert.equal(executeTool("add_event", { date: "2026-10-16", title: "Study group", time: "14:30" }, s).ok, true);
  const ev = s.events["2026-10-16"][0];
  assert.equal(ev.time, "2:30 PM");
  assert.equal(ev.duration, 60);
  executeTool("add_event", { date: "2026-10-16", title: "Club fair", time: "9:05 am", duration_minutes: "45" }, s);
  assert.equal(s.events["2026-10-16"][1].time, "9:05 AM");
  assert.equal(s.events["2026-10-16"][1].duration, 45);
});

test("add_event without a time is all day with no duration", () => {
  const s = fakeStore();
  executeTool("add_event", { date: "2026-10-16", title: "Holiday", duration_minutes: 30 }, s);
  const ev = s.events["2026-10-16"][0];
  assert.equal(ev.time, "All day");
  assert.equal(ev.duration, undefined);
});

test("add_event rejects bad arguments", () => {
  const s = fakeStore();
  assertRejected(s, "add_event", { date: "2026-13-01", title: "X" }, /date must be a date/);
  assertRejected(s, "add_event", { date: "16/10/2026", title: "X" }, /date must be a date/);
  assertRejected(s, "add_event", { date: "2026-10-16", title: "X", time: "noonish" }, /time must look like/);
  assertRejected(s, "add_event", { date: "2026-10-16", title: "X", time: "13:00 PM" }, /time must look like/);
  assertRejected(s, "add_event", { date: "2026-10-16", title: "X", time: "9:00 AM", duration_minutes: -5 }, /duration_minutes/);
  assertRejected(s, "add_event", { date: "2026-10-16", title: "X", time: "9:00 AM", duration_minutes: 2000 }, /duration_minutes/);
});

test("update_event moves an event to another day and keeps its other fields", () => {
  const s = fakeStore();
  const r = executeTool("update_event", { uid: "ev-lab", date: "2026-10-16", time: "10:00 AM" }, s);
  assert.equal(r.ok, true);
  assert.equal(s.events["2026-10-15"].length, 0);
  const ev = s.events["2026-10-16"][0];
  assert.equal(ev.title, "Physics Lab");
  assert.equal(ev.time, "10:00 AM");
  assert.equal(ev.duration, 50);
  assert.equal(ev.uid, "ev-lab");
});

test("update_event: a moved multi-day event becomes one day", () => {
  const s = fakeStore();
  executeTool("update_event", { uid: "ev-trip", date: "2026-10-24" }, s);
  assert.equal(s.events["2026-10-24"][0].endDate, undefined);
});

test("update_event rejects unknown uids and empty changes", () => {
  const s = fakeStore();
  assertRejected(s, "update_event", { uid: "nope", title: "X" }, /no event with uid nope/);
  assertRejected(s, "update_event", { uid: "ev-lab" }, /nothing to change/);
});

test("delete_event removes the event by uid", () => {
  const s = fakeStore();
  assert.equal(checkTool("delete_event", { uid: "ev-trip" }, s).destructive, true);
  assert.equal(executeTool("delete_event", { uid: "ev-trip" }, s).ok, true);
  assert.equal(s.events["2026-10-17"].length, 0);
  assertRejected(s, "delete_event", {}, /uid is missing/);
});

/* ── To-dos ── */

test("add_todo, update_todo, complete_todo and delete_todo", () => {
  const s = fakeStore();
  assert.equal(executeTool("add_todo", { date: "2026-10-16", text: "Buy graph paper" }, s).ok, true);
  const added = s.todos[0];
  assert.equal(added.text, "Buy graph paper");
  assert.equal(added.date, "2026-10-16");

  assert.equal(executeTool("update_todo", { id: added.id, text: "Buy graph paper and pens", date: "2026-10-17" }, s).ok, true);
  assert.equal(s.todos[0].text, "Buy graph paper and pens");
  assert.equal(s.todos[0].date, "2026-10-17");

  assert.equal(executeTool("complete_todo", { id: "td-1" }, s).ok, true);
  assert.equal(s.todos.find((t) => t.id === "td-1").done, true);
  executeTool("complete_todo", { id: "td-1", done: false }, s);
  assert.equal(s.todos.find((t) => t.id === "td-1").done, false);

  assert.equal(executeTool("delete_todo", { id: "td-1" }, s).ok, true);
  assert.equal(s.todos.length, 1);
});

test("to-do tools reject bad arguments", () => {
  const s = fakeStore();
  assertRejected(s, "add_todo", { date: "2026-10-16" }, /text is missing/);
  assertRejected(s, "add_todo", { date: "tomorrow", text: "X" }, /date must be a date/);
  assertRejected(s, "update_todo", { id: "td-1" }, /nothing to change/);
  assertRejected(s, "complete_todo", { id: "missing" }, /no to-do with id missing/);
  assertRejected(s, "delete_todo", {}, /id is missing/);
  assertRejected(s, "add_todo", { date: "2026-10-16", text: "x".repeat(201) }, /too long/);
});

/* ── Classes ── */

test("add_class adds a class with the given color", () => {
  const s = fakeStore();
  const c = checkTool("add_class", { name: "AP Environmental Science", color: "#4fcaa0" }, s);
  assert.equal(c.ok, true);
  assert.equal(c.summary, "Add class “AP Environmental Science”");
  assert.equal(executeTool("add_class", { name: "AP Environmental Science", color: "#4fcaa0" }, s).ok, true);
  assert.deepEqual(s.classes[2], { name: "AP Environmental Science", color: "#4fcaa0" });
});

test("add_class without a color picks the next palette color", () => {
  const s = fakeStore();
  executeTool("add_class", { name: "Chinese Literature" }, s);
  assert.equal(s.classes[2].color, PALETTE[2]);
});

test("add_class rejects duplicates and bad arguments", () => {
  const s = fakeStore();
  assertRejected(s, "add_class", { name: "physics 101" }, /already a class called “Physics 101”/);
  assertRejected(s, "add_class", {}, /name is missing/);
  assertRejected(s, "add_class", { name: "Art", color: "blue" }, /color must be a hex color/);
});

test("update_class renames and recolors, and the class's tasks follow", () => {
  const s = fakeStore();
  const c = checkTool("update_class", { class: "physics", name: "AP Physics", color: "#f08b5b" }, s);
  assert.equal(c.ok, true);
  assert.equal(c.summary, "Change class “Physics 101”: name to “AP Physics”, color");
  executeTool("update_class", { class: "physics", name: "AP Physics", color: "#f08b5b" }, s);
  assert.deepEqual(s.classes[0], { name: "AP Physics", color: "#f08b5b" });
  assert.equal(s.tasks.find((t) => t.id === 1).class, "AP Physics");
});

test("update_class rejects unknown classes, taken names and empty changes", () => {
  const s = fakeStore();
  assertRejected(s, "update_class", { class: "Chemistry", name: "X" }, /no class called "Chemistry"/);
  assertRejected(s, "update_class", { name: "X" }, /class is missing/);
  assertRejected(s, "update_class", { class: "Physics 101", name: "world history" }, /already a class called “World History”/);
  assertRejected(s, "update_class", { class: "Physics 101" }, /nothing to change/);
});

test("delete_class removes the class and is flagged as destructive", () => {
  const s = fakeStore();
  const c = checkTool("delete_class", { class: "World History" }, s);
  assert.equal(c.destructive, true);
  assert.equal(c.summary, "Delete class “World History”");
  assert.equal(executeTool("delete_class", { class: "World History" }, s).ok, true);
  assert.deepEqual(s.classes.map((x) => x.name), ["Physics 101"]);
});

/* ── Several changes in one confirm ── */

test("checkBatch lets a later call use a class an earlier call adds, without changing anything", () => {
  const s = fakeStore();
  const before = snapshot(s);
  const results = checkBatch([
    { name: "add_class", args: { name: "APES" } },
    { name: "add_task", args: { title: "Population Pyramids", due: "2026-10-20", class: "APES" } },
    { name: "add_class", args: { name: "apes" } },
  ], s);
  assert.deepEqual(results.map((r) => r.ok), [true, true, false]);
  assert.match(results[2].error, /already a class called “APES”/);
  assert.equal(snapshot(s), before);
});

test("executeBatch adds a class and a task for it in one go", () => {
  const s = fakeStore();
  const results = executeBatch([
    { name: "add_class", args: { name: "APES", color: "#4fcaa0" } },
    { name: "add_task", args: { title: "Population Pyramids", due: "2026-10-20", class: "APES" } },
  ], s);
  assert.deepEqual(results.map((r) => r.ok), [true, true]);
  assert.equal(s.tasks[0].class, "APES");
  assert.equal(s.tasks[0].classColor, "#4fcaa0");
});

/* ── Unknown tools and malformed calls ── */

test("unknown tool names are rejected without touching the data", () => {
  const s = fakeStore();
  assertRejected(s, "drop_database", {}, /Unknown action "drop_database"/);
  assertRejected(s, "toString", {}, /Unknown action/);
  assertRejected(s, "__proto__", {}, /Unknown action/);
  assertRejected(s, "", {}, /Unknown action/);
});

test("malformed arguments are rejected", () => {
  const s = fakeStore();
  assertRejected(s, "add_task", null, /malformed/);
  assertRejected(s, "add_task", ["Physics", "2026-10-16"], /malformed/);
  assertRejected(s, "add_task", "Physics lab", /malformed/);
});

test("checking a call never changes data; it only describes it", () => {
  const s = fakeStore();
  const before = snapshot(s);
  const c = checkTool("add_task", { title: "Physics lab report", due: "2026-10-16" }, s);
  assert.equal(c.ok, true);
  assert.equal(c.destructive, false);
  assert.equal(c.summary, "Add task “Physics lab report”, due Fri, Oct 16 at 11:59 PM");
  assert.equal(snapshot(s), before);
});

test("every tool definition is well formed", () => {
  const names = TOOLS.map((t) => t.function.name);
  assert.equal(new Set(names).size, names.length);
  for (const t of TOOLS) {
    assert.equal(t.type, "function");
    assert.ok(t.function.description);
    for (const field of t.function.parameters.required) {
      assert.ok(field in t.function.parameters.properties, `${t.function.name}.${field} is required but not defined`);
    }
  }
  for (const verb of ["add", "update", "complete"]) {
    assert.ok(names.includes(`${verb}_task`), `${verb}_task`);
    assert.ok(names.includes(`${verb}_todo`), `${verb}_todo`);
  }
  assert.ok(names.includes("add_event") && names.includes("update_event"));
  for (const verb of ["add", "update", "delete"]) assert.ok(names.includes(`${verb}_class`), `${verb}_class`);
});
