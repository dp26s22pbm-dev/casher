import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { getPaymentProvider } from "@/lib/payments";

const schema = z.object({ setupIntentId: z.string().optional() });

export async function POST(req: Request) {
  const db = await getDb();
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const body = schema.parse(await req.json().catch(() => ({})));
  const provider = getPaymentProvider();
  try {
    const pm = await provider.finalizeSetup(body.setupIntentId ?? "");
    await db.user.update({
      where: { id: user.id },
      data: {
        paymentMethodId: pm.paymentMethodId,
        cardBrand: pm.brand,
        cardLast4: pm.last4,
        // Mock provider returns a fixed customer id; keep the one we created.
        stripeCustomerId: provider.name === "stripe" ? pm.customerId : user.stripeCustomerId,
      },
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not save card" }, { status: 400 });
  }
}
