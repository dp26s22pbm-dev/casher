import { test } from "node:test";
import assert from "node:assert/strict";
import { nextTrackIndex } from "./next-track";

test("never repeats the current song and stays in range", () => {
  for (const count of [2, 3, 5]) {
    for (let current = 0; current < count; current++) {
      for (let i = 0; i < 200; i++) {
        const n = nextTrackIndex(current, count);
        assert.ok(Number.isInteger(n) && n >= 0 && n < count);
        assert.notEqual(n, current);
      }
    }
  }
});

test("every other song can be picked", () => {
  assert.equal(nextTrackIndex(1, 3, () => 0), 0);
  assert.equal(nextTrackIndex(1, 3, () => 0.999999), 2);
  assert.equal(nextTrackIndex(0, 3, () => 0), 1);
  assert.equal(nextTrackIndex(2, 3, () => 0.999999), 1);
});

test("a single song just repeats", () => {
  assert.equal(nextTrackIndex(0, 1), 0);
  assert.equal(nextTrackIndex(0, 0), 0);
});
