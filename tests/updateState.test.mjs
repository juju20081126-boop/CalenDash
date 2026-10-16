import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CHECK_ERROR, DOWNLOAD_ERROR, IDLE, UNSUPPORTED,
  nextState, canCheck, canDownload, canInstall, feedOverride,
} from "../electron/updateState.js";

const run = (events, start = IDLE) => events.reduce(nextState, start);

test("a check that finds a new version becomes 'available' with that version", () => {
  assert.deepEqual(run([{ type: "checking" }, { type: "available", version: "2.1.0" }]), { status: "available", version: "2.1.0" });
});

test("a check that finds nothing becomes 'up-to-date'", () => {
  assert.deepEqual(run([{ type: "checking" }, { type: "not-available" }]), { status: "up-to-date" });
});

test("download goes from 0% through progress to ready", () => {
  const s = run([
    { type: "available", version: "2.1.0" },
    { type: "download-start" },
    { type: "progress", percent: 12.7 },
    { type: "progress", percent: 64.2 },
  ]);
  assert.deepEqual(s, { status: "downloading", version: "2.1.0", percent: 64 });
  assert.deepEqual(nextState(s, { type: "downloaded", version: "2.1.0" }), { status: "ready", version: "2.1.0" });
});

test("progress never goes backwards and ignores junk values", () => {
  const s = run([{ type: "available", version: "2.1.0" }, { type: "download-start" }, { type: "progress", percent: 50 }]);
  assert.equal(nextState(s, { type: "progress", percent: 30 }).percent, 50);
  assert.equal(nextState(s, { type: "progress", percent: Number.NaN }).percent, 50);
  assert.equal(nextState(s, { type: "progress" }).percent, 50);
  assert.equal(nextState(s, { type: "progress", percent: 140 }).percent, 100);
});

test("a late progress event after 'downloaded' keeps it ready", () => {
  const ready = { status: "ready", version: "2.1.0" };
  assert.deepEqual(nextState(ready, { type: "progress", percent: 99 }), ready);
});

test("a check during a download or after it keeps the download state", () => {
  const downloading = { status: "downloading", version: "2.1.0", percent: 40 };
  const ready = { status: "ready", version: "2.1.0" };
  for (const s of [downloading, ready]) {
    assert.deepEqual(nextState(s, { type: "checking" }), s);
    assert.deepEqual(nextState(s, { type: "available", version: "2.2.0" }), s);
    assert.deepEqual(nextState(s, { type: "not-available" }), s);
    assert.equal(canCheck(s), false);
  }
});

test("a failed check is a check error with the plain-English message", () => {
  assert.deepEqual(run([{ type: "checking" }, { type: "error" }]), { status: "error", during: "check", message: CHECK_ERROR });
});

test("a failed download keeps its version so Try again can download it", () => {
  const s = run([{ type: "available", version: "2.1.0" }, { type: "download-start" }, { type: "error" }]);
  assert.deepEqual(s, { status: "error", during: "download", version: "2.1.0", message: DOWNLOAD_ERROR });
  assert.equal(canDownload(s), true);
});

test("the same failure reported twice stays a download error", () => {
  const s = run([{ type: "available", version: "2.1.0" }, { type: "download-start" }, { type: "error" }, { type: "error" }]);
  assert.equal(s.during, "download");
  assert.equal(s.version, "2.1.0");
});

test("an error after the download finished keeps it ready", () => {
  const ready = { status: "ready", version: "2.1.0" };
  assert.deepEqual(nextState(ready, { type: "error" }), ready);
});

test("download is allowed only when available or after a failed download", () => {
  assert.equal(canDownload({ status: "available", version: "2.1.0" }), true);
  assert.equal(canDownload({ status: "downloading", version: "2.1.0", percent: 3 }), false);
  assert.equal(canDownload({ status: "ready", version: "2.1.0" }), false);
  assert.equal(canDownload({ status: "error", during: "check", message: CHECK_ERROR }), false);
  assert.equal(canDownload(IDLE), false);
});

test("download-start without a known version changes nothing", () => {
  assert.deepEqual(nextState(IDLE, { type: "download-start" }), IDLE);
});

test("checking is allowed from idle, up-to-date, available and errors, never while checking or unsupported", () => {
  assert.equal(canCheck(IDLE), true);
  assert.equal(canCheck({ status: "up-to-date" }), true);
  assert.equal(canCheck({ status: "available", version: "2.1.0" }), true);
  assert.equal(canCheck({ status: "error", during: "check", message: CHECK_ERROR }), true);
  assert.equal(canCheck({ status: "checking" }), false);
  assert.equal(canCheck(UNSUPPORTED), false);
});

test("unsupported never changes", () => {
  assert.deepEqual(run([{ type: "checking" }, { type: "available", version: "9.9.9" }], UNSUPPORTED), UNSUPPORTED);
});

test("feedOverride accepts only localhost and 127.0.0.1 over http(s)", () => {
  assert.equal(feedOverride("http://127.0.0.1:47400/"), "http://127.0.0.1:47400/");
  assert.equal(feedOverride("http://localhost:47400/feed/"), "http://localhost:47400/feed/");
  assert.equal(feedOverride("https://localhost/"), "https://localhost/");
});

test("feedOverride rejects lookalikes, credentials, other protocols and junk", () => {
  for (const bad of [
    undefined, "", "not a url", "file:///C:/feed/", "ftp://127.0.0.1/",
    "http://127.0.0.1.evil.com/", "http://localhost.evil.com/", "http://evil.com#@127.0.0.1/",
    "http://user@127.0.0.1/", "http://user:pw@localhost/", "http://[::1]/", "https://github.com/",
  ]) {
    assert.equal(feedOverride(bad), null, `should reject ${bad}`);
  }
});

test("restart is allowed once: ready becomes installing and a second click changes nothing", () => {
  const ready = { status: "ready", version: "2.1.0" };
  assert.equal(canInstall(ready), true);
  const installing = nextState(ready, { type: "install" });
  assert.deepEqual(installing, { status: "installing", version: "2.1.0" });
  assert.equal(canInstall(installing), false);
  assert.deepEqual(nextState(installing, { type: "install" }), installing);
});

test("nothing moves an installing app back", () => {
  const installing = { status: "installing", version: "2.1.0" };
  for (const event of [
    { type: "checking" }, { type: "available", version: "2.2.0" }, { type: "not-available" },
    { type: "download-start" }, { type: "progress", percent: 10 }, { type: "downloaded", version: "2.1.0" }, { type: "error" },
  ]) {
    assert.deepEqual(nextState(installing, event), installing, `after ${event.type}`);
  }
  assert.equal(canCheck(installing), false);
  assert.equal(canDownload(installing), false);
});

test("install is ignored unless the update is ready", () => {
  const available = { status: "available", version: "2.1.0" };
  assert.equal(canInstall(available), false);
  assert.deepEqual(nextState(available, { type: "install" }), available);
});
