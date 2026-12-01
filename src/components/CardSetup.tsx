"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { CONSENT_TEXT } from "@/lib/consent";
import { usd } from "@/lib/format";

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

const json = { "Content-Type": "application/json" };

type Retry = { paidCents: number; failedCents: number; error: string | null } | null;

/** What to tell the user after a card is saved, including any unpaid penalty that was retried. */
function savedMessage(r: Retry) {
  let msg = "Card accepted. Charges authorized.";
  if (r && r.paidCents > 0) msg += ` Unpaid penalty of ${usd(r.paidCents)} charged.`;
  if (r && r.failedCents > 0) msg += ` Unpaid penalty of ${usd(r.failedCents)} could not be charged: ${r.error ?? "declined"}.`;
  return msg;
}

function ConsentBox({ title, agreed, onToggle }: { title: string; agreed: boolean; onToggle: () => void }) {
  return (
    <div className="panel space-y-[0.6em]">
      <p className="t-title !text-[1.05em]">{title}</p>
      <p className="t-sub !normal-case">{CONSENT_TEXT}</p>
      <button type="button" className="key" role="checkbox" aria-checked={agreed} onClick={onToggle}>
        [{agreed ? "X" : " "}] &nbsp;I agree
      </button>
    </div>
  );
}

function StripeForm({ onDone, replacing }: { onDone: (retry: Retry) => void; replacing: boolean }) {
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
      headers: json,
      body: JSON.stringify({ setupIntentId: setupIntent.id, consent: true }),
    });
    setBusy(false);
    const data = await res.json().catch(() => null);
    if (res.ok) onDone(data?.retry ?? null);
    else setError(data?.error ?? "Could not save card");
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {replacing && <p className="t-sub">Step 2 of 2. Enter the NEW card. It replaces the current card once saved.</p>}
      {/* Stripe adds its own mandate text for saved cards. */}
      <PaymentElement options={{ terms: { card: "always" } }} />
      {error && <p className="t-pink" role="alert">** {error} **</p>}
      <button className="key center" disabled={busy || !stripe}>{busy ? "Please wait..." : "Save card"}</button>
    </form>
  );
}

type Step = "idle" | "terms" | "form";

export default function CardSetup({
  card,
  consented,
  onSaved,
}: {
  card: { brand: string; last4: string } | null;
  consented: boolean;
  onSaved: (message: string) => void;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("idle");
  const [agreed, setAgreed] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // A card saved before consent was recorded: agree without replacing it.
  const needsConsentOnly = !!card && !consented;

  function finished(message: string) {
    setStep("idle");
    setAgreed(false);
    setSecret(null);
    router.refresh();
    onSaved(message);
  }

  async function authorizeExisting() {
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/payment/consent", { method: "POST", headers: json, body: JSON.stringify({ consent: true }) });
      if (res.ok) finished("Charges authorized.");
      else setError((await res.json().catch(() => null))?.error ?? "Could not record authorization");
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function start() {
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/payment/setup", { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok) return setError(data?.error ?? "Could not start setup");
      if (data.provider === "mock") {
        // No Stripe keys configured: save a fake card so the rest of the app can be tried.
        const c = await fetch("/api/payment/confirm", { method: "POST", headers: json, body: JSON.stringify({ consent: true }) });
        const saved = await c.json().catch(() => null);
        if (c.ok) finished(savedMessage(saved?.retry ?? null));
        else setError(saved?.error ?? "Could not save card");
        return;
      }
      if (!stripePromise) return setError("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is not set.");
      setSecret(data.clientSecret);
      setStep("form");
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-[0.9em]">
      <div className="panel leader">
        <span className="t-sub">{card && step !== "idle" ? "Current card" : "Card on file"}</span>
        <span>{card ? `${card.brand.toUpperCase()} **** ${card.last4}` : "NONE"}</span>
      </div>
      {error && <p className="t-pink" role="alert">** {error} **</p>}

      {step === "idle" && needsConsentOnly && (
        <>
          <p className="t-pink">** AUTHORIZE CHARGES TO CREATE GOALS. **</p>
          <ConsentBox title="Charge authorization" agreed={agreed} onToggle={() => setAgreed((a) => !a)} />
          <button className="key center" onClick={authorizeExisting} disabled={!agreed || busy}>
            {busy ? "Please wait..." : "Authorize charges"}
          </button>
          <button className="key ghost center" onClick={() => { setAgreed(false); setError(""); setStep("terms"); }} disabled={busy}>
            Replace card
          </button>
        </>
      )}

      {step === "idle" && !needsConsentOnly && (
        <button className="key center" onClick={() => setStep("terms")}>
          {card ? "Replace card" : "Add card"}
        </button>
      )}

      {step === "terms" && (
        <>
          {card && (
            <p className="t-sub">
              Step 1 of 2. You are adding a NEW card. {card.brand.toUpperCase()} **** {card.last4} stays on file until the new card is saved.
              The authorization below applies to the new card, not the current one.
            </p>
          )}
          <ConsentBox title={card ? "New card authorization" : "Add card"} agreed={agreed} onToggle={() => setAgreed((a) => !a)} />
          <div className="row">
            <button className="key ghost !w-auto" onClick={() => { setStep("idle"); setAgreed(false); setError(""); }} disabled={busy}>Cancel</button>
            <button className="key center grow" onClick={start} disabled={!agreed || busy}>
              {busy ? "Please wait..." : "Continue to card details"}
            </button>
          </div>
        </>
      )}

      {step === "form" && secret && stripePromise && (
        <Elements stripe={stripePromise} options={{ clientSecret: secret, appearance }}>
          <StripeForm replacing={!!card} onDone={(retry) => finished(savedMessage(retry))} />
        </Elements>
      )}
    </div>
  );
}
