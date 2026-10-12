process.env.TZ = "UTC";

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseIcs, normalizeFeedUrl } from "../src/utils/ics.js";

const FEED = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Google Inc//Google Calendar 70.9054//EN
X-WR-CALNAME:School
BEGIN:VTIMEZONE
TZID:America/New_York
BEGIN:DAYLIGHT
TZOFFSETFROM:-0500
TZOFFSETTO:-0400
TZNAME:EDT
DTSTART:19700308T020000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU
END:DAYLIGHT
BEGIN:STANDARD
TZOFFSETFROM:-0400
TZOFFSETTO:-0500
TZNAME:EST
DTSTART:19701101T020000
RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU
END:STANDARD
END:VTIMEZONE
BEGIN:VEVENT
UID:weekly-1
SUMMARY:Chem Lab
DTSTART;TZID=America/New_York:20261005T090000
DTEND;TZID=America/New_York:20261005T103000
RRULE:FREQ=WEEKLY;COUNT=4
EXDATE;TZID=America/New_York:20261012T090000
END:VEVENT
BEGIN:VEVENT
UID:weekly-1
RECURRENCE-ID;TZID=America/New_York:20261019T090000
SUMMARY:Chem Lab (moved)
DTSTART;TZID=America/New_York:20261019T130000
DTEND;TZID=America/New_York:20261019T143000
END:VEVENT
BEGIN:VEVENT
UID:allday-1
SUMMARY:Fall Break
DTSTART;VALUE=DATE:20261021
DTEND;VALUE=DATE:20261024
END:VEVENT
BEGIN:VEVENT
UID:utc-1
SUMMARY:Club Meeting
DTSTART:20261007T200000Z
DTEND:20261007T210000Z
LOCATION:Room 204
END:VEVENT
BEGIN:VEVENT
UID:cancelled-1
SUMMARY:Cancelled Thing
STATUS:CANCELLED
DTSTART:20261008T200000Z
DTEND:20261008T210000Z
END:VEVENT
BEGIN:VEVENT
UID:old-1
SUMMARY:Last Year
DTSTART:20251008T200000Z
DTEND:20251008T210000Z
END:VEVENT
END:VCALENDAR`;

const window = { from: new Date("2026-10-01T00:00:00Z"), to: new Date("2026-12-31T00:00:00Z") };

test("reads the calendar name", () => {
  assert.equal(parseIcs(FEED, window).name, "School");
});

test("expands weekly recurrence, honouring EXDATE and moved instances", () => {
  const labs = parseIcs(FEED, window).events.filter((e) => e.uid === "weekly-1");
  assert.deepEqual(
    labs.map((e) => [e.title, e.start]),
    [
      // 09:00 EDT = 13:00 UTC
      ["Chem Lab", "2026-10-05T13:00:00.000Z"],
      // Oct 12 removed by EXDATE; Oct 19 moved to 13:00 EDT = 17:00 UTC
      ["Chem Lab (moved)", "2026-10-19T17:00:00.000Z"],
      ["Chem Lab", "2026-10-26T13:00:00.000Z"],
    ]
  );
  assert.ok(labs.every((e) => e.recurring));
});

test("keeps all-day events as plain dates with an exclusive end", () => {
  const brk = parseIcs(FEED, window).events.find((e) => e.uid === "allday-1");
  assert.equal(brk.allDay, true);
  assert.equal(brk.start, "2026-10-21");
  assert.equal(brk.end, "2026-10-24");
});

test("keeps location, drops cancelled and out-of-window events", () => {
  const { events } = parseIcs(FEED, window);
  assert.equal(events.find((e) => e.uid === "utc-1").location, "Room 204");
  assert.equal(events.some((e) => e.uid === "cancelled-1"), false);
  assert.equal(events.some((e) => e.uid === "old-1"), false);
});

test("rejects things that are not calendars", () => {
  assert.throws(() => parseIcs("<html>Sign in</html>", window), /calendar file/);
});

test("turns webcal links into https", () => {
  assert.equal(normalizeFeedUrl(" webcal://p01-caldav.icloud.com/x.ics "), "https://p01-caldav.icloud.com/x.ics");
  assert.equal(normalizeFeedUrl("https://calendar.google.com/a.ics"), "https://calendar.google.com/a.ics");
});
