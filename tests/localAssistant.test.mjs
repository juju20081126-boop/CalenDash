import { test } from "node:test";
import assert from "node:assert/strict";
import { processQuery } from "../src/utils/localAssistant.js";

const NOW = new Date(2026, 9, 15, 15, 0); // Thu Oct 15, 3 PM local time

const store = {
  tasks: [
    { id: 1, title: "History essay", due: "2026-10-15T23:59", class: "History (HL)", status: "Not submitted", overdue: false },
    { id: 2, title: "Math worksheet", due: "2026-10-13", status: "Not submitted", overdue: true },
    { id: 3, title: "Old quiz", due: "2026-10-16", status: "Submitted", overdue: false },
    { id: 4, title: "Bio poster", due: "2026-10-17", status: "", overdue: false },
  ],
  events: { "2026-10-16": [{ uid: "e1", title: "Study group", time: "4:00 PM" }] },
  calendars: [{ id: "school", name: "School" }],
  syncCache: { school: { events: [{ title: "Physics lab report due", allDay: true, start: "2026-10-16", end: "2026-10-17" }] } },
  classes: [{ name: "History (HL)" }, { name: "Physics (SL)" }],
  gmail: [{ subject: "Field trip form" }],
};

const ask = (text, s = store) => processQuery(text, s, NOW).message;

test("tomorrow lists tasks due and calendar items, including subscribed calendars", () => {
  const reply = ask("what assignment is due tomorrow");
  assert.match(reply, /Physics lab report due/);
  assert.match(reply, /Study group/);
  assert.doesNotMatch(reply, /Old quiz/, "done tasks are left out");
});

test("today uses the live tasks, not built-in sample data", () => {
  assert.match(ask("what's due today?"), /History essay/);
  assert.equal(ask("what's due today?", { ...store, tasks: [], calendars: [], events: {} }), "Nothing due today. You're clear!");
});

test("overdue comes from the planner's own tasks", () => {
  const reply = ask("what's overdue");
  assert.match(reply, /Math worksheet/);
  assert.doesNotMatch(reply, /History essay/);
});

test("this week includes upcoming tasks and assignment-like calendar items", () => {
  const reply = ask("what's due this week");
  assert.match(reply, /Bio poster/);
  assert.match(reply, /Physics lab report due/);
});

test("classes, emails and the summary come from the planner", () => {
  assert.match(ask("what classes am I in"), /2 classes/);
  assert.match(ask("any emails"), /Field trip form/);
  assert.match(ask("give me a summary"), /3 open tasks/);
});

test("events on a date include subscribed calendars", () => {
  const reply = ask("what's on oct 16");
  assert.match(reply, /Physics lab report due/);
  assert.match(reply, /Study group/);
});

test("a task without a class doesn't break the reply", () => {
  assert.doesNotThrow(() => ask("what's overdue"));
});
