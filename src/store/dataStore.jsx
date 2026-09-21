import { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import tasksData from "../data/tasks.json";
import eventsData from "../data/events.json";
import classesData from "../data/classes.json";
import gmailData from "../data/gmail.json";

const STORAGE_KEY = "calendash-data";

function generateAutoTodos() {
  const result = [];
  for (const t of tasksData.tasks) {
    const datePart = t.due.split("T")[0];
    result.push({ id: `auto-task-${t.id}`, date: datePart, text: `[Task] ${t.title}`, done: false });
  }
  for (const [dateStr, items] of Object.entries(eventsData)) {
    items.forEach((ev, i) => {
      result.push({ id: `auto-event-${dateStr}-${i}`, date: dateStr, text: `[Event] ${ev.title}`, done: false });
    });
  }
  return result;
}

const SEED = {
  tasks: tasksData.tasks,
  events: eventsData,
  classes: classesData,
  gmail: gmailData,
  todos: generateAutoTodos(),
  notes: [],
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

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.notes) parsed.notes = parsed.notes.map(migrateNote);
      return { ...SEED, ...parsed, todos: parsed.todos || [] };
    }
  } catch { /* ignore */ }
  return { ...SEED };
}

function save(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

const DataContext = createContext(null);

export function DataProvider({ children }) {
  const [data, setData] = useState(load);

  useEffect(() => { save(data); }, [data]);

  const update = useCallback((fn) => {
    setData((prev) => {
      const next = fn(prev);
      return next;
    });
  }, []);

  const addTask = useCallback((task) => {
    update((d) => ({
      ...d,
      tasks: [{ id: Date.now(), ...task, overdue: false, soon: true }, ...d.tasks],
    }));
  }, [update]);

  const updateTask = useCallback((id, patch) => {
    update((d) => ({
      ...d,
      tasks: d.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  }, [update]);

  const deleteTask = useCallback((id) => {
    update((d) => ({
      ...d,
      tasks: d.tasks.filter((t) => t.id !== id),
    }));
  }, [update]);

  const addEvent = useCallback((dateStr, event) => {
    update((d) => {
      const existing = d.events[dateStr] || [];
      return {
        ...d,
        events: { ...d.events, [dateStr]: [...existing, { title: event.title, time: event.time, color: event.color || "#007aff" }] },
      };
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
    update((d) => ({
      ...d,
      todos: (d.todos || []).filter((t) => t.id !== id),
    }));
  }, [update]);

  const reorderTodos = useCallback((fromIdx, toIdx) => {
    update((d) => {
      const list = [...(d.todos || [])];
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      return { ...d, todos: list };
    });
  }, [update]);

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
      setData(parsed);
      return true;
    } catch {
      return false;
    }
  }, []);

  const addNote = useCallback((date, text) => {
    update((d) => ({
      ...d,
      notes: [{ id: crypto.randomUUID(), date, text, createdAt: new Date().toISOString() }, ...(d.notes || [])],
    }));
  }, [update]);

  const deleteNote = useCallback((id) => {
    update((d) => ({
      ...d,
      notes: (d.notes || []).filter((n) => n.id !== id),
    }));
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
    update((d) => ({
      ...d,
      notes: (d.notes || []).filter((n) => n.id !== id),
    }));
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

  const [focusMode, setFocusMode] = useState({ active: false, mode: "pomodoro", seconds: 1500 });

  const resetData = useCallback(() => {
    setData({ ...SEED });
  }, []);

  const value = useMemo(() => ({
    ...data,
    notes: data.notes || [],
    ...noteHelpers,
    focusMode,
    setFocusMode,
    addTask, updateTask, deleteTask,
    addEvent, deleteEvent,
    addTodo, toggleTodo, deleteTodo,
    reorderTodos, exportData, importData,
    addNote, deleteNote, updateNote,
    createNote, updateNoteContent, deleteNoteToTrash, hardDeleteNote, restoreNote, togglePinNote,
    resetData,
  }), [data, noteHelpers, focusMode, setFocusMode, addTask, updateTask, deleteTask, addEvent, deleteEvent,
      addTodo, toggleTodo, deleteTodo, reorderTodos, exportData, importData,
      addNote, deleteNote, updateNote,
      createNote, updateNoteContent, deleteNoteToTrash, hardDeleteNote, restoreNote, togglePinNote, resetData]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used inside DataProvider");
  return ctx;
}
