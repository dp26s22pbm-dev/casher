"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { usd } from "@/lib/format";
import { MIN_PENALTY_DOLLARS, MAX_PENALTY_DOLLARS } from "@/lib/limits";

type Recurrence = "none" | "daily" | "weekly";
const AMOUNTS = [5, 10, 20, 50, 100];
const DEFAULT_CUTOFF = "23:55";
const STEPS = ["Goal", "Deadline", "Stakes", "Confirm"];

const pad = (n: number) => String(n).padStart(2, "0");
// datetime-local wants local time without a zone.
const toLocalInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
/** Move the current deadline (or now, if unset) by `hours`. */
const shift = (current: string, hours: number) => {
  const base = current ? new Date(current).getTime() : Date.now();
  return toLocalInput(new Date((Number.isNaN(base) ? Date.now() : base) + hours * 3_600_000));
};
const formatWhen = (v: string) => new Date(v).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const formatDay = (v: string) => new Date(`${v}T00:00`).toLocaleDateString(undefined, { dateStyle: "medium" });
const formatTime = (hhmm: string) => new Date(`2000-01-01T${hhmm}`).toLocaleTimeString(undefined, { timeStyle: "short" });
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** The next time the daily (or weekly, on `weekday`) cutoff falls at least a minute from now. */
function firstOccurrence(hhmm: string, weekday: number | null, now = new Date()): Date | null {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  if (weekday !== null) d.setDate(d.getDate() + ((weekday - d.getDay() + 7) % 7));
  while (d.getTime() <= now.getTime() + 60_000) d.setDate(d.getDate() + (weekday === null ? 1 : 7));
  return d;
}

export default function NewGoal({ cardLabel, onDone, onCancel }: { cardLabel: string; onDone: () => void; onCancel: () => void }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  // Every goal defaults to the next 11:55 PM.
  const [deadline, setDeadline] = useState(() => toLocalInput(firstOccurrence(DEFAULT_CUTOFF, null)!));
  const [recurrence, setRecurrence] = useState<Recurrence>("none");
  const [cutoff, setCutoff] = useState(DEFAULT_CUTOFF);
  const [weekday, setWeekday] = useState(1);
  const [ends, setEnds] = useState<"never" | "date">("never");
  const [endDate, setEndDate] = useState("");
  const [amount, setAmount] = useState("10");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  // The screen scrolls inside .atm-content, which keeps its scroll position when the step
  // changes. Start each step at the top.
  useEffect(() => {
    topRef.current?.closest(".atm-content")?.scrollTo({ top: 0 });
  }, [step]);

  // For a repeating goal the first deadline is derived from the daily/weekly cutoff.
  const first = recurrence === "none" ? (deadline ? new Date(deadline) : null) : firstOccurrence(cutoff, recurrence === "weekly" ? weekday : null);
  const endsAt = recurrence !== "none" && ends === "date" && endDate ? new Date(`${endDate}T23:59:59`) : null;

  function validate(s: number) {
    if (s === 0 && !title.trim()) return "Tell the machine what you plan to do.";
    if (s === 1) {
      if (recurrence === "none") {
        const t = new Date(deadline).getTime();
        if (!deadline || Number.isNaN(t)) return "Choose a deadline.";
        if (t <= Date.now() + 60_000) return "Deadline must be at least a minute from now.";
      } else {
        if (!first) return "Choose a time of day.";
        if (ends === "date") {
          if (!endsAt || Number.isNaN(endsAt.getTime())) return "Choose an end date.";
          if (endsAt < first) return `The first deadline is ${formatWhen(first.toISOString())}. The end date can't be earlier.`;
        }
      }
    }
    if (s === 2) {
      const n = Number(amount);
      if (!Number.isFinite(n) || n < MIN_PENALTY_DOLLARS || n > MAX_PENALTY_DOLLARS) return `Penalty must be between $${MIN_PENALTY_DOLLARS} and $${MAX_PENALTY_DOLLARS}.`;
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
          recurrence,
          deadline: first!.toISOString(),
          endsAt: endsAt ? endsAt.toISOString() : null,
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
      <div ref={topRef}>
        <h1 className="t-title">New goal</h1>
        <p className="t-sub mt-[0.3em]" aria-live="polite">
          Step {step + 1} of {STEPS.length}: {STEPS[step]}
        </p>
      </div>

      {step === 0 && (
        <div className="space-y-[0.9em]">
          <label className="field">
            <span className="t-sub">What are you going to do?</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Run 5 km" autoFocus className="input" />
          </label>
          <label className="field">
            <span className="t-sub">Details (optional, but we love a plot)</span>
            <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} className="input" />
          </label>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-[0.9em]">
          <div>
            <p className="t-sub mb-[0.3em]">How often?</p>
            <div className="row wrap" role="group" aria-label="Repeats">
              {(["none", "daily", "weekly"] as const).map((r) => (
                <button key={r} type="button" className="key center grow" aria-pressed={recurrence === r} onClick={() => setRecurrence(r)}>
                  {r === "none" ? "Once" : r}
                </button>
              ))}
            </div>
          </div>

          {recurrence === "none" ? (
            <>
              <label className="field">
                <span className="t-sub">Finish by</span>
                <input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="input" />
              </label>
              {([-1, 1] as const).map((sign) => (
                <div key={sign} className="row wrap" role="group" aria-label={sign < 0 ? "Subtract time" : "Add time"}>
                  {([["hour", 1], ["day", 24], ["week", 24 * 7]] as const).map(([unit, hours]) => (
                    <button key={unit} type="button" className="key center grow" onClick={() => setDeadline(shift(deadline, sign * hours))}>
                      {sign < 0 ? "-" : "+"}1 {unit}
                    </button>
                  ))}
                </div>
              ))}
            </>
          ) : (
            <>
              {recurrence === "weekly" && (
                <label className="field">
                  <span className="t-sub">Due every</span>
                  <select value={weekday} onChange={(e) => setWeekday(Number(e.target.value))} className="input">
                    {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
                  </select>
                </label>
              )}
              <label className="field">
                <span className="t-sub">{recurrence === "daily" ? "Due every day by" : "Due by"}</span>
                <input type="time" value={cutoff} onChange={(e) => setCutoff(e.target.value)} className="input" />
              </label>
              <div>
                <p className="t-sub mb-[0.3em]">Stop repeating</p>
                <div className="row wrap" role="group" aria-label="End">
                  <button type="button" className="key center grow" aria-pressed={ends === "never"} onClick={() => setEnds("never")}>Never</button>
                  <button type="button" className="key center grow" aria-pressed={ends === "date"} onClick={() => setEnds("date")}>On a date</button>
                </div>
                {ends === "date" && (
                  <label className="field mt-[0.6em]">
                    <span className="t-sub">Last day</span>
                    <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="input" />
                  </label>
                )}
              </div>
              {first && <p className="t-sub !normal-case">First deadline: {formatWhen(first.toISOString())}</p>}
            </>
          )}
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
              <input type="number" inputMode="numeric" min={MIN_PENALTY_DOLLARS} max={MAX_PENALTY_DOLLARS} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Other amount in dollars" className="input !w-[7em]" />
              <span className="t-sub">USD, ${MIN_PENALTY_DOLLARS} to ${MAX_PENALTY_DOLLARS}</span>
            </label>
          </div>
          <div className="panel space-y-[0.35em]">
            <p className="t-title !text-[1.05em]">Where does a missed penalty go?</p>
            <p className="t-sub !normal-case">
              Casher keeps it. Finish your goal and your card is never charged.
            </p>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-[0.9em]">
          <div className="panel space-y-[0.35em]">
            <p className="leader"><span className="t-sub">Goal</span><span className="text-right">{title}</span></p>
            {description && <p className="leader"><span className="t-sub">Details</span><span className="text-right">{description}</span></p>}
            {recurrence === "none" ? (
              <p className="leader"><span className="t-sub">Finish by</span><span>{formatWhen(deadline)}</span></p>
            ) : (
              <>
                <p className="leader"><span className="t-sub">Due</span><span className="text-right">{recurrence === "daily" ? "EVERY DAY" : `EVERY ${DAYS[weekday].toUpperCase()}`} BY {formatTime(cutoff)}</span></p>
                <p className="leader"><span className="t-sub">First due</span><span>{first && formatWhen(first.toISOString())}</span></p>
                <p className="leader"><span className="t-sub">Last day</span><span>{endsAt ? formatDay(endDate) : "NO END DATE"}</span></p>
              </>
            )}
            <hr className="rule" />
            <p className="leader"><span className="t-sub">Penalty</span><span className="t-pink">{usd(Math.round(dollars * 100))}</span></p>
            <p className="leader"><span className="t-sub">If missed, Casher keeps it</span><span>YES</span></p>
            <p className="leader"><span className="t-sub">Charged to</span><span>{cardLabel}</span></p>
          </div>
          <p className="t-sub !normal-case">
            {recurrence === "none"
              ? `Finish in time and nothing is charged. Miss the deadline and ${usd(Math.round(dollars * 100))} is charged to your card and Casher keeps it.`
              : `Finish in time and nothing is charged. Each time you miss a deadline, ${usd(Math.round(dollars * 100))} is charged to your card and Casher keeps it. ${endsAt ? `After ${formatDay(endDate)} no new deadlines are created.` : "Deadlines continue until you stop repeating the goal from Active goals. The deadline already open when you stop still counts."}`}{" "}
            A goal can only be removed within 10 minutes of creating it.
          </p>
        </div>
      )}

      <p className="msg t-pink" role="alert">{error && `** ${error} **`}</p>

      <div className="foot">
        <button type="button" className="key ghost center !w-auto min-w-[9em] whitespace-nowrap" onClick={step === 0 ? onCancel : () => { setError(""); setStep(step - 1); }} disabled={busy}>
          {step === 0 ? "< Main menu" : "Back"}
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
