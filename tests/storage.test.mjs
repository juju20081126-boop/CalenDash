import { test } from "node:test";
import assert from "node:assert/strict";
import { persist } from "../src/utils/storage.js";

/** A stand-in for localStorage that holds at most `limit` characters, like a browser's quota. */
function fakeStorage(limit, initial = {}) {
  const items = new Map(Object.entries(initial));
  const used = () => [...items].reduce((n, [k, v]) => n + k.length + v.length, 0);
  return {
    getItem: (k) => (items.has(k) ? items.get(k) : null),
    removeItem: (k) => { items.delete(k); },
    setItem(k, v) {
      const before = items.get(k);
      items.set(k, String(v));
      if (used() > limit) {
        if (before === undefined) items.delete(k);
        else items.set(k, before);
        const err = new Error("The quota has been exceeded.");
        err.name = "QuotaExceededError";
        throw err;
      }
    },
  };
}

test("planner data still saves when the calendar cache has filled storage", () => {
  const storage = fakeStorage(200, { "calendash-sync": "x".repeat(150) });
  const data = { tasks: ["Lab report"], notes: ["n".repeat(60)] };
  assert.equal(persist("calendash-data", data, { canDrop: ["calendash-sync"], storage }), true);
  assert.deepEqual(JSON.parse(storage.getItem("calendash-data")), data);
  assert.equal(storage.getItem("calendash-sync"), null, "the cache is fetched again on the next sync, so it makes room");
});

test("a save that still doesn't fit is reported, not swallowed", () => {
  const storage = fakeStorage(50);
  assert.equal(persist("calendash-data", { notes: ["n".repeat(100)] }, { canDrop: ["calendash-sync"], storage }), false);
  assert.equal(storage.getItem("calendash-data"), null);
});

test("an ordinary save reports success and leaves other keys alone", () => {
  const storage = fakeStorage(1000, { "calendash-sync": "{}" });
  assert.equal(persist("calendash-data", { tasks: [] }, { canDrop: ["calendash-sync"], storage }), true);
  assert.equal(storage.getItem("calendash-sync"), "{}");
});

test("storage that can't be used at all is reported, and the cache is kept", () => {
  const storage = fakeStorage(1000, { "calendash-sync": "{}" });
  storage.setItem = () => {
    const err = new Error("The operation is insecure.");
    err.name = "SecurityError";
    throw err;
  };
  assert.equal(persist("calendash-data", { tasks: [] }, { canDrop: ["calendash-sync"], storage }), false);
  assert.equal(storage.getItem("calendash-sync"), "{}");
});
