/**
 * Time helpers. Local events store their start as a display string such as
 * "8:50 AM" (that shape is shared with the AI assistant), so everything that
 * draws on a time grid converts to "minutes since midnight" first.
 */

/** "8:50 AM" | "14:30" | "All day" -> minutes since midnight, or null. */
export function parseTimeString(value) {
  if (!value || typeof value !== "string") return null;
  const m = value.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] || 0);
  const meridiem = m[3]?.toLowerCase();
  if (min > 59) return null;
  if (meridiem) {
    if (h < 1 || h > 12) return null;
    if (meridiem === "pm" && h !== 12) h += 12;
    if (meridiem === "am" && h === 12) h = 0;
  } else if (h > 23) {
    return null;
  }
  return h * 60 + min;
}

/** 530 -> "8:50 AM" */
export function formatMinutes(total) {
  const clamped = ((Math.round(total) % 1440) + 1440) % 1440;
  const h24 = Math.floor(clamped / 60);
  const min = clamped % 60;
  const meridiem = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(min).padStart(2, "0")} ${meridiem}`;
}

/** 530 -> "08:50" (value for <input type="time">) */
export function toTimeInput(total) {
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** "08:50" -> 530 */
export function fromTimeInput(value) {
  return parseTimeString(value);
}

/** 90 -> "1h 30m", 45 -> "45m", 120 -> "2h" */
export function formatDuration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}

/** Date -> minutes since local midnight. */
export function minutesOfDay(date) {
  return date.getHours() * 60 + date.getMinutes();
}
