/**
 * Demo content for people who want to look around before adding their own.
 * Built from the committed *.example.json files, with dates moved into the
 * current month so the calendar isn't empty.
 */
import { format } from "date-fns";
import tasksExample from "../data/tasks.example.json";
import eventsExample from "../data/events.example.json";
import classesExample from "../data/classes.example.json";

// The examples are authored in this month.
const BASE_YEAR = 2026;
const BASE_MONTH = 9;

function shiftDatePrefix(value, now) {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const daysInMonth = new Date(year, month, 0).getDate();
  return value.replace(/^(\d{4})-(\d{2})-(\d{2})/, (whole, y, m, d) => {
    if (Number(y) !== BASE_YEAR || Number(m) !== BASE_MONTH) return whole;
    const day = Math.min(Number(d), daysInMonth);
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  });
}

const DURATIONS = [50, 90, 60, 45, 75];

export function buildSampleData(now = new Date()) {
  const events = {};
  for (const [date, list] of Object.entries(eventsExample)) {
    events[shiftDatePrefix(date, now)] = list.map((ev, i) => ({
      ...ev,
      duration: /11:59 PM/.test(ev.time) ? 1 : DURATIONS[i % DURATIONS.length],
    }));
  }

  const tasks = tasksExample.tasks.map((t) => ({
    ...t,
    due: shiftDatePrefix(t.due, now),
    link: "",
    status: "",
  }));

  const today = format(now, "yyyy-MM-dd");
  const todos = [
    { id: crypto.randomUUID(), date: today, text: "Review this week's schedule", done: false },
    { id: crypto.randomUUID(), date: today, text: "Pack lab notebook", done: true },
    { id: crypto.randomUUID(), date: today, text: "Email study group about Thursday", done: false },
  ];

  return {
    tasks,
    events,
    classes: classesExample.map(({ name, color }) => ({ name, color })),
    todos,
  };
}
