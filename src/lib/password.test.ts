import { test } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "./password";

test("password hash round trip", async () => {
  const h = await hashPassword("correct horse");
  assert.ok(await verifyPassword("correct horse", h));
  assert.equal(await verifyPassword("wrong", h), false);
  assert.notEqual(h, await hashPassword("correct horse")); // salted
  assert.equal(await verifyPassword("x", "garbage"), false);
});
