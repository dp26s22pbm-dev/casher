import type { PrismaClient } from "@prisma/client";
import type { PaymentProvider } from "./payments";

/**
 * The deadline of the next occurrence of a repeating goal, or null if it doesn't repeat or the
 * series has ended. An occurrence is only created if its deadline is on or before `endsAt`.
 */
export function nextDeadline(deadline: Date, recurrence: string, endsAt: Date | null = null, now = new Date()): Date | null {
  const step = recurrence === "daily" ? 1 : recurrence === "weekly" ? 7 : 0;
  if (!step) return null;
  const d = new Date(deadline);
  // Advance past "now" so a long-idle recurring goal doesn't spawn a backlog of misses.
  do d.setDate(d.getDate() + step);
  while (d <= now);
  if (endsAt && d > endsAt) return null;
  return d;
}

/**
 * Finds active goals whose deadline has passed, marks them missed, charges the
 * saved card, and spawns the next occurrence for recurring goals.
 * Safe to run repeatedly: a goal is claimed by an atomic status flip first.
 */
export async function settleOverdueGoals(db: PrismaClient, provider: PaymentProvider, now = new Date()) {
  const overdue = await db.goal.findMany({
    where: { status: "active", deadline: { lte: now } },
    include: { user: true },
  });

  const results: { goalId: string; penalty: string }[] = [];

  for (const goal of overdue) {
    // Claim the goal; if another run already did, skip it.
    const claimed = await db.goal.updateMany({
      where: { id: goal.id, status: "active" },
      data: { status: "missed", settledAt: now },
    });
    if (claimed.count === 0) continue;

    const u = goal.user;
    let status: "succeeded" | "failed" | "no_payment_method";
    let providerRef: string | null = null;
    let errorMessage: string | null = null;

    if (!u.stripeCustomerId || !u.paymentMethodId) {
      status = "no_payment_method";
      errorMessage = "No card on file when the goal was missed";
    } else {
      const r = await provider.charge({
        customerId: u.stripeCustomerId,
        paymentMethodId: u.paymentMethodId,
        amountCents: goal.penaltyCents,
        description: `Casher penalty: "${goal.title}"`,
        idempotencyKey: `penalty_${goal.id}`,
      });
      if (r.ok) {
        status = "succeeded";
        providerRef = r.ref;
      } else {
        status = "failed";
        errorMessage = r.error;
      }
    }

    await db.penalty.create({
      data: {
        goalId: goal.id,
        userId: u.id,
        amountCents: goal.penaltyCents,
        status,
        providerRef,
        errorMessage,
      },
    });

    const next = nextDeadline(goal.deadline, goal.recurrence, goal.endsAt, now);
    if (next) {
      await db.goal.create({
        data: {
          userId: u.id,
          title: goal.title,
          description: goal.description,
          penaltyCents: goal.penaltyCents,
          deadline: next,
          recurrence: goal.recurrence,
          endsAt: goal.endsAt,
          previousGoalId: goal.id,
        },
      });
    }
    results.push({ goalId: goal.id, penalty: status });
  }
  return results;
}

/** Mark a goal done before its deadline; recurring goals roll forward. */
export async function completeGoal(db: PrismaClient, userId: string, goalId: string, now = new Date()) {
  const goal = await db.goal.findFirst({ where: { id: goalId, userId } });
  if (!goal) return { ok: false as const, error: "Goal not found" };
  if (goal.status !== "active") return { ok: false as const, error: "Goal is already settled" };
  if (goal.deadline <= now) return { ok: false as const, error: "The deadline has passed" };

  const claimed = await db.goal.updateMany({
    where: { id: goal.id, status: "active" },
    data: { status: "completed", completedAt: now, settledAt: now },
  });
  if (claimed.count === 0) return { ok: false as const, error: "Goal is already settled" };

  const next = nextDeadline(goal.deadline, goal.recurrence, goal.endsAt, now);
  if (next) {
    await db.goal.create({
      data: {
        userId,
        title: goal.title,
        description: goal.description,
        penaltyCents: goal.penaltyCents,
        deadline: next,
        recurrence: goal.recurrence,
        endsAt: goal.endsAt,
        previousGoalId: goal.id,
      },
    });
  }
  return { ok: true as const };
}

/**
 * Stops a repeating goal from repeating. The occurrence that is currently due stays due, and
 * its penalty still applies if it is missed, so stopping can't be used to dodge a charge. What
 * changes is that no further occurrence is created once it is completed or missed.
 * Works by making the current deadline the series' last one (`endsAt`).
 */
export async function stopRepeating(db: PrismaClient, userId: string, goalId: string, now = new Date()) {
  const goal = await db.goal.findFirst({ where: { id: goalId, userId } });
  if (!goal) return { ok: false as const, error: "Goal not found" };
  if (goal.recurrence === "none") return { ok: false as const, error: "This goal doesn't repeat" };
  if (goal.status !== "active" || goal.deadline <= now) return { ok: false as const, error: "Goal is already settled" };
  if (goal.endsAt && goal.endsAt <= goal.deadline) return { ok: false as const, error: "This goal is already set to stop after this deadline" };

  const claimed = await db.goal.updateMany({
    where: { id: goal.id, status: "active", deadline: { gt: now } },
    data: { endsAt: goal.deadline },
  });
  if (claimed.count === 0) return { ok: false as const, error: "Goal is already settled" };
  return { ok: true as const };
}

/** Penalty statuses that mean the user still owes the money. */
export const UNPAID_STATUSES = ["failed", "no_payment_method"];

export async function unpaidPenalties(db: PrismaClient, userId: string) {
  const rows = await db.penalty.findMany({ where: { userId, status: { in: UNPAID_STATUSES } } });
  return { count: rows.length, cents: rows.reduce((n, p) => n + p.amountCents, 0) };
}

export type RetryResult = { paidCents: number; failedCents: number; error: string | null };

/**
 * Charges every unpaid penalty to the card the user just saved. The Stripe idempotency key
 * includes the card, so the same card can never be charged twice for one penalty, even if
 * two saves race, and a different card gets a fresh attempt. The database update only
 * applies while the penalty is still unpaid.
 */
export async function retryUnpaidPenalties(
  db: PrismaClient,
  provider: PaymentProvider,
  user: { id: string; stripeCustomerId: string | null; paymentMethodId: string | null },
): Promise<RetryResult> {
  const result: RetryResult = { paidCents: 0, failedCents: 0, error: null };
  if (!user.stripeCustomerId || !user.paymentMethodId) return result;

  const unpaid = await db.penalty.findMany({
    where: { userId: user.id, status: { in: UNPAID_STATUSES } },
    include: { goal: true },
    orderBy: { createdAt: "asc" },
  });

  for (const p of unpaid) {
    const r = await provider.charge({
      customerId: user.stripeCustomerId,
      paymentMethodId: user.paymentMethodId,
      amountCents: p.amountCents,
      description: `Casher penalty (unpaid, retried): "${p.goal.title}"`,
      idempotencyKey: `penalty_${p.goalId}_card_${user.paymentMethodId}`,
    });
    if (r.ok) {
      const u = await db.penalty.updateMany({
        where: { id: p.id, status: { in: UNPAID_STATUSES } },
        data: { status: "succeeded", providerRef: r.ref, errorMessage: null },
      });
      if (u.count) result.paidCents += p.amountCents;
    } else {
      await db.penalty.updateMany({
        where: { id: p.id, status: { in: UNPAID_STATUSES } },
        data: { status: "failed", errorMessage: r.error },
      });
      result.failedCents += p.amountCents;
      result.error = r.error;
    }
  }
  return result;
}
