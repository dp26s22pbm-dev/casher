import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { GOAL_GRACE_MS } from "@/lib/limits";

// Deleting is only allowed in a short grace window (typos), otherwise the
// penalty could be dodged by deleting the goal.
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = await getDb();
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { id } = await ctx.params;
  const goal = await db.goal.findFirst({ where: { id, userId: user.id } });
  if (!goal) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (goal.previousGoalId) {
    return NextResponse.json({ error: "Repeating goals can't be removed once an earlier occurrence has been settled. Stop repeating instead." }, { status: 403 });
  }
  if (goal.status !== "active" || Date.now() - goal.createdAt.getTime() > GOAL_GRACE_MS) {
    return NextResponse.json({ error: "Goals can only be removed within 10 minutes of creating them." }, { status: 403 });
  }
  await db.goal.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
