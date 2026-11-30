"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CHARITIES } from "@/lib/charities";
import { MIN_PENALTY_DOLLARS, MAX_PENALTY_DOLLARS } from "@/lib/limits";

export default function GoalForm({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setError("");
    const f = new FormData(form);
    const res = await fetch("/api/goals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: f.get("title"),
        description: f.get("description"),
        penaltyDollars: f.get("penaltyDollars"),
        charityId: f.get("charityId"),
        recurrence: f.get("recurrence"),
        // datetime-local has no timezone; convert using the browser's.
        deadline: new Date(String(f.get("deadline"))).toISOString(),
      }),
    });
    setBusy(false);
    if (res.ok) {
      form.reset();
      router.refresh();
    } else setError((await res.json()).error ?? "Could not create goal");
  }

  return (
    <form onSubmit={submit} className="card space-y-4">
      <h2 className="font-semibold">New goal</h2>
      <div>
        <label className="label" htmlFor="title">Goal</label>
        <input id="title" name="title" required maxLength={120} placeholder="Run 5 km" className="input" />
      </div>
      <div>
        <label className="label" htmlFor="description">Details (optional)</label>
        <input id="description" name="description" maxLength={500} className="input" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="deadline">Deadline</label>
          <input id="deadline" name="deadline" type="datetime-local" required className="input" />
        </div>
        <div>
          <label className="label" htmlFor="penaltyDollars">{`Penalty (USD, min $${MIN_PENALTY_DOLLARS})`}</label>
          <input id="penaltyDollars" name="penaltyDollars" type="number" min={MIN_PENALTY_DOLLARS} max={MAX_PENALTY_DOLLARS} step="1" defaultValue={10} required className="input" />
        </div>
        <div>
          <label className="label" htmlFor="charityId">Money goes to</label>
          <select id="charityId" name="charityId" className="input">
            {CHARITIES.map((c) => <option key={c.id} value={c.id}>{c.name}{c.kind === "anti-charity" ? " (anti-charity)" : ""}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="recurrence">Repeats</label>
          <select id="recurrence" name="recurrence" className="input">
            <option value="none">Once</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
          </select>
        </div>
      </div>
      {disabled && <p className="text-sm text-amber-700">Add a card above before creating a goal.</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button className="btn" disabled={busy || disabled}>Create goal</button>
      <p className="text-xs text-stone-500">Once created, a goal can&apos;t be removed after 10 minutes. Miss the deadline and the penalty is charged.</p>
    </form>
  );
}
