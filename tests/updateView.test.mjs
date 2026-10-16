import { test } from "node:test";
import assert from "node:assert/strict";
import { bannerView, statusView } from "../src/utils/updateView.js";

const CHECK_ERROR = "Couldn't check for updates. Check your internet connection and try again.";
const DOWNLOAD_ERROR = "The update didn't download. Try again.";

test("banner: available offers Update", () => {
  assert.deepEqual(bannerView({ status: "available", version: "2.1.0" }), {
    text: "CalenDash 2.1.0 is available", version: "2.1.0", action: "download", label: "Update",
  });
});

test("banner: downloading shows the progress, with no button", () => {
  assert.deepEqual(bannerView({ status: "downloading", version: "2.1.0", percent: 64 }), {
    text: "Downloading 2.1.0", version: "2.1.0", progress: 64,
  });
});

test("banner: ready offers Restart to update", () => {
  assert.deepEqual(bannerView({ status: "ready", version: "2.1.0" }), {
    text: "Ready to install", version: "2.1.0", action: "install", label: "Restart to update",
  });
});

test("banner: a failed download offers Try again", () => {
  assert.deepEqual(bannerView({ status: "error", during: "download", version: "2.1.0", message: DOWNLOAD_ERROR }), {
    text: DOWNLOAD_ERROR, version: "2.1.0", action: "download", label: "Try again",
  });
});

test("banner stays hidden for quiet states and check errors", () => {
  for (const s of [null, undefined, { status: "idle" }, { status: "checking" }, { status: "up-to-date" },
    { status: "unsupported" }, { status: "error", during: "check", message: CHECK_ERROR }]) {
    assert.equal(bannerView(s), null);
  }
});

test("settings status covers every state", () => {
  assert.deepEqual(statusView({ status: "idle" }), { text: "" });
  assert.deepEqual(statusView({ status: "checking" }), { text: "Checking for updates…" });
  assert.deepEqual(statusView({ status: "up-to-date" }), { text: "You're up to date." });
  assert.deepEqual(statusView({ status: "available", version: "2.1.0" }), { text: "CalenDash 2.1.0 is available.", action: "download", label: "Update" });
  assert.deepEqual(statusView({ status: "downloading", version: "2.1.0", percent: 30 }), { text: "Downloading 2.1.0… 30%", progress: 30 });
  assert.deepEqual(statusView({ status: "ready", version: "2.1.0" }), { text: "CalenDash 2.1.0 is ready to install.", action: "install", label: "Restart to update" });
  assert.deepEqual(statusView({ status: "error", during: "check", message: CHECK_ERROR }), { text: CHECK_ERROR });
  assert.deepEqual(statusView({ status: "error", during: "download", version: "2.1.0", message: DOWNLOAD_ERROR }), { text: DOWNLOAD_ERROR, action: "download", label: "Try again" });
  assert.deepEqual(statusView(null), { text: "" });
});

test("installing shows a restarting message with no button", () => {
  assert.deepEqual(bannerView({ status: "installing", version: "2.1.0" }), { text: "Restarting to install…", version: "2.1.0" });
  assert.deepEqual(statusView({ status: "installing", version: "2.1.0" }), { text: "Restarting to install CalenDash 2.1.0…" });
});
