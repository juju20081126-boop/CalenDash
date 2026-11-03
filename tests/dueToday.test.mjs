import { test } from "node:test";
import assert from "node:assert/strict";
import { dueLaterToday, msUntilTomorrow } from "../src/utils/dueToday.js";

const at = (s) => new Date(s); // local time, like the app's due dates

test("the notice lists tasks still to do that are due later today", () => {
  const now = at("2026-11-03T08:00:00");
  const tasks = [
    { title: "Physics lab", due: "2026-11-03T15:00:00" },
    { title: "Essay", due: "2026-11-04T23:59:00" },
    { title: "Quiz this morning", due: "2026-11-03T07:00:00" },
    { title: "Reading log", due: "2026-11-03T23:59:00", status: "Submitted" },
    { title: "No date" },
  ];
  assert.deepEqual(dueLaterToday(tasks, now).map((t) => t.title), ["Physics lab"]);
});

test("a task due at 23:59 still counts as today", () => {
  const tasks = [{ title: "Worksheet", due: "2026-11-03T23:59:00" }];
  assert.equal(dueLaterToday(tasks, at("2026-11-03T22:00:00")).length, 1);
});

test("the next check is just after midnight, so an app left open gets the next day's notice", () => {
  assert.equal(msUntilTomorrow(at("2026-11-03T23:59:30")), 35 * 1000);
  assert.equal(msUntilTomorrow(at("2026-11-03T08:00:00")), (16 * 3600 + 5) * 1000);
});
