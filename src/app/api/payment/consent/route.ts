import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { CONSENT_VERSION } from "@/lib/consent";

const schema = z.object({ consent: z.literal(true) });

// For accounts whose card was saved before consent was recorded: agree without replacing the card.
export async function POST(req: Request) {
  const db = await getDb();
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!user.paymentMethodId) return NextResponse.json({ error: "Add a card first." }, { status: 400 });
  if (!schema.safeParse(await req.json().catch(() => null)).success) {
    return NextResponse.json({ error: "Authorize charges to continue." }, { status: 400 });
  }
  await db.user.update({ where: { id: user.id }, data: { consentAt: new Date(), consentVersion: CONSENT_VERSION } });
  return NextResponse.json({ ok: true });
}
