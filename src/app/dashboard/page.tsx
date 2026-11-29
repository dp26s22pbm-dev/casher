import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { getPaymentProvider } from "@/lib/payments";
import { settleOverdueGoals } from "@/lib/settle";
import { charityName } from "@/lib/charities";
import { usd } from "@/lib/format";
import CardSetup from "@/components/CardSetup";
import GoalForm from "@/components/GoalForm";
import GoalActions from "@/components/GoalActions";
import LogoutButton from "@/components/LogoutButton";
import AutoRefresh from "@/components/AutoRefresh";
import LocalTime from "@/components/LocalTime";

export const dynamic = "force-dynamic";

const GRACE_MS = 10 * 60 * 1000;

export default async function Dashboard() {
  const db = await getDb();
  const user = await getUser();
  if (!user) redirect("/");

  // Settle on page load too, so the app works without a scheduler in development.
  await settleOverdueGoals(db, getPaymentProvider());
  const fresh = (await db.user.findUnique({ where: { id: user.id } }))!;

  const goals = await db.goal.findMany({ where: { userId: user.id }, orderBy: { deadline: "asc" }, include: { penalty: true } });
  const active = goals.filter((g) => g.status === "active");
  const history = goals.filter((g) => g.status !== "active").sort((a, b) => b.deadline.getTime() - a.deadline.getTime());
  const charged = goals.reduce((n, g) => n + (g.penalty?.status === "succeeded" ? g.penalty.amountCents : 0), 0);
  const atStake = active.reduce((n, g) => n + g.penaltyCents, 0);
  const provider = getPaymentProvider();

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-6 py-10">
      <AutoRefresh deadlines={active.map((g) => g.deadline.toISOString())} />
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">Casher</h1>
        <div className="flex items-center gap-3">
          <span className="text-sm text-stone-500">{fresh.email}</span>
          <LogoutButton />
        </div>
      </header>

      {provider.name === "mock" && (
        <p className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800">
          Mock payments: no Stripe key is set, so no card is ever charged. Add Stripe test keys in <code>.env</code> to try the real flow.
        </p>
      )}

      <div className="grid grid-cols-2 gap-4">
        <div className="card"><p className="label">At stake</p><p className="text-2xl font-semibold">{usd(atStake)}</p></div>
        <div className="card"><p className="label">Charged so far</p><p className="text-2xl font-semibold">{usd(charged)}</p></div>
      </div>

      <CardSetup card={fresh.cardLast4 ? { brand: fresh.cardBrand ?? "card", last4: fresh.cardLast4 } : null} />
      <GoalForm disabled={!fresh.paymentMethodId} />

      <section className="space-y-3">
        <h2 className="font-semibold">Active goals</h2>
        {active.length === 0 && <p className="text-sm text-stone-500">No active goals.</p>}
        {active.map((g) => (
          <div key={g.id} className="card flex items-start justify-between gap-4">
            <div>
              <p className="font-medium">{g.title}</p>
              {g.description && <p className="text-sm text-stone-600">{g.description}</p>}
              <p className="mt-1 text-sm text-stone-500">
                Due <LocalTime iso={g.deadline.toISOString()} /> · {usd(g.penaltyCents)} to {charityName(g.charityId)}
                {g.recurrence !== "none" && ` · repeats ${g.recurrence}`}
              </p>
            </div>
            <GoalActions id={g.id} canRemove={Date.now() - g.createdAt.getTime() <= GRACE_MS} />
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">History</h2>
        {history.length === 0 && <p className="text-sm text-stone-500">Nothing yet.</p>}
        {history.map((g) => (
          <div key={g.id} className="card flex items-start justify-between gap-4">
            <div>
              <p className="font-medium">{g.title}</p>
              <p className="text-sm text-stone-500"><LocalTime iso={g.deadline.toISOString()} /></p>
            </div>
            <div className="text-right text-sm">
              {g.status === "completed" ? (
                <span className="text-green-700">Done</span>
              ) : (
                <>
                  <span className="text-red-700">Missed</span>
                  {g.penalty && (
                    <p className="text-stone-500">
                      {g.penalty.status === "succeeded" && `${usd(g.penalty.amountCents)} sent to ${charityName(g.penalty.charityId)}`}
                      {g.penalty.status === "failed" && `Charge failed: ${g.penalty.errorMessage}`}
                      {g.penalty.status === "no_payment_method" && "No card on file"}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
      </section>
    </main>
  );
}
