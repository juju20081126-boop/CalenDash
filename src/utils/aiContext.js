/**
 * The snapshot of the planner that Copilot's AI sees with every message:
 * tasks, CalenDash's own events, and events from subscribed calendars
 * (read-only), so it knows everything the Schedule shows.
 */
import { format, addDays, startOfDay } from "date-fns";
import { isTaskDone, normalizeSyncedEvents } from "./events.js";

const CONTEXT_PAST_DAYS = 7;
const CONTEXT_FUTURE_DAYS = 60;
const CONTEXT_MAX_EVENTS = 200;

const hhmm = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export function buildContext(data, now = new Date()) {
  const today = startOfDay(now);
  const fromKey = format(addDays(today, -CONTEXT_PAST_DAYS), "yyyy-MM-dd");
  const toKey = format(addDays(today, CONTEXT_FUTURE_DAYS), "yyyy-MM-dd");
  const inWindow = (date) => date >= fromKey && date <= toKey;

  const tasks = (data.tasks || []).map((t) => ({
    id: String(t.id),
    title: t.title,
    due: t.due,
    class: t.class || undefined,
    done: isTaskDone(t),
    overdue: !!t.overdue,
  }));
  // Only events stored in CalenDash (local and Google) can be changed; a window keeps the prompt small.
  const events = Object.entries(data.events || {})
    .filter(([date]) => inWindow(date))
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([date, items]) => items.map((e) => ({
      uid: e.uid, date, title: e.title, time: e.time, duration_minutes: e.duration, location: e.location || undefined,
    })))
    .slice(0, CONTEXT_MAX_EVENTS);
  // Subscribed calendars (school, Google, Outlook, Apple links) are read-only, so they carry no uid.
  const subscribed = (data.calendars || [])
    .flatMap((cal) => normalizeSyncedEvents(data.syncCache?.[cal.id]?.events, cal))
    .filter((it) => inWindow(it.date))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? -1) - (b.start ?? -1))
    .slice(0, CONTEXT_MAX_EVENTS)
    .map((it) => ({
      date: it.date,
      title: it.title,
      time: it.allDay ? "all day" : hhmm(it.start),
      calendar: it.calendarName,
      ...(it.location ? { location: it.location } : {}),
    }));

  return {
    name: data.profile?.name || undefined,
    school: data.profile?.school || undefined,
    classes: (data.classes || []).map((c) => c.name),
    tasks,
    events,
    subscribed_events: subscribed,
    todos: (data.todos || []).map((t) => ({ id: String(t.id), date: t.date, text: t.text, done: !!t.done })),
    emails: (data.gmail || []).map((m) => ({ from: m.from, subject: m.subject })),
  };
}
