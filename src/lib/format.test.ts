import { test } from "node:test";
import assert from "node:assert/strict";
import { formatClock } from "./format";

test("formatClock counts down as MM:SS and never goes negative", () => {
  assert.equal(formatClock(10 * 60 * 1000), "10:00");
  assert.equal(formatClock(8 * 60 * 1000 + 42_000), "08:42");
  assert.equal(formatClock(47_000), "00:47");
  assert.equal(formatClock(100), "00:01"); // rounds up, so 00:00 only appears at zero
  assert.equal(formatClock(0), "00:00");
  assert.equal(formatClock(-5000), "00:00");
});
