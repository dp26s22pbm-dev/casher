"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function GoalActions({ id, canRemove, onNotice }: { id: string; canRemove: boolean; onNotice: (text: string) => void }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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
    <div className="space-y-[0.4em]">
      <div className="row wrap">
        <button className="key center !w-auto" disabled={busy} onClick={() => call(`/api/goals/${id}/complete`, "POST", "Goal marked done. Nothing charged. Your wallet says thanks.")}>Mark done</button>
        {canRemove && <button className="key center ghost !w-auto" disabled={busy} onClick={() => call(`/api/goals/${id}`, "DELETE", "Goal removed. We didn't see anything.")}>Remove</button>}
      </div>
      {error && <p className="t-pink" role="alert">** {error} **</p>}
    </div>
  );
}
