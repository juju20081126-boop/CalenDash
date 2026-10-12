process.env.TZ = "UTC";

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTimeString, formatMinutes } from "../src/utils/time.js";
import {
  normalizeLocalEvents, normalizeSyncedEvents, layoutDay, isTaskOverdue,
} from "../src/utils/events.js";

test("parses the time strings stored on local events", () => {
  assert.equal(parseTimeString("8:50 AM"), 530);
  assert.equal(parseTimeString("12:15 AM"), 15);
  assert.equal(parseTimeString("12:00 PM"), 720);
  assert.equal(parseTimeString("11:59 pm"), 1439);
  assert.equal(parseTimeString("14:30"), 870);
  assert.equal(parseTimeString("All day"), null);
  assert.equal(parseTimeString("13:00 PM"), null);
  assert.equal(formatMinutes(530), "8:50 AM");
  assert.equal(formatMinutes(0), "12:00 AM");
});

test("local events get an end time from their duration (default 1h)", () => {
  const items = normalizeLocalEvents({
    "2026-10-12": [
      { title: "Lab", time: "9:00 AM", duration: 90, color: "#f00" },
      { title: "Party", time: "All day" },
      { title: "Study", time: "2:00 PM" },
    ],
  });
  const [lab, party, study] = items;
  assert.equal(lab.end - lab.start, 90);
  assert.equal(party.allDay, true);
  assert.equal(study.end, 15 * 60);
  assert.equal(lab.index, 0);
  assert.equal(study.dateKey, "2026-10-12");
});

test("synced events crossing midnight are split per day; all-day spans expand", () => {
  const cal = { id: "c1", name: "Home", color: "#0a0" };
  const items = normalizeSyncedEvents([
    { title: "Late", allDay: false, start: "2026-10-12T23:00:00.000Z", end: "2026-10-13T01:00:00.000Z" },
    { title: "Trip", allDay: true, start: "2026-10-20", end: "2026-10-23" },
  ], cal);
  const late = items.filter((i) => i.title === "Late");
  assert.deepEqual(late.map((i) => [i.date, i.start, i.end]), [["2026-10-12", 1380, 1440], ["2026-10-13", 0, 60]]);
  assert.deepEqual(items.filter((i) => i.title === "Trip").map((i) => i.date), ["2026-10-20", "2026-10-21", "2026-10-22"]);
  assert.ok(items.every((i) => i.readOnly && i.color === "#0a0"));
});

test("overlapping events are laid out side by side", () => {
  const out = layoutDay([
    { key: "a", start: 420, end: 460 },
    { key: "b", start: 450, end: 540 },
    { key: "c", start: 600, end: 640 },
  ]);
  const byKey = Object.fromEntries(out.map((o) => [o.key, o]));
  assert.equal(byKey.a.cols, 2);
  assert.equal(byKey.b.cols, 2);
  assert.notEqual(byKey.a.col, byKey.b.col);
  assert.equal(byKey.c.cols, 1);
});

test("overdue ignores finished tasks", () => {
  const now = new Date("2026-10-12T12:00:00Z");
  assert.equal(isTaskOverdue({ due: "2026-10-11T12:00:00", status: "" }, now), true);
  assert.equal(isTaskOverdue({ due: "2026-10-11T12:00:00", status: "Done" }, now), false);
  assert.equal(isTaskOverdue({ due: "2026-10-13T12:00:00", status: "" }, now), false);
});
