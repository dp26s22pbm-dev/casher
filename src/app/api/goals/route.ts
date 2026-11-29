import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { isValidCharity } from "@/lib/charities";

const schema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).default(""),
  penaltyDollars: z.coerce.number().min(1).max(500),
  charityId: z.string().refine(isValidCharity, "Unknown charity"),
  deadline: z.coerce.date(),
  recurrence: z.enum(["none", "daily", "weekly"]).default("none"),
});

export async function POST(req: Request) {
  const db = await getDb();
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!user.paymentMethodId) {
    return NextResponse.json({ error: "Add a payment method before creating a goal." }, { status: 402 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid goal" }, { status: 400 });
  const d = parsed.data;
  if (d.deadline.getTime() <= Date.now() + 60_000) {
    return NextResponse.json({ error: "Deadline must be in the future." }, { status: 400 });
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
    },
  });
  return NextResponse.json({ goal });
}
