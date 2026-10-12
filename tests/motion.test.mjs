import { test } from "node:test";
import assert from "node:assert/strict";
import { project, velocityFrom } from "../src/utils/motion.js";

test("projects a flick forward with scroll-like deceleration", () => {
  // Apple's formula: (v/1000) * d / (1 - d). 1000 px/s at 0.998 ≈ 499 px.
  assert.ok(Math.abs(project(1000) - 499) < 1);
  assert.ok(Math.abs(project(-1000) + 499) < 1);
  assert.equal(project(0), 0);
  // A snappier deceleration travels less far.
  assert.ok(project(1000, 0.99) < project(1000, 0.998));
});

test("measures release velocity over the last ~80ms", () => {
  const history = [
    { x: 0, t: 0 },
    { x: 10, t: 200 },  // old and slow: ignored
    { x: 20, t: 300 },
    { x: 60, t: 340 },
    { x: 100, t: 380 },
  ];
  // From t=300 to t=380: 80px in 80ms = 1000 px/s
  assert.equal(Math.round(velocityFrom(history)), 1000);
  assert.equal(velocityFrom([]), 0);
  assert.equal(velocityFrom([{ x: 5, t: 10 }]), 0);
});
