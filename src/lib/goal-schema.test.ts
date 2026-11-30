import { test } from "node:test";
import assert from "node:assert/strict";
import { goalSchema, MIN_PENALTY_DOLLARS } from "./goal-schema";

const base = { title: "Run", charityId: "eff", deadline: "2099-01-01T00:00:00Z" };

test("penalty below the minimum is rejected with a readable message", () => {
  for (const bad of [1, 4, 4.99, 0, -5]) {
    const r = goalSchema.safeParse({ ...base, penaltyDollars: bad });
    assert.equal(r.success, false, `expected ${bad} to be rejected`);
    if (!r.success) assert.match(r.error.issues[0].message, /minimum penalty is \$5/);
  }
});

test("minimum and maximum penalties are accepted, above the maximum is not", () => {
  assert.equal(goalSchema.safeParse({ ...base, penaltyDollars: MIN_PENALTY_DOLLARS }).success, true);
  assert.equal(goalSchema.safeParse({ ...base, penaltyDollars: "5" }).success, true); // form sends a string
  assert.equal(goalSchema.safeParse({ ...base, penaltyDollars: 500 }).success, true);
  assert.equal(goalSchema.safeParse({ ...base, penaltyDollars: 501 }).success, false);
});
