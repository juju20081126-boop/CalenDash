import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const dir = new URL("../src/components/", import.meta.url);

test("no screen says your data lives in a browser (the desktop app has none)", () => {
  const hits = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".jsx"))) {
    fs.readFileSync(new URL(file, dir), "utf8").split("\n").forEach((line, i) => {
      if (/\b(stored|saved|kept)\b[^."]*\b(in|on) (this|your) browser/i.test(line)) hits.push(`${file}:${i + 1}: ${line.trim()}`);
    });
  }
  assert.deepEqual(hits, []);
});
