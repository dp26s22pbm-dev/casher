"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatClock } from "@/lib/format";

const URGENT_MS = 60_000;

export default function GoalActions({ id, removeMs, canStop, onNotice }: { id: string; removeMs: number; canStop: boolean; onNotice: (text: string) => void }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmingStop, setConfirmingStop] = useState(false);
  // Time left in the "Changed your mind?" window. Null until mounted, so the server render and the first
  // client render match. It counts down from the server's figure, not from the phone's clock.
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    if (removeMs <= 0) { setLeft(0); return; }
    const end = Date.now() + removeMs;
    const tick = () => setLeft(Math.max(0, end - Date.now()));
    tick();
    const t = setInterval(tick, 250);
    return () => clearInterval(t);
  }, [removeMs]);

  const open = left !== null && left > 0;
  useEffect(() => { if (!open) setConfirming(false); }, [open]);
  const urgent = open && left < URGENT_MS;
  const tone = urgent ? "t-pink" : "t-cyan";

  async function call(url: string, method: string, done: string) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(url, { method });
      if (res.ok) {
        onNotice(done);
        router.refresh();
      } else setError((await res.json().catch(() => null))?.error ?? "Failed");
    } catch {
      setError("Could not reach the server.");
    }
    setBusy(false);
  }

  return (
    <div className="space-y-[0.6em]">
      <div className="row" style={{ alignItems: "stretch" }}>
        <button className="key center grow whitespace-nowrap" disabled={busy} onClick={() => call(`/api/goals/${id}/complete`, "POST", "Goal marked done. Nothing charged. Your wallet says thanks.")}>Mark done</button>
        {canStop && <button className="key center ghost grow whitespace-nowrap" disabled={busy} onClick={() => { setConfirming(false); setConfirmingStop(true); }}>Stop repeating</button>}
      </div>
      {canStop && confirmingStop && (
        <div className="panel space-y-[0.5em]" style={{ borderStyle: "dashed", borderColor: "var(--pink)" }}>
          <p className="t-pink uppercase tracking-[0.06em] text-[0.9em]">Stop repeating?</p>
          <p className="t-sub">This deadline still counts, and the penalty applies if you miss it. No new deadlines are created after it.</p>
          <div className="row" style={{ alignItems: "stretch" }}>
            <button className="key center grow whitespace-nowrap" disabled={busy} onClick={() => { setConfirmingStop(false); void call(`/api/goals/${id}/stop`, "POST", "Repeating stopped. This deadline still counts."); }}>Yes, stop</button>
            <button className="key center ghost grow whitespace-nowrap" disabled={busy} onClick={() => setConfirmingStop(false)}>Cancel</button>
          </div>
        </div>
      )}
      {open && (
        <div className="panel space-y-[0.5em]" style={{ borderStyle: "dashed", borderColor: urgent ? "var(--pink)" : "var(--cyan)" }}>
          {!confirming ? (
            <>
              <p className={`${tone} uppercase tracking-[0.06em] text-[0.9em]`}>{urgent ? "Last chance to change your mind" : "Changed your mind?"}</p>
              <p className="t-sub">
                You have <span className={tone} style={{ fontSize: "1.5em", letterSpacing: "0.12em" }} role="timer" aria-label={`${formatClock(left)} left to delete this goal`}>{formatClock(left)}</span> left to delete this goal.
              </p>
              <button className="key center ghost" disabled={busy} onClick={() => { setConfirmingStop(false); setConfirming(true); }}>Delete goal</button>
            </>
          ) : (
            <>
              <p className="t-pink uppercase tracking-[0.06em] text-[0.9em]">Delete this goal?</p>
              <p className="t-sub">It is gone for good. Nothing is charged and nothing is kept. {formatClock(left)} left to decide.</p>
              <div className="row" style={{ alignItems: "stretch" }}>
                <button className="key center grow whitespace-nowrap" disabled={busy} onClick={() => call(`/api/goals/${id}`, "DELETE", "Goal deleted. We didn't see anything.")}>Yes, delete</button>
                <button className="key center ghost grow whitespace-nowrap" disabled={busy} onClick={() => setConfirming(false)}>Keep it</button>
              </div>
            </>
          )}
        </div>
      )}
      {error && <p className="t-pink" role="alert">** {error} **</p>}
    </div>
  );
}
