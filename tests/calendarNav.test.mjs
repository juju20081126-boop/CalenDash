process.env.TZ = "Asia/Taipei";

import { test } from "node:test";
import assert from "node:assert/strict";
import { rangeDirection, viewZoom } from "../src/utils/calendarNav.js";

const d = (s) => new Date(`${s}T12:00:00`);

test("rangeDirection: +1 when the target range is later, -1 when earlier", () => {
  assert.equal(rangeDirection(d("2026-10-01"), d("2026-10-14"), "week"), 1);
  assert.equal(rangeDirection(d("2026-11-20"), d("2026-10-14"), "week"), -1);
  assert.equal(rangeDirection(d("2026-10-13"), d("2026-10-14"), "day"), 1);
  assert.equal(rangeDirection(d("2026-12-01"), d("2026-10-14"), "month"), -1);
});

test("rangeDirection: 0 when both dates are already in the same range", () => {
  // Same week (weeks start on Monday): Mon 12th and Sun 18th.
  assert.equal(rangeDirection(d("2026-10-12"), d("2026-10-18"), "week"), 0);
  assert.equal(rangeDirection(d("2026-10-01"), d("2026-10-31"), "month"), 0);
  // Different times on the same day.
  assert.equal(rangeDirection(new Date("2026-10-14T00:05:00"), new Date("2026-10-14T23:55:00"), "day"), 0);
});

test("rangeDirection: week boundaries follow Monday starts", () => {
  // Sunday the 11th is the end of the previous week; Monday the 12th starts the next.
  assert.equal(rangeDirection(d("2026-10-11"), d("2026-10-12"), "week"), 1);
  // Different day in the same month is still "same range" in month view, but not in day view.
  assert.equal(rangeDirection(d("2026-10-11"), d("2026-10-12"), "month"), 0);
  assert.equal(rangeDirection(d("2026-10-11"), d("2026-10-12"), "day"), 1);
});

test("viewZoom: broader views zoom out (+1), narrower zoom in (-1)", () => {
  assert.equal(viewZoom("day", "week"), 1);
  assert.equal(viewZoom("week", "month"), 1);
  assert.equal(viewZoom("day", "month"), 1);
  assert.equal(viewZoom("month", "day"), -1);
  assert.equal(viewZoom("week", "day"), -1);
  assert.equal(viewZoom("week", "week"), 0);
  assert.equal(viewZoom("bogus", "week"), 0);
});
