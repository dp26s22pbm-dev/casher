import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { stopRepeating } from "@/lib/settle";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = await getDb();
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  const r = await stopRepeating(db, user.id, id);
  return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: 400 });
}
