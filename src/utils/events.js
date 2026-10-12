/**
 * One shape for everything drawn on the calendar.
 *
 * Local events live in the store as { "yyyy-MM-dd": [{ title, time, duration?, color }] }
 * (the AI assistant reads and writes that shape, so it stays as is). Synced
 * calendars are cached as flat occurrence lists. Both are normalized here into
 * per-day "items" the views can render without caring where they came from.
 */
import { addDays, format } from "date-fns";
import { parseTimeString, minutesOfDay } from "./time.js";

export const LOCAL_CALENDAR_ID = "local";
export const TASKS_CALENDAR_ID = "tasks";
export const DEFAULT_DURATION = 60;
const MAX_SPAN_DAYS = 62;

const dayKey = (date) => format(date, "yyyy-MM-dd");

/** Local store events -> items (multi-day all-day events repeat on each day). */
export function normalizeLocalEvents(eventsMap) {
  const items = [];
  for (const [dateKey, list] of Object.entries(eventsMap || {})) {
    (list || []).forEach((ev, index) => {
      const start = parseTimeString(ev.time);
      const allDay = start == null;
      const duration = Number(ev.duration) > 0 ? Number(ev.duration) : DEFAULT_DURATION;
      const base = {
        uid: ev.uid,
        googleId: ev.googleId,
        endDate: ev.endDate,
        source: "local",
        calendarId: LOCAL_CALENDAR_ID,
        title: ev.title || "(No title)",
        color: ev.color || "#4f7cff",
        date: dateKey,
        allDay,
        start: allDay ? null : start,
        end: allDay ? null : Math.min(1440, start + duration),
        duration: allDay ? null : duration,
        notes: ev.notes || "",
        location: ev.location || "",
        readOnly: false,
        dateKey,
        index,
      };
      items.push({ ...base, key: `local:${ev.uid || `${dateKey}:${index}`}` });
      if (allDay && ev.endDate && ev.endDate > dateKey) {
        let day = addDays(new Date(`${dateKey}T00:00:00`), 1);
        const end = new Date(`${ev.endDate}T00:00:00`);
        for (let n = 1; day < end && n < MAX_SPAN_DAYS; n++) {
          items.push({ ...base, key: `local:${ev.uid || `${dateKey}:${index}`}:${n}`, date: dayKey(day) });
          day = addDays(day, 1);
        }
      }
    });
  }
  return items;
}

/** Cached ICS occurrences for one calendar -> items (split per day). */
export function normalizeSyncedEvents(occurrences, calendar) {
  const items = [];
  (occurrences || []).forEach((occ, i) => {
    const base = {
      source: "ics",
      calendarId: calendar.id,
      calendarName: calendar.name,
      title: occ.title,
      color: calendar.color,
      location: occ.location || "",
      notes: occ.description || "",
      readOnly: true,
    };
    if (occ.allDay) {
      let day = new Date(`${occ.start}T00:00:00`);
      const end = new Date(`${occ.end}T00:00:00`);
      let n = 0;
      do {
        items.push({ ...base, key: `${calendar.id}:${i}:${n}`, date: dayKey(day), allDay: true, start: null, end: null });
        day = addDays(day, 1);
        n++;
      } while (day < end && n < MAX_SPAN_DAYS);
      return;
    }
    const s = new Date(occ.start);
    const e = new Date(occ.end);
    let day = new Date(s.getFullYear(), s.getMonth(), s.getDate());
    let n = 0;
    while (n < MAX_SPAN_DAYS) {
      const next = addDays(day, 1);
      const segStart = n === 0 ? minutesOfDay(s) : 0;
      const segEnd = e >= next ? 1440 : minutesOfDay(e);
      if (n > 0 && segEnd <= 0) break;
      items.push({
        ...base,
        key: `${calendar.id}:${i}:${n}`,
        date: dayKey(day),
        allDay: false,
        start: segStart,
        end: Math.max(segEnd, segStart),
        duration: Math.max(segEnd, segStart) - segStart,
      });
      if (e <= next) break;
      day = next;
      n++;
    }
  });
  return items;
}

/** Tasks with a due date -> all-day "deadline" items. */
export function normalizeTasks(tasks) {
  return (tasks || [])
    .filter((t) => t.due)
    .map((t) => {
      const due = new Date(t.due);
      return {
        key: `task:${t.id}`,
        source: "task",
        calendarId: TASKS_CALENDAR_ID,
        title: t.title,
        color: t.classColor || "#8b8b94",
        date: dayKey(due),
        allDay: true,
        start: null,
        end: null,
        readOnly: true,
        task: t,
        done: isTaskDone(t),
      };
    });
}

/** Group items by "yyyy-MM-dd". */
export function groupByDate(items) {
  const map = new Map();
  for (const item of items) {
    if (!map.has(item.date)) map.set(item.date, []);
    map.get(item.date).push(item);
  }
  return map;
}

/**
 * Side-by-side layout for timed items in one day column.
 * Returns new objects with `col` (0-based) and `cols` (columns in its cluster).
 */
export function layoutDay(items, minHeight = 20) {
  const timed = items
    .filter((it) => !it.allDay)
    .map((it) => ({ ...it, _end: Math.max(it.end, it.start + minHeight) }))
    .sort((a, b) => a.start - b.start || b._end - a._end);

  const result = [];
  let cluster = [];
  let columns = [];
  let clusterEnd = -1;

  const flush = () => {
    for (const it of cluster) result.push({ ...it, cols: columns.length });
    cluster = [];
    columns = [];
    clusterEnd = -1;
  };

  for (const it of timed) {
    if (it.start >= clusterEnd && cluster.length) flush();
    let col = columns.findIndex((colEnd) => colEnd <= it.start);
    if (col === -1) {
      col = columns.length;
      columns.push(it._end);
    } else {
      columns[col] = it._end;
    }
    cluster.push({ ...it, col });
    clusterEnd = Math.max(clusterEnd, it._end);
  }
  flush();
  for (const it of result) delete it._end;
  return result;
}

/* ── Tasks ── */

export function isTaskDone(task) {
  if (!task?.status) return false;
  const s = task.status.toLowerCase();
  if (s.startsWith("not")) return false;
  return s.includes("submitted") || s === "assessed" || s === "done" || s === "complete" || s === "completed";
}

export function isTaskOverdue(task, now = new Date()) {
  return !isTaskDone(task) && !!task.due && new Date(task.due) < now;
}
