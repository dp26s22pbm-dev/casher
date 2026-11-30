import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { getPaymentProvider } from "@/lib/payments";
import { CONSENT_VERSION } from "@/lib/consent";
import { retryUnpaidPenalties, type RetryResult } from "@/lib/settle";

const schema = z.object({ setupIntentId: z.string().optional(), consent: z.literal(true) });

export async function POST(req: Request) {
  const db = await getDb();
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Authorize charges to save a card." }, { status: 400 });
  }
  const body = parsed.data;
  const provider = getPaymentProvider();
  try {
    const pm = await provider.finalizeSetup(body.setupIntentId ?? "");
    const stripeCustomerId = provider.name === "stripe" ? pm.customerId : user.stripeCustomerId;
    await db.user.update({
      where: { id: user.id },
      data: {
        paymentMethodId: pm.paymentMethodId,
        cardBrand: pm.brand,
        cardLast4: pm.last4,
        consentAt: new Date(),
        consentVersion: CONSENT_VERSION,
        // Mock provider returns a fixed customer id; keep the one we created.
        stripeCustomerId,
      },
    });

    // The card is saved. Pay any penalty that went unpaid with the previous card. A problem
    // here must not undo the saved card, so it is reported rather than thrown.
    let retry: RetryResult | null = null;
    try {
      retry = await retryUnpaidPenalties(db, provider, { id: user.id, stripeCustomerId, paymentMethodId: pm.paymentMethodId });
    } catch (e) {
      console.error("retry of unpaid penalties failed", e);
    }
    return NextResponse.json({ ok: true, retry });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not save card" }, { status: 400 });
  }
}
