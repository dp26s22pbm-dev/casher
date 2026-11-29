"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function GoalActions({ id, canRemove }: { id: string; canRemove: boolean }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function call(url: string, method: string) {
    setBusy(true);
    setError("");
    const res = await fetch(url, { method });
    setBusy(false);
    if (res.ok) router.refresh();
    else setError((await res.json()).error ?? "Failed");
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <button className="btn" disabled={busy} onClick={() => call(`/api/goals/${id}/complete`, "POST")}>Mark done</button>
        {canRemove && <button className="btn-ghost" disabled={busy} onClick={() => call(`/api/goals/${id}`, "DELETE")}>Remove</button>}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
