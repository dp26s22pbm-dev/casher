import { test } from "node:test";
import assert from "node:assert/strict";
import { reusableStripeCustomerId } from "./payments";

test("only real Stripe customer ids are reused", () => {
  assert.equal(reusableStripeCustomerId("cus_Abc123"), "cus_Abc123");
  assert.equal(reusableStripeCustomerId("mock_cus_1700000000000"), null);
  assert.equal(reusableStripeCustomerId("mock_cus"), null);
  assert.equal(reusableStripeCustomerId(null), null);
  assert.equal(reusableStripeCustomerId(undefined), null);
  assert.equal(reusableStripeCustomerId(""), null);
});
