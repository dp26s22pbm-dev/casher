import type { PrismaClient } from "@prisma/client";
import { charityName } from "./charities";
import type { PaymentProvider } from "./payments";

export function nextDeadline(deadline: Date, recurrence: string, now = new Date()): Date | null {
  const step = recurrence === "daily" ? 1 : recurrence === "weekly" ? 7 : 0;
  if (!step) return null;
  const d = new Date(deadline);
  // Advance past "now" so a long-idle recurring goal doesn't spawn a backlog of misses.
  do d.setDate(d.getDate() + step);
  while (d <= now);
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
        description: `Casher penalty: "${goal.title}" → ${charityName(goal.charityId)}`,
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
        charityId: goal.charityId,
        status,
        providerRef,
        errorMessage,
      },
    });

    const next = nextDeadline(goal.deadline, goal.recurrence, now);
    if (next) {
      await db.goal.create({
        data: {
          userId: u.id,
          title: goal.title,
          description: goal.description,
          penaltyCents: goal.penaltyCents,
          charityId: goal.charityId,
          deadline: next,
          recurrence: goal.recurrence,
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

  const next = nextDeadline(goal.deadline, goal.recurrence, now);
  if (next) {
    await db.goal.create({
      data: {
        userId,
        title: goal.title,
        description: goal.description,
        penaltyCents: goal.penaltyCents,
        charityId: goal.charityId,
        deadline: next,
        recurrence: goal.recurrence,
      },
    });
  }
  return { ok: true as const };
}
