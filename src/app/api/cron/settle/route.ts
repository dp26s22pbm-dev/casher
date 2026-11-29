import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getPaymentProvider } from "@/lib/payments";
import { settleOverdueGoals } from "@/lib/settle";

// Call from a scheduler every few minutes:
//   curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://your.app/api/cron/settle
export async function POST(req: Request) {
  const db = await getDb();
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const results = await settleOverdueGoals(db, getPaymentProvider());
  return NextResponse.json({ settled: results.length, results });
}
