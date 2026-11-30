"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CHARITIES, charityName } from "@/lib/charities";
import { usd } from "@/lib/format";

type Recurrence = "none" | "daily" | "weekly";
const AMOUNTS = [5, 10, 20, 50, 100];
const STEPS = ["Goal", "Deadline", "Stakes", "Confirm"];

const pad = (n: number) => String(n).padStart(2, "0");
// datetime-local wants local time without a zone.
const toLocalInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const inFuture = (hours: number) => toLocalInput(new Date(Date.now() + hours * 3_600_000));
const formatWhen = (v: string) => new Date(v).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export default function NewGoal({ cardLabel, onDone, onCancel }: { cardLabel: string; onDone: () => void; onCancel: () => void }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [deadline, setDeadline] = useState("");
  const [recurrence, setRecurrence] = useState<Recurrence>("none");
  const [amount, setAmount] = useState("10");
  const [charityId, setCharityId] = useState(CHARITIES[0].id);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function validate(s: number) {
    if (s === 0 && !title.trim()) return "Enter a goal.";
    if (s === 1) {
      const t = new Date(deadline).getTime();
      if (!deadline || Number.isNaN(t)) return "Choose a deadline.";
      if (t <= Date.now() + 60_000) return "Deadline must be at least a minute from now.";
    }
    if (s === 2) {
      const n = Number(amount);
      if (!Number.isFinite(n) || n < 1 || n > 500) return "Penalty must be between $1 and $500.";
    }
    return "";
  }

  function next(e?: React.FormEvent) {
    e?.preventDefault();
    const problem = validate(step);
    setError(problem);
    if (!problem) setStep(step + 1);
  }

  async function confirm() {
    for (let s = 0; s < 3; s++) {
      const problem = validate(s);
      if (problem) {
        setStep(s);
        return setError(problem);
      }
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          penaltyDollars: amount,
          charityId,
          recurrence,
          deadline: new Date(deadline).toISOString(),
        }),
      });
      if (res.ok) {
        router.refresh();
        return onDone();
      }
      setError((await res.json().catch(() => null))?.error ?? "Could not create goal");
    } catch {
      setError("Could not reach the server. Try again.");
    }
    setBusy(false);
  }

  const dollars = Number(amount) || 0;

  return (
    <form onSubmit={next} className="contents">
      <div>
        <h1 className="t-title">New goal</h1>
        <p className="t-sub mt-[0.3em]" aria-live="polite">
          Step {step + 1} of {STEPS.length}: {STEPS[step]}
        </p>
      </div>

      {step === 0 && (
        <div className="space-y-[0.9em]">
          <label className="field">
            <span className="t-sub">What will you do?</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Run 5 km" autoFocus className="input" />
          </label>
          <label className="field">
            <span className="t-sub">Details (optional)</span>
            <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} className="input" />
          </label>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-[0.9em]">
          <label className="field">
            <span className="t-sub">Finish by</span>
            <input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} autoFocus className="input" />
          </label>
          <div className="row wrap">
            <button type="button" className="key ghost center !w-auto" onClick={() => setDeadline(inFuture(1))}>+1 hour</button>
            <button type="button" className="key ghost center !w-auto" onClick={() => setDeadline(inFuture(24))}>+1 day</button>
            <button type="button" className="key ghost center !w-auto" onClick={() => setDeadline(inFuture(24 * 7))}>+1 week</button>
          </div>
          <div>
            <p className="t-sub mb-[0.3em]">Repeats</p>
            <div className="row wrap" role="group" aria-label="Repeats">
              {(["none", "daily", "weekly"] as const).map((r) => (
                <button key={r} type="button" className="key center grow" aria-pressed={recurrence === r} onClick={() => setRecurrence(r)}>
                  {r === "none" ? "Once" : r}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-[0.9em]">
          <div>
            <p className="t-sub mb-[0.3em]">Penalty if you miss it</p>
            <div className="row" role="group" aria-label="Penalty amount">
              {AMOUNTS.map((a) => (
                <button key={a} type="button" className="key center grow !px-[0.3em]" aria-pressed={Number(amount) === a} onClick={() => setAmount(String(a))}>${a}</button>
              ))}
            </div>
            <label className="row mt-[0.6em]">
              <span className="t-sub">Or enter</span>
              <input type="number" inputMode="numeric" min={1} max={500} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Other amount in dollars" className="input !w-[7em]" />
              <span className="t-sub">USD, max 500</span>
            </label>
          </div>
          <div>
            <p className="t-sub mb-[0.3em]">Money goes to</p>
            <div className="cols" role="radiogroup" aria-label="Cause">
              {CHARITIES.map((c) => (
                <button key={c.id} type="button" role="radio" aria-checked={charityId === c.id} className="key" onClick={() => setCharityId(c.id)}>
                  {c.name}
                  {c.kind === "anti-charity" && " (anti-charity)"}
                  <small>{c.description}</small>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-[0.9em]">
          <div className="panel space-y-[0.35em]">
            <p className="leader"><span className="t-sub">Goal</span><span className="text-right">{title}</span></p>
            {description && <p className="leader"><span className="t-sub">Details</span><span className="text-right">{description}</span></p>}
            <p className="leader"><span className="t-sub">Finish by</span><span>{formatWhen(deadline)}</span></p>
            <p className="leader"><span className="t-sub">Repeats</span><span>{recurrence === "none" ? "ONCE" : recurrence.toUpperCase()}</span></p>
            <hr className="rule" />
            <p className="leader"><span className="t-sub">Penalty</span><span className="t-pink">{usd(Math.round(dollars * 100))}</span></p>
            <p className="leader"><span className="t-sub">To</span><span className="text-right">{charityName(charityId)}</span></p>
            <p className="leader"><span className="t-sub">Charged to</span><span>{cardLabel}</span></p>
          </div>
          <p className="t-sub !normal-case">
            Finish in time and nothing is charged. Miss the deadline and {usd(Math.round(dollars * 100))} is charged to your card. A goal can only be removed within 10 minutes of creating it.
          </p>
        </div>
      )}

      <p className="msg t-pink" role="alert">{error && `** ${error} **`}</p>

      <div className="foot">
        <button type="button" className="key ghost" onClick={step === 0 ? onCancel : () => { setError(""); setStep(step - 1); }} disabled={busy}>
          {step === 0 ? "Cancel" : "Back"}
        </button>
        {step < 3 ? (
          <button className="key center !w-auto min-w-[9em]">Next</button>
        ) : (
          <button type="button" className="key center !w-auto min-w-[9em]" onClick={confirm} disabled={busy}>
            {busy ? "Please wait..." : "Confirm"}
          </button>
        )}
      </div>
    </form>
  );
}
