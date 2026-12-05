import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { getPaymentProvider } from "@/lib/payments";
import { settleOverdueGoals, UNPAID_STATUSES } from "@/lib/settle";
import { hasCurrentConsent } from "@/lib/consent";
import { GOAL_GRACE_MS } from "@/lib/limits";
import Dashboard, { type GoalView } from "@/components/atm/Dashboard";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const db = await getDb();
  const user = await getUser();
  if (!user) redirect("/");

  // Settle on page load too, so the app works without a scheduler in development.
  await settleOverdueGoals(db, getPaymentProvider());
  const fresh = (await db.user.findUnique({ where: { id: user.id } }))!;

  const goals = await db.goal.findMany({ where: { userId: user.id }, orderBy: { deadline: "asc" }, include: { penalty: true } });
  const provider = getPaymentProvider();

  const view = (g: (typeof goals)[number]): GoalView => ({
    id: g.id,
    title: g.title,
    description: g.description,
    deadline: g.deadline.toISOString(),
    completedAt: g.completedAt?.toISOString() ?? null,
    penaltyCents: g.penaltyCents,
    recurrence: g.recurrence,
    endsAt: g.endsAt?.toISOString() ?? null,
    status: g.status,
    // Time left to delete, measured on the server clock so a wrong phone clock or a refresh can't change it.
    removeMs: g.status === "active" && !g.previousGoalId ? Math.max(0, g.createdAt.getTime() + GOAL_GRACE_MS - Date.now()) : 0,
    penalty: g.penalty
      ? { status: g.penalty.status, amountCents: g.penalty.amountCents, errorMessage: g.penalty.errorMessage }
      : null,
  });

  const active = goals.filter((g) => g.status === "active");
  const history = goals.filter((g) => g.status !== "active").sort((a, b) => b.deadline.getTime() - a.deadline.getTime());

  return (
    <Dashboard
      email={fresh.email}
      card={fresh.cardLast4 ? { brand: fresh.cardBrand ?? "card", last4: fresh.cardLast4 } : null}
      consented={hasCurrentConsent(fresh)}
      termsUpdated={!!fresh.consentAt && !hasCurrentConsent(fresh)}
      unpaidCents={goals.reduce((n, g) => n + (g.penalty && UNPAID_STATUSES.includes(g.penalty.status) ? g.penalty.amountCents : 0), 0)}
      mock={provider.name === "mock"}
      active={active.map(view)}
      history={history.map(view)}
      atStakeCents={active.reduce((n, g) => n + g.penaltyCents, 0)}
      chargedCents={goals.reduce((n, g) => n + (g.penalty?.status === "succeeded" ? g.penalty.amountCents : 0), 0)}
    />
  );
}
