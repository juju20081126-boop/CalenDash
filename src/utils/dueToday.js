/**
 * The daily "due today" notice: which tasks it mentions, and when to look again.
 */
import { isTaskDone } from "./events.js";

/** Tasks still to do that are due between now and the end of today. */
export function dueLaterToday(tasks, now = new Date()) {
  const dayEnd = new Date(now);
  dayEnd.setHours(23, 59, 59, 999);
  return (tasks || []).filter((t) => {
    if (!t.due || isTaskDone(t)) return false;
    const d = new Date(t.due);
    return d >= now && d <= dayEnd;
  });
}

/** Milliseconds until 5 seconds past the next midnight, when the next day's notice is due. */
export function msUntilTomorrow(now = new Date()) {
  const next = new Date(now);
  next.setHours(24, 0, 5, 0);
  return next - now;
}
