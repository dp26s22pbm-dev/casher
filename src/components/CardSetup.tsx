"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";

const stripePromise = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
  ? loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY)
  : null;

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
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button className="btn" disabled={busy || !stripe}>Save card</button>
    </form>
  );
}

export default function CardSetup({ card }: { card: { brand: string; last4: string } | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function start() {
    setError("");
    const res = await fetch("/api/payment/setup", { method: "POST" });
    const data = await res.json();
    if (!res.ok) return setError(data.error ?? "Could not start setup");
    if (data.provider === "mock") {
      // No Stripe keys configured: save a fake card so the rest of the app can be tried.
      const c = await fetch("/api/payment/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      if (c.ok) router.refresh();
      return;
    }
    if (!stripePromise) return setError("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is not set.");
    setSecret(data.clientSecret);
    setOpen(true);
  }

  return (
    <div className="card">
      <div className="flex items-center justify-between">
        <div>
          <p className="label !mb-0">Payment method</p>
          <p className="mt-1 text-sm">{card ? `${card.brand.toUpperCase()} ending ${card.last4}` : "No card on file"}</p>
        </div>
        {!open && <button className="btn-ghost" onClick={start}>{card ? "Replace card" : "Add card"}</button>}
      </div>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      {open && secret && stripePromise && (
        <div className="mt-4">
          <Elements stripe={stripePromise} options={{ clientSecret: secret }}>
            <StripeForm onDone={() => { setOpen(false); router.refresh(); }} />
          </Elements>
        </div>
      )}
    </div>
  );
}
