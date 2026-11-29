import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { getPaymentProvider } from "@/lib/payments";

export async function POST() {
  const db = await getDb();
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const provider = getPaymentProvider();
  const { customerId, clientSecret } = await provider.createSetup(user.email, user.stripeCustomerId);
  if (customerId !== user.stripeCustomerId) {
    await db.user.update({ where: { id: user.id }, data: { stripeCustomerId: customerId } });
  }
  return NextResponse.json({ provider: provider.name, clientSecret });
}
