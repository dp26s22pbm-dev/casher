import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DOOR_VARIANTS,
  MAX_WAIT_MS,
  MIN_WAIT_MS,
  REGISTER_MAX_GAP_MS,
  REGISTER_MIN_GAP_MS,
  WALK_MAX_GAP_MS,
  WALK_MIN_GAP_MS,
  nextDoorVariant,
  nextEvent,
  nextWait,
  registerGap,
  walkGap,
  type SfxEvent,
} from "./sfx-schedule";

/** A deterministic random source that cycles through the given values. */
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

test("waits stay inside the configured range", () => {
  assert.equal(nextWait(() => 0), MIN_WAIT_MS);
  assert.equal(nextWait(() => 0.999999), MAX_WAIT_MS);
  for (let i = 0; i < 200; i++) {
    const w = nextWait();
    assert.ok(w >= MIN_WAIT_MS && w <= MAX_WAIT_MS);
  }
});

test("register and walk gaps stay inside their ranges", () => {
  assert.equal(registerGap(() => 0), REGISTER_MIN_GAP_MS);
  assert.equal(registerGap(() => 0.999999), REGISTER_MAX_GAP_MS);
  assert.equal(walkGap(() => 0), WALK_MIN_GAP_MS);
  assert.equal(walkGap(() => 0.999999), WALK_MAX_GAP_MS);
});

test("an event never repeats the one before it", () => {
  const events: SfxEvent[] = ["door", "register", "door-then-register"];
  for (const last of events) {
    for (let i = 0; i < 300; i++) assert.notEqual(nextEvent(last), last);
  }
});

test("every event can be picked", () => {
  assert.equal(nextEvent(null, () => 0), "door");
  assert.equal(nextEvent(null, () => 0.5), "register");
  assert.equal(nextEvent(null, () => 0.95), "door-then-register");
});

test("door variants are in range and never repeat", () => {
  for (let i = 0; i < 300; i++) {
    const v = nextDoorVariant(1);
    assert.ok(Number.isInteger(v) && v >= 0 && v < DOOR_VARIANTS);
    assert.notEqual(v, 1);
  }
  assert.ok(nextDoorVariant(null, seq(0.999999)) < DOOR_VARIANTS);
});
