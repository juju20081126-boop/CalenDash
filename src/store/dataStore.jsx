import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from "react";
import { addDays } from "date-fns";
import { buildSampleData } from "../utils/sampleData.js";
import { parseIcs, normalizeFeedUrl } from "../utils/ics.js";
import { isTaskDone, isTaskOverdue } from "../utils/events.js";

const STORAGE_KEY = "calendash-data";
const SYNC_KEY = "calendash-sync";

const SYNC_PAST_DAYS = 90;
const SYNC_FUTURE_DAYS = 400;
const AUTO_SYNC_MS = 30 * 60 * 1000;

const EMPTY = {
  profile: { name: "", school: "", onboarded: false },
  tasks: [],
  events: {},
  classes: [],
  gmail: [],
  todos: [],
  notes: [],
  calendars: [],
  prefs: { showLocal: true, showTasks: true },
};

function migrateNote(n) {
  if (n.content !== undefined) return n;
  const lines = (n.text || "").split("\n");
  return {
    ...n,
    title: lines[0].trim() || "Untitled",
    content: n.text || "",
    folder: "notes",
    pinned: false,
    updatedAt: n.createdAt || new Date().toISOString(),
    deletedAt: null,
  };
}

function normalize(parsed) {
  const next = { ...EMPTY, ...parsed };
  next.profile = { ...EMPTY.profile, ...(parsed.profile || {}) };
  next.prefs = { ...EMPTY.prefs, ...(parsed.prefs || {}) };
  next.notes = (parsed.notes || []).map(migrateNote);
  next.todos = parsed.todos || [];
  next.calendars = parsed.calendars || [];
  return next;
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return normalize(JSON.parse(raw));
  } catch { /* corrupted or blocked storage: start fresh */ }
  return { ...EMPTY };
}

function loadSyncCache() {
  try {
    const raw = localStorage.getItem(SYNC_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return {};
}

function persist(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable. The app keeps working from memory.
  }
}

async function fetchFeed(url) {
  let res;
  try {
    res = await fetch(`/api/ics?url=${encodeURIComponent(url)}`, { headers: { "X-CalenDash": "1" } });
  } catch {
    throw new Error("CalenDash's local server isn't running, so calendars can't sync.");
  }
  if (!res.ok) {
    let message = "";
    try { message = (await res.json()).error; } catch { /* not JSON */ }
    if (!message && res.status === 404) message = "Calendar sync needs CalenDash's local server. Start the app with the launcher or `npm run dev`.";
    throw new Error(message || `Sync failed (${res.status}).`);
  }
  return res.text();
}

async function downloadCalendar(url) {
  const text = await fetchFeed(url);
  const now = new Date();
  const result = parseIcs(text, { from: addDays(now, -SYNC_PAST_DAYS), to: addDays(now, SYNC_FUTURE_DAYS) });
  return { ...result, fetchedAt: new Date().toISOString() };
}

function toStoredEvent(event) {
  const out = { title: event.title, time: event.time || "All day", color: event.color || "#4f7cff" };
  if (event.duration) out.duration = event.duration;
  if (event.notes) out.notes = event.notes;
  if (event.location) out.location = event.location;
  return out;
}

const DataContext = createContext(null);

export function DataProvider({ children }) {
  const [data, setData] = useState(load);
  const [syncCache, setSyncCache] = useState(loadSyncCache);
  const [syncing, setSyncing] = useState(() => new Set());
  const dataRef = useRef(data);
  useEffect(() => { dataRef.current = data; }, [data]);

  useEffect(() => { persist(STORAGE_KEY, data); }, [data]);
  useEffect(() => { persist(SYNC_KEY, syncCache); }, [syncCache]);

  const update = useCallback((fn) => setData((prev) => fn(prev)), []);

  /* ── Profile & onboarding ── */

  const updateProfile = useCallback((patch) => {
    update((d) => ({ ...d, profile: { ...d.profile, ...patch } }));
  }, [update]);

  const completeOnboarding = useCallback(({ name, school, sample }) => {
    update((d) => {
      const base = sample ? { ...d, ...buildSampleData() } : d;
      return { ...base, profile: { ...d.profile, name: name.trim(), school: (school || "").trim(), onboarded: true } };
    });
  }, [update]);

  const setPref = useCallback((key, value) => {
    update((d) => ({ ...d, prefs: { ...d.prefs, [key]: value } }));
  }, [update]);

  /* ── Tasks ── */

  const addTask = useCallback((task) => {
    update((d) => ({
      ...d,
      tasks: [{ id: Date.now(), status: "", ...task }, ...d.tasks],
    }));
  }, [update]);

  const updateTask = useCallback((id, patch) => {
    update((d) => ({
      ...d,
      tasks: d.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  }, [update]);

  const toggleTaskDone = useCallback((id) => {
    update((d) => ({
      ...d,
      tasks: d.tasks.map((t) => (t.id === id ? { ...t, status: isTaskDone(t) ? "" : "Done" } : t)),
    }));
  }, [update]);

  const deleteTask = useCallback((id) => {
    update((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== id) }));
  }, [update]);

  /* ── Local events (shape shared with the AI assistant) ── */

  const addEvent = useCallback((dateStr, event) => {
    update((d) => {
      const existing = d.events[dateStr] || [];
      return { ...d, events: { ...d.events, [dateStr]: [...existing, toStoredEvent(event)] } };
    });
  }, [update]);

  const updateEvent = useCallback((dateStr, index, newDateStr, event) => {
    update((d) => {
      const events = { ...d.events };
      const from = [...(events[dateStr] || [])];
      if (!from[index]) return d;
      const stored = toStoredEvent(event);
      if (newDateStr === dateStr) {
        from[index] = stored;
        events[dateStr] = from;
      } else {
        from.splice(index, 1);
        if (from.length) events[dateStr] = from;
        else delete events[dateStr];
        events[newDateStr] = [...(events[newDateStr] || []), stored];
      }
      return { ...d, events };
    });
  }, [update]);

  const deleteEvent = useCallback((dateStr, index) => {
    update((d) => {
      const list = (d.events[dateStr] || []).filter((_, i) => i !== index);
      const next = { ...d.events };
      if (list.length === 0) delete next[dateStr];
      else next[dateStr] = list;
      return { ...d, events: next };
    });
  }, [update]);

  /* ── Classes ── */

  const addClass = useCallback(({ name, color }) => {
    update((d) => ({ ...d, classes: [...d.classes, { name: name.trim(), color }] }));
  }, [update]);

  const updateClass = useCallback((index, patch) => {
    update((d) => {
      const prev = d.classes[index];
      if (!prev) return d;
      const next = { ...prev, ...patch };
      return {
        ...d,
        classes: d.classes.map((c, i) => (i === index ? next : c)),
        // Tasks reference their class by name and carry its color.
        tasks: d.tasks.map((t) => (t.class === prev.name ? { ...t, class: next.name, classColor: next.color } : t)),
      };
    });
  }, [update]);

  const deleteClass = useCallback((index) => {
    update((d) => ({ ...d, classes: d.classes.filter((_, i) => i !== index) }));
  }, [update]);

  /* ── Todos ── */

  const addTodo = useCallback((date, text) => {
    update((d) => ({
      ...d,
      todos: [{ id: crypto.randomUUID(), date, text, done: false }, ...(d.todos || [])],
    }));
  }, [update]);

  const toggleTodo = useCallback((id) => {
    update((d) => ({
      ...d,
      todos: (d.todos || []).map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    }));
  }, [update]);

  const deleteTodo = useCallback((id) => {
    update((d) => ({ ...d, todos: (d.todos || []).filter((t) => t.id !== id) }));
  }, [update]);

  const reorderTodos = useCallback((fromIdx, toIdx) => {
    update((d) => {
      const list = [...(d.todos || [])];
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      return { ...d, todos: list };
    });
  }, [update]);

  /* ── Notes ── */

  const addNote = useCallback((date, text) => {
    update((d) => ({
      ...d,
      notes: [{ id: crypto.randomUUID(), date, text, createdAt: new Date().toISOString() }, ...(d.notes || [])],
    }));
  }, [update]);

  const deleteNote = useCallback((id) => {
    update((d) => ({ ...d, notes: (d.notes || []).filter((n) => n.id !== id) }));
  }, [update]);

  const updateNote = useCallback((id, text) => {
    update((d) => ({
      ...d,
      notes: (d.notes || []).map((n) => (n.id === id ? { ...n, text } : n)),
    }));
  }, [update]);

  const noteHelpers = useMemo(() => {
    const notes = data.notes || [];
    return {
      getNotesByFolder: (folder) => notes.filter((n) => n.folder === folder),
      getPinnedNotes: () => notes.filter((n) => n.pinned),
      searchNotes: (query) => {
        if (!query.trim()) return notes;
        const q = query.toLowerCase();
        return notes.filter((n) => (n.title || "").toLowerCase().includes(q) || (n.content || "").toLowerCase().includes(q));
      },
    };
  }, [data.notes]);

  const createNote = useCallback(({ title, content, folder = "notes", id } = {}) => {
    const now = new Date().toISOString();
    const noteId = id || crypto.randomUUID();
    update((d) => ({
      ...d,
      notes: [{ id: noteId, title: title || "Untitled", content: content || "", folder, pinned: false, createdAt: now, updatedAt: now, deletedAt: null }, ...(d.notes || [])],
    }));
    return noteId;
  }, [update]);

  const updateNoteContent = useCallback((id, fields) => {
    update((d) => ({
      ...d,
      notes: (d.notes || []).map((n) => (n.id === id ? { ...n, ...fields, updatedAt: new Date().toISOString() } : n)),
    }));
  }, [update]);

  const deleteNoteToTrash = useCallback((id) => {
    update((d) => ({
      ...d,
      notes: (d.notes || []).map((n) => (n.id === id ? { ...n, folder: "recentlyDeleted", deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() } : n)),
    }));
  }, [update]);

  const hardDeleteNote = useCallback((id) => {
    update((d) => ({ ...d, notes: (d.notes || []).filter((n) => n.id !== id) }));
  }, [update]);

  const restoreNote = useCallback((id) => {
    update((d) => ({
      ...d,
      notes: (d.notes || []).map((n) => (n.id === id ? { ...n, folder: "notes", deletedAt: null, updatedAt: new Date().toISOString() } : n)),
    }));
  }, [update]);

  const togglePinNote = useCallback((id) => {
    update((d) => ({
      ...d,
      notes: (d.notes || []).map((n) => (n.id === id ? { ...n, pinned: !n.pinned, updatedAt: new Date().toISOString() } : n)),
    }));
  }, [update]);

  /* ── Connected calendars ── */

  const setSyncingFlag = useCallback((id, on) => {
    setSyncing((prev) => {
      const next = new Set(prev);
      if (on) next.add(id); else next.delete(id);
      return next;
    });
  }, []);

  const patchCalendar = useCallback((id, patch) => {
    update((d) => ({ ...d, calendars: d.calendars.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
  }, [update]);

  /** Validates the link by downloading it first; only adds the calendar if that works. */
  const connectCalendar = useCallback(async ({ name, url, color }) => {
    const feedUrl = normalizeFeedUrl(url);
    if (!feedUrl) return { ok: false, error: "Paste the calendar's iCal (.ics) link first." };
    if (dataRef.current.calendars.some((c) => c.url === feedUrl)) {
      return { ok: false, error: "That calendar is already connected." };
    }
    try {
      const result = await downloadCalendar(feedUrl);
      const id = crypto.randomUUID();
      const calendar = {
        id,
        name: (name || "").trim() || result.name || "Calendar",
        url: feedUrl,
        color,
        visible: true,
        lastSyncedAt: result.fetchedAt,
        eventCount: result.events.length,
        error: null,
      };
      setSyncCache((prev) => ({ ...prev, [id]: { fetchedAt: result.fetchedAt, events: result.events } }));
      update((d) => ({ ...d, calendars: [...d.calendars, calendar] }));
      return { ok: true, calendar };
    } catch (err) {
      return { ok: false, error: err.message || "Couldn't read that calendar." };
    }
  }, [update]);

  const syncCalendar = useCallback(async (id) => {
    const cal = dataRef.current.calendars.find((c) => c.id === id);
    if (!cal) return;
    setSyncingFlag(id, true);
    try {
      const result = await downloadCalendar(cal.url);
      setSyncCache((prev) => ({ ...prev, [id]: { fetchedAt: result.fetchedAt, events: result.events } }));
      patchCalendar(id, { lastSyncedAt: result.fetchedAt, eventCount: result.events.length, error: null });
    } catch (err) {
      patchCalendar(id, { error: err.message || "Sync failed." });
    } finally {
      setSyncingFlag(id, false);
    }
  }, [patchCalendar, setSyncingFlag]);

  const syncAll = useCallback(() => {
    return Promise.all(dataRef.current.calendars.map((c) => syncCalendar(c.id)));
  }, [syncCalendar]);

  const removeCalendar = useCallback((id) => {
    update((d) => ({ ...d, calendars: d.calendars.filter((c) => c.id !== id) }));
    setSyncCache((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, [update]);

  const hasCalendars = data.calendars.length > 0;
  const onboarded = data.profile.onboarded;
  useEffect(() => {
    if (!onboarded || !hasCalendars) return undefined;
    syncAll();
    const timer = setInterval(syncAll, AUTO_SYNC_MS);
    return () => clearInterval(timer);
  }, [onboarded, hasCalendars, syncAll]);

  /* ── Backup ── */

  const exportData = useCallback(() => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `calendash-backup-${new Date().toISOString().split("T")[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [data]);

  const importData = useCallback((json) => {
    try {
      const parsed = JSON.parse(json);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false;
      const next = normalize(parsed);
      next.profile = { ...next.profile, onboarded: true };
      setData(next);
      return true;
    } catch {
      return false;
    }
  }, []);

  const eraseAll = useCallback(() => {
    setSyncCache({});
    setData({ ...EMPTY });
  }, []);

  const [focusMode, setFocusMode] = useState({ active: false, mode: "pomodoro", seconds: 1500 });

  // Overdue is derived from the due date so it never goes stale.
  const tasks = useMemo(() => {
    const now = new Date();
    return data.tasks.map((t) => ({ ...t, overdue: isTaskOverdue(t, now) }));
  }, [data.tasks]);

  const value = useMemo(() => ({
    ...data,
    tasks,
    notes: data.notes || [],
    ...noteHelpers,
    syncCache,
    syncing,
    focusMode,
    setFocusMode,
    updateProfile, completeOnboarding, setPref,
    addTask, updateTask, deleteTask, toggleTaskDone,
    addEvent, updateEvent, deleteEvent,
    addClass, updateClass, deleteClass,
    addTodo, toggleTodo, deleteTodo, reorderTodos,
    addNote, deleteNote, updateNote,
    createNote, updateNoteContent, deleteNoteToTrash, hardDeleteNote, restoreNote, togglePinNote,
    connectCalendar, syncCalendar, syncAll, removeCalendar, patchCalendar,
    exportData, importData, eraseAll,
  }), [data, tasks, noteHelpers, syncCache, syncing, focusMode,
      updateProfile, completeOnboarding, setPref,
      addTask, updateTask, deleteTask, toggleTaskDone,
      addEvent, updateEvent, deleteEvent,
      addClass, updateClass, deleteClass,
      addTodo, toggleTodo, deleteTodo, reorderTodos,
      addNote, deleteNote, updateNote,
      createNote, updateNoteContent, deleteNoteToTrash, hardDeleteNote, restoreNote, togglePinNote,
      connectCalendar, syncCalendar, syncAll, removeCalendar, patchCalendar,
      exportData, importData, eraseAll]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used inside DataProvider");
  return ctx;
}
