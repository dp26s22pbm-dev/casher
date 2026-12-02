import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { goalSchema } from "@/lib/goal-schema";
import { hasCurrentConsent } from "@/lib/consent";
import { unpaidPenalties } from "@/lib/settle";
import { usd } from "@/lib/format";

export async function POST(req: Request) {
  const db = await getDb();
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!user.paymentMethodId) {
    return NextResponse.json({ error: "Add a payment method before creating a goal." }, { status: 402 });
  }
  if (!hasCurrentConsent(user)) {
    return NextResponse.json({ error: "Authorize charges on the card screen before creating a goal." }, { status: 402 });
  }
  const unpaid = await unpaidPenalties(db, user.id);
  if (unpaid.count > 0) {
    return NextResponse.json(
      { error: `You have an unpaid penalty of ${usd(unpaid.cents)}. Replace your card to pay it before creating a goal.` },
      { status: 402 },
    );
  }
  const parsed = goalSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid goal" }, { status: 400 });
  const d = parsed.data;
  if (d.deadline.getTime() <= Date.now() + 60_000) {
    return NextResponse.json({ error: "Deadline must be in the future." }, { status: 400 });
  }
  const endsAt = d.recurrence === "none" ? null : d.endsAt;
  if (endsAt && endsAt.getTime() < d.deadline.getTime()) {
    return NextResponse.json({ error: "The end date must be on or after the first deadline." }, { status: 400 });
  }
  const goal = await db.goal.create({
    data: {
      userId: user.id,
      title: d.title,
      description: d.description,
      penaltyCents: Math.round(d.penaltyDollars * 100),
      charityId: d.charityId,
      deadline: d.deadline,
      recurrence: d.recurrence,
      endsAt,
    },
  });
  return NextResponse.json({ goal });
}
