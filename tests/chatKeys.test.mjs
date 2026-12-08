import { test } from "node:test";
import assert from "node:assert/strict";
import { isSendKey } from "../src/utils/chatKeys.js";

test("Enter sends, Shift+Enter makes a new line, and Enter while typing with an input method doesn't send", () => {
  assert.equal(isSendKey({ key: "Enter", shiftKey: false, isComposing: false }), true);
  assert.equal(isSendKey({ key: "Enter", shiftKey: true, isComposing: false }), false);
  assert.equal(isSendKey({ key: "Enter", shiftKey: false, isComposing: true }), false);
  assert.equal(isSendKey({ key: "a", shiftKey: false, isComposing: false }), false);
});
