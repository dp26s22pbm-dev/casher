"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";

const stripePromise = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
  ? loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY)
  : null;

// Stripe's field renders in its own iframe, so match the screen through its Appearance API.
const appearance = {
  theme: "night" as const,
  variables: {
    colorPrimary: "#ffab63",
    colorBackground: "#06356e",
    colorText: "#ffab63",
    colorTextSecondary: "#bfe3ff",
    colorDanger: "#ff74e4",
    fontFamily: "ui-monospace, Menlo, Consolas, monospace",
    borderRadius: "0px",
  },
};

function StripeForm({ onDone }: { onDone: () => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!stripe || !elements) return;
    setBusy(true);
    setError("");
    const { error: err, setupIntent } = await stripe.confirmSetup({ elements, redirect: "if_required" });
    if (err || !setupIntent) {
      setBusy(false);
      return setError(err?.message ?? "Card setup failed");
    }
    const res = await fetch("/api/payment/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ setupIntentId: setupIntent.id }),
    });
    setBusy(false);
    if (res.ok) onDone();
    else setError((await res.json()).error ?? "Could not save card");
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <PaymentElement />
      {error && <p className="t-pink" role="alert">** {error} **</p>}
      <button className="key center" disabled={busy || !stripe}>{busy ? "Please wait..." : "Save card"}</button>
    </form>
  );
}

export default function CardSetup({ card, onSaved }: { card: { brand: string; last4: string } | null; onSaved: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function start() {
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/payment/setup", { method: "POST" });
      const data = await res.json();
      if (!res.ok) return setError(data.error ?? "Could not start setup");
      if (data.provider === "mock") {
        // No Stripe keys configured: save a fake card so the rest of the app can be tried.
        const c = await fetch("/api/payment/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
        if (c.ok) {
          router.refresh();
          onSaved();
        } else setError("Could not save card");
        return;
      }
      if (!stripePromise) return setError("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is not set.");
      setSecret(data.clientSecret);
      setOpen(true);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-[0.9em]">
      <div className="panel leader">
        <span className="t-sub">Card on file</span>
        <span>{card ? `${card.brand.toUpperCase()} **** ${card.last4}` : "NONE"}</span>
      </div>
      {error && <p className="t-pink" role="alert">** {error} **</p>}
      {!open && (
        <button className="key center" onClick={start} disabled={busy}>
          {busy ? "Please wait..." : card ? "Replace card" : "Add card"}
        </button>
      )}
      {open && secret && stripePromise && (
        <Elements stripe={stripePromise} options={{ clientSecret: secret, appearance }}>
          <StripeForm onDone={() => { setOpen(false); router.refresh(); onSaved(); }} />
        </Elements>
      )}
    </div>
  );
}
