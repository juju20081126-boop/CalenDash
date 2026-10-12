process.env.TZ = "Asia/Taipei";

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  toGoogle, fromGoogle, reconcile, needsPush, nearestGoogleColor, findByUid,
} from "../src/utils/googleSync.js";

const win = { fromKey: "2026-08-01", toKey: "2027-10-01" };
let n = 0;
const uid = () => `u${++n}`;

test("timed local event -> Google uses local time with offset and duration", () => {
  const body = toGoogle({ title: "Study group", time: "10:00 AM", duration: 90, color: "#8e6ff0", notes: "bring notes" }, "2026-10-13", "Asia/Taipei");
  assert.equal(body.summary, "Study group");
  assert.equal(body.start.dateTime, "2026-10-13T10:00:00+08:00");
  assert.equal(body.end.dateTime, "2026-10-13T11:30:00+08:00");
  assert.equal(body.start.timeZone, "Asia/Taipei");
  assert.equal(body.description, "bring notes");
  assert.ok(body.colorId);
});

test("all-day events use date-only with an exclusive end, including multi-day", () => {
  assert.deepEqual(toGoogle({ title: "Trip", time: "All day" }, "2026-10-20", "UTC").end, { date: "2026-10-21" });
  assert.deepEqual(toGoogle({ title: "Trip", time: "All day", endDate: "2026-10-23" }, "2026-10-20", "UTC").end, { date: "2026-10-23" });
});

test("Google -> local round-trips times, all-day spans and colors", () => {
  const timed = fromGoogle({ id: "g1", updated: "u1", summary: "Lab", start: { dateTime: "2026-10-14T09:00:00+08:00" }, end: { dateTime: "2026-10-14T10:15:00+08:00" }, colorId: "3" });
  assert.equal(timed.dateKey, "2026-10-14");
  assert.equal(timed.event.time, "9:00 AM");
  assert.equal(timed.event.duration, 75);
  assert.equal(timed.event.color, "#8e24aa");
  assert.equal(timed.event.googleId, "g1");

  const span = fromGoogle({ id: "g2", updated: "u", summary: "Break", start: { date: "2026-10-20" }, end: { date: "2026-10-23" } });
  assert.equal(span.event.time, "All day");
  assert.equal(span.event.endDate, "2026-10-23");
  const oneDay = fromGoogle({ id: "g3", updated: "u", start: { date: "2026-10-20" }, end: { date: "2026-10-21" } });
  assert.equal(oneDay.event.endDate, undefined);
  assert.equal(oneDay.event.title, "(No title)");
});

test("only events flagged while connected are pushed; old local events never are", () => {
  assert.equal(needsPush({ title: "created while connected", pending: true }), true);
  assert.equal(needsPush({ googleId: "g", pending: true }), true);
  assert.equal(needsPush({ googleId: "g" }), false);
  assert.equal(needsPush({ title: "existed before connecting" }), false);
});

test("reconcile adds, updates, removes and leaves local-only events alone", () => {
  const local = {
    "2026-10-12": [
      { uid: "a", title: "Mine only", time: "8:00 AM" },
      { uid: "b", title: "Old title", time: "9:00 AM", duration: 60, googleId: "g-upd", gUpdated: "t1", color: "#8e6ff0" },
      { uid: "c", title: "Deleted in Google", time: "1:00 PM", googleId: "g-del", gUpdated: "t1" },
      { uid: "d", title: "Edited here", time: "2:00 PM", googleId: "g-pend", gUpdated: "t1", pending: true },
    ],
    "2025-01-01": [{ uid: "e", title: "Outside window", time: "All day", googleId: "g-old", gUpdated: "t0" }],
  };
  const remote = [
    { id: "g-upd", updated: "t2", summary: "New title", start: { dateTime: "2026-10-13T09:30:00+08:00" }, end: { dateTime: "2026-10-13T10:00:00+08:00" } },
    { id: "g-pend", updated: "t9", summary: "Changed in Google too", start: { dateTime: "2026-10-12T14:00:00+08:00" }, end: { dateTime: "2026-10-12T15:00:00+08:00" } },
    { id: "g-new", updated: "t1", summary: "Created in Google", start: { date: "2026-10-15" }, end: { date: "2026-10-16" } },
  ];
  const { events, changed } = reconcile(local, remote, win, uid);
  assert.equal(changed, true);

  const titles = Object.values(events).flat().map((e) => e.title).sort();
  assert.deepEqual(titles, ["Created in Google", "Edited here", "Mine only", "New title", "Outside window"]);

  // Moved to its new day, kept its uid
  const upd = findByUid(events, "b");
  assert.equal(upd.dateKey, "2026-10-13");
  assert.equal(upd.event.time, "9:30 AM");
  assert.equal(upd.event.gUpdated, "t2");
  // Unsent local edit wins until it's pushed
  assert.equal(findByUid(events, "d").event.title, "Edited here");
  // New Google event got a fresh uid
  const created = Object.values(events).flat().find((e) => e.googleId === "g-new");
  assert.ok(created.uid);
});

test("reconcile with nothing new reports no change", () => {
  const local = { "2026-10-12": [{ uid: "x", title: "Same", time: "9:00 AM", googleId: "g", gUpdated: "t1" }] };
  const remote = [{ id: "g", updated: "t1", summary: "Same", start: { dateTime: "2026-10-12T09:00:00+08:00" }, end: { dateTime: "2026-10-12T10:00:00+08:00" } }];
  assert.equal(reconcile(local, remote, win, uid).changed, false);
});

test("maps any color to the nearest Google color", () => {
  assert.equal(nearestGoogleColor("#d50000"), "11");
  assert.equal(nearestGoogleColor("#33b679"), "2");
  assert.equal(nearestGoogleColor("not-a-color"), undefined);
});
