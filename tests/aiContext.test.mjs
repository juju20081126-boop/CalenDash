import { test } from "node:test";
import assert from "node:assert/strict";
import { buildContext } from "../src/utils/aiContext.js";

const NOW = new Date(2026, 9, 15, 15, 0); // Thu Oct 15, 3 PM local time

const base = {
  profile: { name: "Justin", school: "KCIS" },
  classes: [{ name: "Physics" }],
  tasks: [{ id: 1, title: "Essay", due: "2026-10-20", status: "Not submitted" }],
  events: { "2026-10-16": [{ uid: "e1", title: "Study group", time: "4:00 PM", duration: 60 }] },
  todos: [],
  gmail: [],
  calendars: [{ id: "school", name: "School (ManageBac)" }, { id: "empty", name: "Not synced yet" }],
  syncCache: {
    school: {
      events: [
        { title: "Physics lab report due", allDay: true, start: "2026-10-16", end: "2026-10-17" },
        { title: "Chemistry quiz", allDay: false, start: new Date(2026, 9, 19, 9, 30).toISOString(), end: new Date(2026, 9, 19, 10, 15).toISOString(), location: "Lab 2" },
        { title: "Far-off exam", allDay: true, start: "2027-01-20", end: "2027-01-21" },
      ],
    },
  },
};

test("Copilot's snapshot includes events from subscribed calendars, like the Schedule shows", () => {
  const ctx = buildContext(base, NOW);
  assert.deepEqual(ctx.subscribed_events, [
    { date: "2026-10-16", title: "Physics lab report due", time: "all day", calendar: "School (ManageBac)" },
    { date: "2026-10-19", title: "Chemistry quiz", time: "09:30", calendar: "School (ManageBac)", location: "Lab 2" },
  ]);
});

test("subscribed events outside the snapshot window are left out", () => {
  const titles = buildContext(base, NOW).subscribed_events.map((e) => e.title);
  assert.ok(!titles.includes("Far-off exam"));
});

test("a calendar that hasn't synced yet doesn't break the snapshot", () => {
  const ctx = buildContext({ ...base, syncCache: {} }, NOW);
  assert.deepEqual(ctx.subscribed_events, []);
});

test("tasks and CalenDash's own events are still included", () => {
  const ctx = buildContext(base, NOW);
  assert.deepEqual(ctx.tasks.map((t) => t.title), ["Essay"]);
  assert.deepEqual(ctx.events.map((e) => e.title), ["Study group"]);
  assert.equal(ctx.name, "Justin");
});
