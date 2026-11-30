import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { getPaymentProvider } from "@/lib/payments";

export async function POST() {
  const db = await getDb();
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const provider = getPaymentProvider();
  try {
    const { customerId, clientSecret } = await provider.createSetup(user.email, user.stripeCustomerId);
    if (customerId !== user.stripeCustomerId) {
      await db.user.update({ where: { id: user.id }, data: { stripeCustomerId: customerId } });
    }
    return NextResponse.json({ provider: provider.name, clientSecret });
  } catch (e) {
    // Most likely a bad or missing Stripe key. Log the details, show a readable message.
    console.error("payment setup failed", e);
    return NextResponse.json(
      { error: "Could not reach the payment provider. Check the Stripe secret key." },
      { status: 502 },
    );
  }
}
