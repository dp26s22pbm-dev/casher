import { test } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { MockProvider, type PaymentProvider } from "./payments";
import { settleOverdueGoals, completeGoal, nextDeadline, stopRepeating } from "./settle";

const db = new PrismaClient({ datasources: { db: { url: "file:./test.db" } } });
const past = (h: number) => new Date(Date.now() - h * 3600_000);
const future = (h: number) => new Date(Date.now() + h * 3600_000);

async function mkUser(card: boolean) {
  const email = `t${Math.random()}@x.com`;
  return db.user.create({
    data: { email, passwordHash: "x", stripeCustomerId: card ? "cus" : null, paymentMethodId: card ? "pm" : null },
  });
}
const mkGoal = (userId: string, deadline: Date, recurrence = "none") =>
  db.goal.create({ data: { userId, title: "Run", penaltyCents: 1000, deadline, recurrence } });

test("missed goal is charged once and recorded", async () => {
  const u = await mkUser(true);
  const g = await mkGoal(u.id, past(1));
  const p = new MockProvider();
  assert.equal((await settleOverdueGoals(db, p)).filter((r) => r.goalId === g.id).length, 1);
  assert.equal((await settleOverdueGoals(db, p)).filter((r) => r.goalId === g.id).length, 0); // idempotent
  const pen = await db.penalty.findUniqueOrThrow({ where: { goalId: g.id } });
  assert.equal(pen.status, "succeeded");
  assert.equal(pen.amountCents, 1000);
  assert.equal((await db.goal.findUniqueOrThrow({ where: { id: g.id } })).status, "missed");
});

test("future goals are not charged", async () => {
  const u = await mkUser(true);
  const g = await mkGoal(u.id, future(5));
  await settleOverdueGoals(db, new MockProvider());
  assert.equal((await db.goal.findUniqueOrThrow({ where: { id: g.id } })).status, "active");
});

test("completed goal avoids penalty; recurring rolls forward", async () => {
  const u = await mkUser(true);
  const g = await mkGoal(u.id, future(5), "daily");
  assert.deepEqual(await completeGoal(db, u.id, g.id), { ok: true });
  assert.equal(await db.penalty.count({ where: { goalId: g.id } }), 0);
  assert.equal(await db.goal.count({ where: { userId: u.id, status: "active" } }), 1);
});

test("cannot complete after the deadline", async () => {
  const u = await mkUser(true);
  const g = await mkGoal(u.id, past(1));
  assert.equal((await completeGoal(db, u.id, g.id)).ok, false);
});

test("declined charge is recorded as failed", async () => {
  const u = await mkUser(true);
  const g = await mkGoal(u.id, past(1));
  const declining: PaymentProvider = { ...new MockProvider(), name: "mock", createSetup: async () => ({ customerId: "", clientSecret: null }), finalizeSetup: async () => { throw new Error(); }, charge: async () => ({ ok: false, error: "card_declined" }) };
  await settleOverdueGoals(db, declining);
  const pen = await db.penalty.findUniqueOrThrow({ where: { goalId: g.id } });
  assert.equal(pen.status, "failed");
  assert.equal(pen.errorMessage, "card_declined");
});

test("no card on file is recorded", async () => {
  const u = await mkUser(false);
  const g = await mkGoal(u.id, past(1));
  await settleOverdueGoals(db, new MockProvider());
  assert.equal((await db.penalty.findUniqueOrThrow({ where: { goalId: g.id } })).status, "no_payment_method");
});

test("recurring next deadline skips past now", () => {
  const n = nextDeadline(past(24 * 10), "daily", null, new Date());
  assert.ok(n && n > new Date());
  assert.equal(nextDeadline(new Date(), "none"), null);
});

test("repeating goal stops after its end date", () => {
  const first = new Date("2026-12-30T23:55:00Z");
  const now = new Date("2026-12-30T12:00:00Z");
  const endsAt = new Date("2027-01-01T23:59:59Z");
  const second = nextDeadline(first, "daily", endsAt, now);
  assert.equal(second?.toISOString(), "2026-12-31T23:55:00.000Z");
  const third = nextDeadline(second!, "daily", endsAt, now);
  assert.equal(third?.toISOString(), "2027-01-01T23:55:00.000Z");
  assert.equal(nextDeadline(third!, "daily", endsAt, now), null);
  assert.ok(nextDeadline(third!, "daily", null, now)); // no end date: indefinite
});

test("completing the last occurrence does not spawn another", async () => {
  const u = await mkUser(true);
  const g = await db.goal.create({
    data: { userId: u.id, title: "Run", penaltyCents: 1000, deadline: future(5), recurrence: "daily", endsAt: future(10) },
  });
  assert.deepEqual(await completeGoal(db, u.id, g.id), { ok: true });
  assert.equal(await db.goal.count({ where: { userId: u.id, status: "active" } }), 0);
});

test("stopping a repeating goal keeps the current deadline and ends the series", async () => {
  const u = await mkUser(true);
  const g = await mkGoal(u.id, future(5), "daily");
  assert.deepEqual(await stopRepeating(db, u.id, g.id), { ok: true });
  assert.equal((await stopRepeating(db, u.id, g.id)).ok, false); // already stopped
  assert.deepEqual(await completeGoal(db, u.id, g.id), { ok: true });
  assert.equal(await db.goal.count({ where: { userId: u.id, status: "active" } }), 0);
});

test("a stopped goal is still charged if its last deadline is missed, and doesn't repeat", async () => {
  const u = await mkUser(true);
  const g = await mkGoal(u.id, future(1), "daily");
  assert.deepEqual(await stopRepeating(db, u.id, g.id), { ok: true });
  await settleOverdueGoals(db, new MockProvider(), future(2));
  assert.equal((await db.penalty.findUniqueOrThrow({ where: { goalId: g.id } })).status, "succeeded");
  assert.equal(await db.goal.count({ where: { userId: u.id, status: "active" } }), 0);
});

test("cannot stop a one-off goal, someone else's goal, or an overdue goal", async () => {
  const u = await mkUser(true);
  const other = await mkUser(true);
  const once = await mkGoal(u.id, future(5));
  assert.equal((await stopRepeating(db, u.id, once.id)).ok, false);
  const rep = await mkGoal(u.id, future(5), "weekly");
  assert.equal((await stopRepeating(db, other.id, rep.id)).ok, false);
  const late = await mkGoal(u.id, past(1), "daily");
  assert.equal((await stopRepeating(db, u.id, late.id)).ok, false);
});

test("rolled-forward occurrences link back to the settled one, so they get no delete window", async () => {
  const u = await mkUser(true);
  const done = await mkGoal(u.id, future(5), "daily");
  assert.equal(done.previousGoalId, null); // a hand-made goal keeps its delete window
  assert.deepEqual(await completeGoal(db, u.id, done.id), { ok: true });
  const afterDone = await db.goal.findFirstOrThrow({ where: { userId: u.id, status: "active" } });
  assert.equal(afterDone.previousGoalId, done.id);

  const missed = await mkGoal(u.id, future(1), "daily");
  await settleOverdueGoals(db, new MockProvider(), future(2));
  const afterMiss = await db.goal.findFirstOrThrow({ where: { userId: u.id, status: "active", previousGoalId: missed.id } });
  assert.equal(afterMiss.recurrence, "daily");
});
