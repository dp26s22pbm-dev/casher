import { test } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import type { PaymentProvider, ChargeResult } from "./payments";
import { retryUnpaidPenalties, unpaidPenalties, settleOverdueGoals } from "./settle";
import { CONSENT_VERSION, hasCurrentConsent } from "./consent";

const db = new PrismaClient({ datasources: { db: { url: "file:./test.db" } } });
const past = (h: number) => new Date(Date.now() - h * 3600_000);

type Call = { paymentMethodId: string; amountCents: number; idempotencyKey: string };

/** A provider whose charges succeed or fail on demand, recording every call. */
function stub(outcome: () => ChargeResult) {
  const calls: Call[] = [];
  const p: PaymentProvider = {
    name: "mock",
    createSetup: async () => ({ customerId: "cus_x", clientSecret: null }),
    finalizeSetup: async () => { throw new Error("unused"); },
    charge: async (a) => {
      calls.push({ paymentMethodId: a.paymentMethodId, amountCents: a.amountCents, idempotencyKey: a.idempotencyKey });
      return outcome();
    },
  };
  return { p, calls };
}
const declines = () => stub(() => ({ ok: false, error: "Your card was declined." }));
const succeeds = () => stub(() => ({ ok: true, ref: "pi_ok" }));

async function userWithCard(card: boolean) {
  return db.user.create({
    data: {
      email: `r${Math.random()}@x.com`, passwordHash: "x",
      stripeCustomerId: card ? "cus_x" : null, paymentMethodId: card ? "pm_old" : null,
    },
  });
}

/** A missed goal whose penalty could not be collected. */
async function unpaidPenalty(userId: string, status: "failed" | "no_payment_method", cents = 500) {
  const goal = await db.goal.create({
    data: { userId, title: "Run", penaltyCents: cents, charityId: "eff", deadline: past(2), status: "missed", settledAt: new Date() },
  });
  return db.penalty.create({
    data: { goalId: goal.id, userId, amountCents: cents, charityId: "eff", status, errorMessage: status === "failed" ? "Your card was declined." : "No card on file" },
  });
}

const saved = (u: { id: string }, pm: string) => ({ id: u.id, stripeCustomerId: "cus_x", paymentMethodId: pm });

test("a failed penalty is charged to the new card and marked paid", async () => {
  const u = await userWithCard(true);
  const pen = await unpaidPenalty(u.id, "failed", 700);
  const { p, calls } = succeeds();
  const r = await retryUnpaidPenalties(db, p, saved(u, "pm_new"));
  assert.deepEqual(r, { paidCents: 700, failedCents: 0, error: null });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].amountCents, 700);
  assert.equal(calls[0].paymentMethodId, "pm_new");
  assert.match(calls[0].idempotencyKey, /^penalty_.+_card_pm_new$/);
  const after = await db.penalty.findUniqueOrThrow({ where: { id: pen.id } });
  assert.equal(after.status, "succeeded");
  assert.equal(after.errorMessage, null);
  assert.deepEqual(await unpaidPenalties(db, u.id), { count: 0, cents: 0 });
});

test("a paid penalty is never charged again", async () => {
  const u = await userWithCard(true);
  await unpaidPenalty(u.id, "failed");
  const first = succeeds();
  await retryUnpaidPenalties(db, first.p, saved(u, "pm_new"));
  const second = succeeds();
  const r = await retryUnpaidPenalties(db, second.p, saved(u, "pm_new"));
  assert.equal(second.calls.length, 0);
  assert.deepEqual(r, { paidCents: 0, failedCents: 0, error: null });
});

test("a retry that fails again keeps the penalty unpaid with the new error", async () => {
  const u = await userWithCard(true);
  const pen = await unpaidPenalty(u.id, "failed", 900);
  const { p } = stub(() => ({ ok: false, error: "Insufficient funds." }));
  const r = await retryUnpaidPenalties(db, p, saved(u, "pm_new"));
  assert.deepEqual(r, { paidCents: 0, failedCents: 900, error: "Insufficient funds." });
  const after = await db.penalty.findUniqueOrThrow({ where: { id: pen.id } });
  assert.equal(after.status, "failed");
  assert.equal(after.errorMessage, "Insufficient funds.");
  assert.equal((await unpaidPenalties(db, u.id)).cents, 900);
});

test("a different card gets a fresh attempt with a different idempotency key", async () => {
  const u = await userWithCard(true);
  await unpaidPenalty(u.id, "failed");
  const a = declines();
  await retryUnpaidPenalties(db, a.p, saved(u, "pm_one"));
  const b = succeeds();
  await retryUnpaidPenalties(db, b.p, saved(u, "pm_two"));
  assert.notEqual(a.calls[0].idempotencyKey, b.calls[0].idempotencyKey);
  assert.equal((await unpaidPenalties(db, u.id)).count, 0);
});

test("a penalty from a missing card is charged once a card is saved", async () => {
  const u = await userWithCard(false);
  await unpaidPenalty(u.id, "no_payment_method", 1200);
  const { p, calls } = succeeds();
  const r = await retryUnpaidPenalties(db, p, saved(u, "pm_new"));
  assert.equal(r.paidCents, 1200);
  assert.equal(calls.length, 1);
});

test("several unpaid penalties are all retried, and paid ones are left alone", async () => {
  const u = await userWithCard(true);
  await unpaidPenalty(u.id, "failed", 500);
  await unpaidPenalty(u.id, "no_payment_method", 600);
  const paid = await unpaidPenalty(u.id, "failed", 800);
  await db.penalty.update({ where: { id: paid.id }, data: { status: "succeeded" } });
  const { p, calls } = succeeds();
  const r = await retryUnpaidPenalties(db, p, saved(u, "pm_new"));
  assert.equal(calls.length, 2);
  assert.equal(r.paidCents, 1100);
});

test("nothing is charged when there is no card to charge", async () => {
  const u = await userWithCard(false);
  await unpaidPenalty(u.id, "failed");
  const { p, calls } = succeeds();
  await retryUnpaidPenalties(db, p, { id: u.id, stripeCustomerId: null, paymentMethodId: null });
  assert.equal(calls.length, 0);
});

test("a penalty that fails at the deadline counts as unpaid", async () => {
  const u = await userWithCard(true);
  await db.goal.create({ data: { userId: u.id, title: "Read", penaltyCents: 500, charityId: "eff", deadline: past(1) } });
  await settleOverdueGoals(db, declines().p);
  assert.deepEqual(await unpaidPenalties(db, u.id), { count: 1, cents: 500 });
});

test("consent counts only when it is for the current wording", () => {
  const now = new Date();
  assert.equal(hasCurrentConsent({ consentAt: now, consentVersion: CONSENT_VERSION }), true);
  assert.equal(hasCurrentConsent({ consentAt: now, consentVersion: "2026-11-30" }), false);
  assert.equal(hasCurrentConsent({ consentAt: now, consentVersion: null }), false);
  assert.equal(hasCurrentConsent({ consentAt: null, consentVersion: CONSENT_VERSION }), false);
});
