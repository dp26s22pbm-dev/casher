"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AuthForm({ onCancel }: { onCancel: () => void }) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: f.get("email"), password: f.get("password") }),
      });
      if (res.ok) return router.push("/dashboard");
      setError((await res.json().catch(() => null))?.error ?? "Something went wrong");
    } catch {
      setError("Could not reach the server. Try again.");
    }
    setBusy(false);
  }

  return (
    <>
    <form onSubmit={submit} className="atm-content auth-form">
      <div className="auth-body">
      <div>
        <h1 className="t-title">Welcome to Casher</h1>
        <p className="t-sub mt-[0.3em]">Please identify yourself. This ATM is friendly.</p>
      </div>

      <div className="cols-2" role="group" aria-label="Account">
        <button type="button" className="key center" aria-pressed={mode === "signup"} onClick={() => setMode("signup")}>New account</button>
        <button type="button" className="key center" aria-pressed={mode === "login"} onClick={() => setMode("login")}>Sign in</button>
      </div>

      <div className="cols">
        <label className="field">
          <span className="t-sub">Email</span>
          <input name="email" type="email" required autoComplete="email" autoFocus className="input" />
        </label>
        <label className="field">
          <span className="t-sub">Password{mode === "signup" && " (8+ characters)"}</span>
          <input
            name="password"
            type="password"
            required
            minLength={mode === "signup" ? 8 : undefined}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            className="input"
          />
        </label>
      </div>

      <p className="msg t-pink" role="alert">{error && `** ${error} **`}</p>
      </div>

      <div className="foot foot-auth">
        <button type="button" className="key ghost foot-cancel" onClick={onCancel}>Cancel</button>
        <button className="key center auth-submit !w-auto min-w-[10em]" disabled={busy}>{busy ? "Please wait..." : mode === "signup" ? "Create account" : "Enter"}</button>
      </div>
    </form>
    {/* Phones: Cancel sits in the bottom bar, in the same spot as the Eject card key once signed in. No card has
        been inserted yet, so it must not say "Eject card". */}
    <button type="button" className="key ghost atm-eject-phone" onClick={onCancel}>Cancel</button>
    </>
  );
}
