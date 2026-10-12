/**
 * Parses an iCalendar (.ics) feed into a flat list of event occurrences.
 *
 * Google Calendar, Outlook and Apple Calendar all publish a private ".ics"
 * address for each calendar. Recurring events (RRULE), cancelled instances
 * (EXDATE), moved instances (RECURRENCE-ID) and time zones (VTIMEZONE) are
 * handled by ical.js; this module only expands them inside a date window and
 * flattens the result into plain objects that are cheap to store.
 */
import ICAL from "ical.js";

const MAX_OCCURRENCES_PER_EVENT = 1500;
const MAX_ITERATIONS_PER_EVENT = 20000;
const MAX_DESCRIPTION = 500;

function pad(n) {
  return String(n).padStart(2, "0");
}

/** ICAL.Time (date-only) -> "yyyy-MM-dd" without any time zone conversion. */
function dateOnly(time) {
  return `${time.year}-${pad(time.month)}-${pad(time.day)}`;
}

function isCancelled(component) {
  const status = component.getFirstPropertyValue("status");
  return typeof status === "string" && status.toUpperCase() === "CANCELLED";
}

function cleanText(value, max) {
  if (value == null) return "";
  const text = String(value).replace(/\r\n/g, "\n").trim();
  return max && text.length > max ? `${text.slice(0, max)}…` : text;
}

function toOccurrence(event, startTime, endTime, recurring) {
  const allDay = startTime.isDate;
  let start;
  let end;
  if (allDay) {
    start = dateOnly(startTime);
    let endDate = endTime && endTime.compare(startTime) > 0 ? endTime : null;
    if (!endDate) {
      endDate = startTime.clone();
      endDate.day += 1;
      endDate.normalize();
    }
    end = dateOnly(endDate);
  } else {
    const s = startTime.toJSDate();
    const e = endTime ? endTime.toJSDate() : s;
    start = s.toISOString();
    end = (e > s ? e : s).toISOString();
  }
  return {
    uid: event.uid || "",
    title: cleanText(event.summary) || "(No title)",
    allDay,
    start,
    end,
    location: cleanText(event.location, 200),
    description: cleanText(event.description, MAX_DESCRIPTION),
    recurring,
  };
}

function overlaps(occ, from, to) {
  const s = occ.allDay ? new Date(`${occ.start}T00:00:00`) : new Date(occ.start);
  const e = occ.allDay ? new Date(`${occ.end}T00:00:00`) : new Date(occ.end);
  return s <= to && e >= from;
}

/**
 * @param {string} text   Raw .ics file contents.
 * @param {{from: Date, to: Date}} window  Only occurrences touching this range are returned.
 * @returns {{name: string|null, events: Array}}
 */
export function parseIcs(text, { from, to }) {
  if (typeof text !== "string" || !text.includes("BEGIN:VCALENDAR")) {
    throw new Error("That link didn't return a calendar file (.ics).");
  }

  const root = new ICAL.Component(ICAL.parse(text));
  const name = root.getFirstPropertyValue("x-wr-calname") || null;

  for (const tz of root.getAllSubcomponents("vtimezone")) {
    try {
      ICAL.TimezoneService.register(tz);
    } catch {
      // A malformed time zone should not sink the whole feed; events in it
      // fall back to floating (local) time.
    }
  }

  const masters = new Map();
  const exceptions = [];
  for (const vevent of root.getAllSubcomponents("vevent")) {
    if (vevent.hasProperty("recurrence-id")) exceptions.push(vevent);
    else masters.set(vevent.getFirstPropertyValue("uid") || Symbol("no-uid"), vevent);
  }

  const events = new Map();
  for (const [uid, vevent] of masters) events.set(uid, new ICAL.Event(vevent));

  const standalone = [];
  for (const vevent of exceptions) {
    const master = events.get(vevent.getFirstPropertyValue("uid"));
    if (master) master.relateException(vevent);
    else standalone.push(new ICAL.Event(vevent));
  }

  const out = [];

  const pushSingle = (event) => {
    if (isCancelled(event.component) || !event.startDate) return;
    const occ = toOccurrence(event, event.startDate, event.endDate, false);
    if (overlaps(occ, from, to)) out.push(occ);
  };

  for (const event of events.values()) {
    if (!event.startDate) continue;
    if (!event.isRecurring()) {
      pushSingle(event);
      continue;
    }
    if (isCancelled(event.component)) continue;

    const iterator = event.iterator();
    let next;
    let found = 0;
    let steps = 0;
    while ((next = iterator.next()) && found < MAX_OCCURRENCES_PER_EVENT && steps < MAX_ITERATIONS_PER_EVENT) {
      steps++;
      if (next.toJSDate() > to) break;
      const details = event.getOccurrenceDetails(next);
      if (isCancelled(details.item.component)) continue;
      const occ = toOccurrence(details.item, details.startDate, details.endDate, true);
      if (!overlaps(occ, from, to)) continue;
      out.push(occ);
      found++;
    }
  }

  for (const event of standalone) pushSingle(event);

  out.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  return { name, events: out };
}

/** webcal:// links are plain https under the hood. */
export function normalizeFeedUrl(raw) {
  const value = (raw || "").trim();
  if (!value) return "";
  if (/^webcals?:\/\//i.test(value)) return value.replace(/^webcals?:\/\//i, "https://");
  return value;
}
