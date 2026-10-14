/**
 * Which way the calendar should move, so the motion matches where time went.
 */
import { startOfDay, startOfWeek, startOfMonth } from "date-fns";

const RANGE_START = {
  day: (d) => startOfDay(d),
  week: (d) => startOfWeek(d, { weekStartsOn: 1 }),
  month: (d) => startOfMonth(d),
};

/**
 * Going from the range that contains `from` to the one that contains `to`:
 * +1 = later (the new range comes in from the right), -1 = earlier, 0 = same range.
 */
export function rangeDirection(from, to, view) {
  const start = RANGE_START[view] || RANGE_START.day;
  return Math.sign(start(to).getTime() - start(from).getTime());
}

const DEPTH = { day: 0, week: 1, month: 2 };

/** Switching views: +1 = zooming out to a broader view, -1 = zooming in, 0 = no change. */
export function viewZoom(from, to) {
  if (!(from in DEPTH) || !(to in DEPTH)) return 0;
  return Math.sign(DEPTH[to] - DEPTH[from]);
}
