import { test } from "node:test";
import assert from "node:assert/strict";
import { isNewerVersion, TERMS_VERSION } from "../src/utils/version.js";

test("TERMS_VERSION is set to 2026-10-15", () => {
  assert.equal(TERMS_VERSION, "2026-10-15");
});

test("isNewerVersion correctly compares semantic versions with optional v prefix", () => {
  assert.equal(isNewerVersion("v2.0.0", "1.0.0"), true);
  assert.equal(isNewerVersion("2.0.0", "1.0.0"), true);
  assert.equal(isNewerVersion("v1.1.0", "1.0.0"), true);
  assert.equal(isNewerVersion("1.0.1", "1.0.0"), true);
  assert.equal(isNewerVersion("v1.0.0", "1.0.0"), false);
  assert.equal(isNewerVersion("1.0.0", "1.0.0"), false);
  assert.equal(isNewerVersion("v0.9.9", "1.0.0"), false);
  assert.equal(isNewerVersion("0.9.9", "1.0.0"), false);
  assert.equal(isNewerVersion(null, "1.0.0"), false);
  assert.equal(isNewerVersion("v2.0.0", null), false);
  assert.equal(isNewerVersion("", "1.0.0"), false);
});
