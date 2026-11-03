import { test } from "node:test";
import assert from "node:assert/strict";
import { backupFileName } from "../src/utils/backup.js";

test("a morning backup east of UTC is named with today's date, not yesterday's", () => {
  process.env.TZ = "Asia/Taipei";
  const morning = new Date("2026-11-03T07:30:00+08:00"); // still Nov 2 in UTC
  assert.equal(backupFileName(morning), "calendash-backup-2026-11-03.json");
});

test("an evening backup west of UTC is named with today's date, not tomorrow's", () => {
  process.env.TZ = "America/New_York";
  const evening = new Date("2026-11-03T20:30:00-05:00"); // already Nov 4 in UTC
  assert.equal(backupFileName(evening), "calendash-backup-2026-11-03.json");
});
