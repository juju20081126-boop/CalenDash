import { useMemo } from "react";
import { useData } from "../store/dataStore.jsx";
import {
  normalizeLocalEvents, normalizeSyncedEvents, normalizeTasks, groupByDate,
  LOCAL_CALENDAR_ID, TASKS_CALENDAR_ID,
} from "../utils/events.js";

/**
 * Everything the calendar can show, merged and grouped by day.
 * `only` is an optional Set of source ids to limit the view to (the filter
 * chips); persistent visibility lives on each calendar / in prefs.
 */
export function useCalendarItems(only) {
  const { events, tasks, calendars, syncCache, prefs } = useData();

  const local = useMemo(() => normalizeLocalEvents(events), [events]);
  const taskItems = useMemo(() => normalizeTasks(tasks), [tasks]);
  const synced = useMemo(
    () => calendars.flatMap((cal) => normalizeSyncedEvents(syncCache[cal.id]?.events, cal)),
    [calendars, syncCache]
  );

  const sources = useMemo(() => [
    { id: LOCAL_CALENDAR_ID, name: "My events", color: "var(--ink)", visible: prefs.showLocal },
    { id: TASKS_CALENDAR_ID, name: "Tasks", color: "var(--ink-3)", visible: prefs.showTasks },
    ...calendars.map((c) => ({ id: c.id, name: c.name, color: c.color, visible: c.visible !== false })),
  ], [calendars, prefs.showLocal, prefs.showTasks]);

  const items = useMemo(() => {
    const shown = new Set(sources.filter((s) => s.visible && (!only || only.has(s.id))).map((s) => s.id));
    return [...local, ...synced, ...taskItems].filter((it) => shown.has(it.calendarId));
  }, [local, synced, taskItems, sources, only]);

  const byDate = useMemo(() => groupByDate(items), [items]);

  return { items, byDate, sources };
}
