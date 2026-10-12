/**
 * Two-way sync between CalenDash's local events and the user's primary Google
 * Calendar. Pure functions only; the network side lives in server/google.js
 * and the scheduling in the data store.
 *
 * Local events keep the shape the AI assistant uses ({ title, time, duration,
 * color }) plus a few sync fields:
 *   uid        stable local id (indices shift as events move between days)
 *   googleId   the linked Google event id
 *   gUpdated   Google's `updated` timestamp from the last time we saw it
 *   pending    created or edited while connected, not yet sent to Google.
 *              Events never get this flag on their own if they existed before
 *              Google was connected, so old data is never pushed by surprise.
 *   rev        local edit counter, so an edit made mid-push isn't lost
 *   endDate    exclusive end for multi-day all-day events
 */
import { addDays, differenceInCalendarDays, format } from "date-fns";
import { formatMinutes, minutesOfDay, parseTimeString } from "./time.js";

export const SYNC_PAST_DAYS = 60;
export const SYNC_FUTURE_DAYS = 365;

// Google Calendar's fixed event colors (colorId -> hex).
export const GOOGLE_COLORS = {
  1: "#7986cb", 2: "#33b679", 3: "#8e24aa", 4: "#e67c73", 5: "#f6bf26", 6: "#f4511e",
  7: "#039be5", 8: "#616161", 9: "#3f51b5", 10: "#0b8043", 11: "#d50000",
};
export const GOOGLE_DEFAULT_COLOR = "#039be5";

function rgb(hex) {
  const h = String(hex).replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Closest Google colorId for any hex color. */
export function nearestGoogleColor(hex) {
  if (!/^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(String(hex || ""))) return undefined;
  const [r, g, b] = rgb(hex);
  let best;
  let bestD = Infinity;
  for (const [id, h] of Object.entries(GOOGLE_COLORS)) {
    const [r2, g2, b2] = rgb(h);
    const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2;
    if (d < bestD) { bestD = d; best = id; }
  }
  return best;
}

export function syncWindow(now = new Date()) {
  const from = addDays(now, -SYNC_PAST_DAYS);
  const to = addDays(now, SYNC_FUTURE_DAYS);
  return {
    from, to,
    fromKey: format(from, "yyyy-MM-dd"),
    toKey: format(to, "yyyy-MM-dd"),
  };
}

/** Does this local event need sending to Google? */
export function needsPush(ev) {
  return !!ev.pending;
}

/** Local event (on dateKey) -> Google event resource. */
export function toGoogle(ev, dateKey, timeZone) {
  const body = {
    summary: ev.title || "(No title)",
    description: ev.notes || "",
    location: ev.location || "",
  };
  const start = parseTimeString(ev.time);
  if (start == null) {
    const end = ev.endDate && ev.endDate > dateKey
      ? ev.endDate
      : format(addDays(new Date(`${dateKey}T00:00:00`), 1), "yyyy-MM-dd");
    body.start = { date: dateKey };
    body.end = { date: end };
  } else {
    const s = new Date(`${dateKey}T00:00:00`);
    s.setMinutes(start);
    const e = new Date(s.getTime() + (Number(ev.duration) > 0 ? Number(ev.duration) : 60) * 60000);
    body.start = { dateTime: format(s, "yyyy-MM-dd'T'HH:mm:ssXXX"), timeZone };
    body.end = { dateTime: format(e, "yyyy-MM-dd'T'HH:mm:ssXXX"), timeZone };
  }
  const colorId = nearestGoogleColor(ev.color);
  if (colorId) body.colorId = colorId;
  return body;
}

/** Google event resource -> { dateKey, event } in local shape (no uid). */
export function fromGoogle(item) {
  const base = {
    title: item.summary || "(No title)",
    color: item.colorId ? GOOGLE_COLORS[item.colorId] || GOOGLE_DEFAULT_COLOR : GOOGLE_DEFAULT_COLOR,
    googleId: item.id,
    gUpdated: item.updated,
  };
  if (item.description) base.notes = String(item.description).slice(0, 2000);
  if (item.location) base.location = String(item.location).slice(0, 300);

  if (item.start?.date) {
    const dateKey = item.start.date;
    const endKey = item.end?.date;
    const days = endKey ? differenceInCalendarDays(new Date(`${endKey}T00:00:00`), new Date(`${dateKey}T00:00:00`)) : 1;
    return { dateKey, event: { ...base, time: "All day", ...(days > 1 ? { endDate: endKey } : {}) } };
  }
  const s = new Date(item.start?.dateTime);
  const e = new Date(item.end?.dateTime || item.start?.dateTime);
  const duration = Math.max(1, Math.round((e - s) / 60000));
  return {
    dateKey: format(s, "yyyy-MM-dd"),
    event: { ...base, time: formatMinutes(minutesOfDay(s)), duration },
  };
}

function push(map, dateKey, ev) {
  (map[dateKey] ||= []).push(ev);
}

/**
 * Merge a fresh list of Google events (everything Google has inside the sync
 * window) into the local events map.
 *  - New in Google                  -> added locally
 *  - Changed in Google (`updated`)  -> local copy replaced, unless it has an
 *                                      unsent local edit (that edit wins and
 *                                      is pushed next)
 *  - Linked locally, gone in Google -> removed locally (only inside the window,
 *                                      and only if there's no unsent edit)
 *  - Local-only events              -> untouched
 * Returns { events, changed }.
 */
export function reconcile(eventsMap, items, { fromKey, toKey }, makeUid) {
  const remote = new Map();
  for (const it of items || []) if (it && it.id && it.status !== "cancelled") remote.set(it.id, it);

  const out = {};
  const seen = new Set();
  let changed = false;

  for (const [dateKey, list] of Object.entries(eventsMap || {})) {
    for (const ev of list || []) {
      if (!ev.googleId) { push(out, dateKey, ev); continue; }
      if (seen.has(ev.googleId)) { changed = true; continue; } // duplicate link: keep one
      const item = remote.get(ev.googleId);
      if (!item) {
        const inWindow = dateKey >= fromKey && dateKey <= toKey;
        if (inWindow && !ev.pending) { changed = true; continue; } // deleted in Google
        push(out, dateKey, ev);
        continue;
      }
      seen.add(ev.googleId);
      if (ev.pending || item.updated === ev.gUpdated) { push(out, dateKey, ev); continue; }
      const mapped = fromGoogle(item);
      const merged = { ...mapped.event, uid: ev.uid };
      // Keep the exact local color if Google still has the color we sent.
      if (ev.color && nearestGoogleColor(ev.color) === (item.colorId ? String(item.colorId) : undefined)) {
        merged.color = ev.color;
      }
      push(out, mapped.dateKey, merged);
      changed = true;
    }
  }

  for (const item of remote.values()) {
    if (seen.has(item.id)) continue;
    const mapped = fromGoogle(item);
    push(out, mapped.dateKey, { ...mapped.event, uid: makeUid() });
    changed = true;
  }

  return { events: out, changed };
}

/** Find a local event by uid. */
export function findByUid(eventsMap, uid) {
  for (const [dateKey, list] of Object.entries(eventsMap || {})) {
    const index = (list || []).findIndex((e) => e.uid === uid);
    if (index !== -1) return { dateKey, index, event: list[index] };
  }
  return null;
}
