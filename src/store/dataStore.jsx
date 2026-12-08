import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { DataContext } from "./useData.js";
import { addDays } from "date-fns";
import { buildSampleData } from "../utils/sampleData.js";
import { persist } from "../utils/storage.js";
import { parseIcs, normalizeFeedUrl } from "../utils/ics.js";
import { isTaskDone, isTaskOverdue } from "../utils/events.js";
import { findImported, withoutImported } from "../utils/legacyImport.js";
import { needsPush, toGoogle, reconcile, syncWindow, findByUid } from "../utils/googleSync.js";
import { backupFileName } from "../utils/backup.js";

const STORAGE_KEY = "calendash-data";
const SYNC_KEY = "calendash-sync";

const SYNC_PAST_DAYS = 90;
const SYNC_FUTURE_DAYS = 400;
const AUTO_SYNC_MS = 30 * 60 * 1000;
const GOOGLE_SYNC_MS = 2 * 60 * 1000;
const GOOGLE_PUSH_DELAY_MS = 1200;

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
  googleSync: { deletes: [], lastSyncedAt: null },
};

const newUid = () => crypto.randomUUID();

/** Every local event gets a stable uid; sync can't rely on list positions. */
function withUids(events) {
  const out = {};
  for (const [dateKey, list] of Object.entries(events || {})) {
    out[dateKey] = (list || []).map((ev) => (ev.uid ? ev : { ...ev, uid: newUid() }));
  }
  return out;
}

function mapEvents(events, fn) {
  const out = {};
  for (const [dateKey, list] of Object.entries(events || {})) {
    const kept = (list || []).map(fn).filter(Boolean);
    if (kept.length) out[dateKey] = kept;
  }
  return out;
}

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
  next.events = withUids(parsed.events);
  next.googleSync = { ...EMPTY.googleSync, ...(parsed.googleSync || {}) };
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

function toStoredEvent(event, prev = {}) {
  const out = {
    uid: prev.uid || event.uid || newUid(),
    title: event.title,
    time: event.time || "All day",
    color: event.color || "#4f7cff",
  };
  if (event.duration) out.duration = event.duration;
  if (event.notes) out.notes = event.notes;
  if (event.location) out.location = event.location;
  if (event.endDate) out.endDate = event.endDate;
  // Sync bookkeeping carries over from the stored version.
  if (prev.googleId) out.googleId = prev.googleId;
  if (prev.gUpdated) out.gUpdated = prev.gUpdated;
  if (prev.pending) out.pending = true;
  if (prev.rev) out.rev = prev.rev;
  return out;
}

async function gapi(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(`/api/google${path}`, {
      method,
      headers: { "X-CalenDash": "1", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Object.assign(new Error("CalenDash's local server isn't running."), { status: 0 });
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error || `Google sync failed (${res.status}).`), { status: res.status });
  return json;
}

/** After a successful push: link the event, and clear `pending` unless it was edited again meanwhile. */
function markPushed(d, uid, rev, saved) {
  const hit = findByUid(d.events, uid);
  if (!hit) {
    // Deleted locally while the push was in flight: remove it from Google too.
    return { ...d, googleSync: { ...d.googleSync, deletes: [...d.googleSync.deletes, saved.id] } };
  }
  const ev = { ...hit.event, googleId: saved.id, gUpdated: saved.updated };
  if ((hit.event.rev || 0) === (rev || 0)) delete ev.pending;
  const list = [...d.events[hit.dateKey]];
  list[hit.index] = ev;
  return { ...d, events: { ...d.events, [hit.dateKey]: list } };
}

export function DataProvider({ children }) {
  const [data, setData] = useState(load);
  const [syncCache, setSyncCache] = useState(loadSyncCache);
  const [syncing, setSyncing] = useState(() => new Set());
  const [google, setGoogle] = useState({ checked: false, configured: false, connected: false, email: null, syncing: false, error: null });
  const googleRef = useRef(google);
  useEffect(() => { googleRef.current = google; }, [google]);
  const dataRef = useRef(data);
  useEffect(() => { dataRef.current = data; }, [data]);

  // Planner data comes first: when storage is full, the calendar cache (fetched again on the next sync) makes room.
  const [saveFailed, setSaveFailed] = useState(false);
  useEffect(() => { setSaveFailed(!persist(STORAGE_KEY, data, { canDrop: [SYNC_KEY] })); }, [data]);
  useEffect(() => { persist(SYNC_KEY, syncCache); }, [syncCache]);

  const update = useCallback((fn) => setData((prev) => fn(prev)), []);

  /* ── Profile & onboarding ── */

  const updateProfile = useCallback((patch) => {
    update((d) => ({ ...d, profile: { ...d.profile, ...patch } }));
  }, [update]);

  const completeOnboarding = useCallback(({ name, school, sample }) => {
    update((d) => {
      const base = sample ? { ...d, ...buildSampleData() } : d;
      base.events = withUids(base.events);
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
    const stored = toStoredEvent(event);
    // Created while Google is connected: send it there too.
    if (googleRef.current.connected) stored.pending = true;
    update((d) => {
      const existing = d.events[dateStr] || [];
      return { ...d, events: { ...d.events, [dateStr]: [...existing, stored] } };
    });
  }, [update]);

  const updateEvent = useCallback((dateStr, index, newDateStr, event) => {
    update((d) => {
      // Prefer the stable uid: a sync may have reordered the day since the editor opened.
      const hit = event.uid ? findByUid(d.events, event.uid) : null;
      const fromKey = hit ? hit.dateKey : dateStr;
      const at = hit ? hit.index : index;
      const events = { ...d.events };
      const from = [...(events[fromKey] || [])];
      const prev = from[at];
      if (!prev) return d;
      const keepSpan = prev.endDate && newDateStr === fromKey && (event.time || "All day") === "All day";
      const stored = toStoredEvent({ ...event, endDate: event.endDate || (keepSpan ? prev.endDate : undefined) }, prev);
      stored.rev = (prev.rev || 0) + 1;
      // Linked to Google (or still waiting to be sent): send the edit.
      if (prev.googleId || prev.pending) stored.pending = true;
      if (newDateStr === fromKey) {
        from[at] = stored;
        events[fromKey] = from;
      } else {
        from.splice(at, 1);
        if (from.length) events[fromKey] = from;
        else delete events[fromKey];
        events[newDateStr] = [...(events[newDateStr] || []), stored];
      }
      return { ...d, events };
    });
  }, [update]);

  const deleteEvent = useCallback((dateStr, index, uid) => {
    update((d) => {
      const hit = uid ? findByUid(d.events, uid) : null;
      const key = hit ? hit.dateKey : dateStr;
      const at = hit ? hit.index : index;
      const removed = (d.events[key] || [])[at];
      if (!removed) return d;
      const list = d.events[key].filter((_, i) => i !== at);
      const next = { ...d.events };
      if (list.length === 0) delete next[key];
      else next[key] = list;
      const googleSync = removed.googleId
        ? { ...d.googleSync, deletes: [...d.googleSync.deletes, removed.googleId] }
        : d.googleSync;
      return { ...d, events: next, googleSync };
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

  const updateTodo = useCallback((id, patch) => {
    update((d) => ({
      ...d,
      todos: (d.todos || []).map((t) => (t.id === id ? { ...t, ...patch } : t)),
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

  /* ── Google Calendar (two-way) ── */

  const refreshGoogleStatus = useCallback(async () => {
    try {
      const status = await gapi("/status");
      setGoogle((g) => ({ ...g, ...status, checked: true }));
      return status;
    } catch {
      setGoogle((g) => ({ ...g, checked: true }));
      return null;
    }
  }, []);

  useEffect(() => { refreshGoogleStatus(); }, [refreshGoogleStatus]);

  const googleBusy = useRef(false);
  const googleAgain = useRef(false);
  const syncGoogleRef = useRef(null);

  const syncGoogle = useCallback(async () => {
    if (!googleRef.current.connected) return;
    if (googleBusy.current) { googleAgain.current = true; return; }
    googleBusy.current = true;
    setGoogle((g) => ({ ...g, syncing: true }));
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    try {
      const snap = dataRef.current;

      // 1. Deletions made in CalenDash
      for (const id of snap.googleSync.deletes) {
        await gapi(`/events/${encodeURIComponent(id)}`, { method: "DELETE" });
        update((d) => ({ ...d, googleSync: { ...d.googleSync, deletes: d.googleSync.deletes.filter((x) => x !== id) } }));
      }

      // 2. New and edited events
      for (const [dateKey, list] of Object.entries(snap.events)) {
        for (const ev of list) {
          if (!needsPush(ev)) continue;
          const body = toGoogle(ev, dateKey, tz);
          let saved;
          try {
            saved = ev.googleId
              ? await gapi(`/events/${encodeURIComponent(ev.googleId)}`, { method: "PATCH", body })
              : await gapi("/events", { method: "POST", body });
          } catch (err) {
            // Deleted in Google while edited here: the local edit wins, recreate it.
            if (err.status === 404 || err.status === 410) saved = await gapi("/events", { method: "POST", body });
            else throw err;
          }
          update((d) => markPushed(d, ev.uid, ev.rev, saved));
        }
      }

      // 3. Everything Google has in the window
      const win = syncWindow();
      const { items } = await gapi(`/events?timeMin=${encodeURIComponent(win.from.toISOString())}&timeMax=${encodeURIComponent(win.to.toISOString())}`);
      const syncedAt = new Date().toISOString();
      update((d) => {
        const merged = reconcile(d.events, items, win, newUid);
        return {
          ...d,
          events: merged.changed ? merged.events : d.events,
          googleSync: { ...d.googleSync, lastSyncedAt: syncedAt },
        };
      });
      setGoogle((g) => ({ ...g, syncing: false, error: null }));
    } catch (err) {
      setGoogle((g) => ({
        ...g,
        syncing: false,
        error: err.message,
        ...(err.status === 401 ? { connected: false } : {}),
      }));
    } finally {
      googleBusy.current = false;
      if (googleAgain.current) {
        googleAgain.current = false;
        setTimeout(() => syncGoogleRef.current?.(), 300);
      }
    }
  }, [update]);
  useEffect(() => { syncGoogleRef.current = syncGoogle; }, [syncGoogle]);

  const cancelGoogleConnectRef = useRef(null);
  const cancelGoogleConnect = useCallback(() => {
    cancelGoogleConnectRef.current?.();
  }, []);

  /** Opens Google sign-in; uses system browser in desktop app, popup in web browser. */
  const connectGoogle = useCallback(async () => {
    const isDesktop = typeof window !== "undefined" && !!window.calendashDesktop?.isDesktop;

    if (isDesktop) {
      const { url } = await gapi("/auth/start");
      await window.calendashDesktop.openExternal(url);
      setGoogle((g) => ({ ...g, waitingBrowser: true, error: null }));

      return new Promise((resolve) => {
        let done = false;
        let pollTimer = null;
        let timeoutTimer = null;

        const cleanup = () => {
          if (done) return;
          done = true;
          cancelGoogleConnectRef.current = null;
          if (pollTimer) clearInterval(pollTimer);
          if (timeoutTimer) clearTimeout(timeoutTimer);
          setGoogle((g) => ({ ...g, waitingBrowser: false }));
        };

        cancelGoogleConnectRef.current = () => {
          cleanup();
          resolve(false);
        };

        timeoutTimer = setTimeout(() => {
          cleanup();
          setGoogle((g) => ({ ...g, error: "Sign-in timed out. Please try again." }));
          resolve(false);
        }, 3 * 60 * 1000);

        pollTimer = setInterval(async () => {
          const status = await refreshGoogleStatus();
          if (status?.connected) {
            cleanup();
            googleRef.current = { ...googleRef.current, ...status };
            syncGoogleRef.current?.();
            resolve(true);
          }
        }, 2000);
      });
    }

    const { url } = await gapi("/auth/start");
    const popup = window.open(url, "calendash-google", "width=520,height=700");
    if (!popup) {
      window.location.assign(url); // pop-ups blocked: sign in in this tab, it comes back here
      return false;
    }
    return new Promise((resolve) => {
      let finished = false;
      const finish = async () => {
        if (finished) return;
        finished = true;
        window.removeEventListener("message", onMessage);
        clearInterval(timer);
        const status = await refreshGoogleStatus();
        if (status?.connected) {
          googleRef.current = { ...googleRef.current, ...status };
          syncGoogleRef.current?.();
        }
        resolve(!!status?.connected);
      };
      const onMessage = (e) => {
        if (e.origin === window.location.origin && e.data?.type === "calendash-google") finish();
      };
      const timer = setInterval(() => { if (popup.closed) finish(); }, 500);
      window.addEventListener("message", onMessage);
    });
  }, [refreshGoogleStatus]);

  /** Disconnect: Google events leave CalenDash (they stay in Google). */
  const disconnectGoogle = useCallback(async () => {
    await gapi("/disconnect", { method: "POST" }).catch(() => {});
    update((d) => ({
      ...d,
      events: mapEvents(d.events, (ev) => {
        if (ev.googleId) return null;
        if (!ev.pending) return ev;
        const rest = { ...ev };
        delete rest.pending;
        return rest;
      }),
      googleSync: { deletes: [], lastSyncedAt: null },
    }));
    setGoogle((g) => ({ ...g, connected: false, email: null, error: null }));
  }, [update]);

  const unlinkedCount = useMemo(
    () => Object.values(data.events).reduce((n, list) => n + list.filter((e) => !e.googleId && !e.pending).length, 0),
    [data.events]
  );

  /** Opt-in: send events that existed before connecting to Google. */
  const copyExistingToGoogle = useCallback(() => {
    update((d) => ({ ...d, events: mapEvents(d.events, (ev) => (ev.googleId || ev.pending ? ev : { ...ev, pending: true })) }));
  }, [update]);

  const googleConnected = google.connected;
  useEffect(() => {
    if (!googleConnected || !onboarded) return undefined;
    syncGoogle();
    const timer = setInterval(syncGoogle, GOOGLE_SYNC_MS);
    const onFocus = () => { if (document.visibilityState === "visible") syncGoogle(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [googleConnected, onboarded, syncGoogle]);

  // Push local changes shortly after they happen.
  const hasGoogleWork = useMemo(
    () => data.googleSync.deletes.length > 0 || Object.values(data.events).some((list) => list.some(needsPush)),
    [data.events, data.googleSync.deletes]
  );
  useEffect(() => {
    if (!googleConnected || !hasGoogleWork) return undefined;
    const timer = setTimeout(syncGoogle, GOOGLE_PUSH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [googleConnected, hasGoogleWork, data.events, syncGoogle]);

  /* ── Backup ── */

  const exportData = useCallback(() => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = backupFileName();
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

  // Old one-time imports (e.g. a ManageBac export) that never refresh.
  const importedSummary = useMemo(() => findImported(data), [data]);
  const removeImported = useCallback(() => {
    update((d) => withoutImported(d));
  }, [update]);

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
    saveFailed,
    focusMode,
    setFocusMode,
    updateProfile, completeOnboarding, setPref,
    addTask, updateTask, deleteTask, toggleTaskDone,
    addEvent, updateEvent, deleteEvent,
    addClass, updateClass, deleteClass,
    addTodo, toggleTodo, updateTodo, deleteTodo, reorderTodos,
    addNote, deleteNote, updateNote,
    createNote, updateNoteContent, deleteNoteToTrash, hardDeleteNote, restoreNote, togglePinNote,
    connectCalendar, syncCalendar, syncAll, removeCalendar, patchCalendar,
    exportData, importData, eraseAll, importedSummary, removeImported,
    google, connectGoogle, disconnectGoogle, cancelGoogleConnect, syncGoogle, copyExistingToGoogle, unlinkedCount, refreshGoogleStatus,
  }), [data, tasks, noteHelpers, syncCache, syncing, saveFailed, focusMode,
      updateProfile, completeOnboarding, setPref,
      addTask, updateTask, deleteTask, toggleTaskDone,
      addEvent, updateEvent, deleteEvent,
      addClass, updateClass, deleteClass,
      addTodo, toggleTodo, updateTodo, deleteTodo, reorderTodos,
      addNote, deleteNote, updateNote,
      createNote, updateNoteContent, deleteNoteToTrash, hardDeleteNote, restoreNote, togglePinNote,
      connectCalendar, syncCalendar, syncAll, removeCalendar, patchCalendar,
      exportData, importData, eraseAll, importedSummary, removeImported,
      google, connectGoogle, disconnectGoogle, cancelGoogleConnect, syncGoogle, copyExistingToGoogle, unlinkedCount, refreshGoogleStatus]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
