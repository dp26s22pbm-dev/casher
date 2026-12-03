"use client";
import { useEffect, useRef, useState } from "react";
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
  let msg = "Card accepted. Charges authorized. Go forth and finish things.";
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

type Saved = { setupIntentId?: string };

/**
 * Two steps: card details, then the authorization for that card. Nothing is saved until the
 * second step is confirmed. The Stripe field stays mounted (hidden) during step 2 because
 * confirmSetup needs it.
 */
function Flow({
  card,
  detailsSlot,
  canContinue,
  prepare,
  onCancel,
  onDone,
}: {
  card: { brand: string; last4: string } | null;
  detailsSlot: React.ReactNode;
  canContinue: boolean;
  prepare: () => Promise<Saved | { error: string }>;
  onCancel: () => void;
  onDone: (retry: Retry) => void;
}) {
  const [part, setPart] = useState<"details" | "terms">("details");
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  // The screen scrolls inside .atm-content, which keeps its scroll position when the step
  // changes. Start each step at the top.
  useEffect(() => {
    topRef.current?.closest(".atm-content")?.scrollTo({ top: 0 });
  }, [part]);

  async function save() {
    setBusy(true);
    setError("");
    try {
      const r = await prepare();
      if ("error" in r) return setError(r.error);
      const res = await fetch("/api/payment/confirm", {
        method: "POST",
        headers: json,
        body: JSON.stringify({ setupIntentId: r.setupIntentId, consent: true }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok) onDone(data?.retry ?? null);
      else setError(data?.error ?? "Could not save card");
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3" ref={topRef}>
      {error && <p className="t-pink" role="alert">** {error} **</p>}

      <div hidden={part !== "details"} className="space-y-3">
        <p className="t-sub">
          Step 1 of 2. {card
            ? `Enter the NEW card. ${card.brand.toUpperCase()} **** ${card.last4} stays on file until the new card is saved.`
            : "Enter your card."}
        </p>
        {detailsSlot}
        <div className="row">
          <button type="button" className="key ghost !w-auto" onClick={onCancel}>Cancel</button>
          <button type="button" className="key center grow" disabled={!canContinue} onClick={() => { setError(""); setPart("terms"); }}>
            Continue to authorization
          </button>
        </div>
      </div>

      {part === "terms" && (
        <>
          <p className="t-sub">Step 2 of 2. The authorization below applies to the new card. Nothing is saved until you press Save card.</p>
          <ConsentBox title={card ? "New card authorization" : "Charge authorization"} agreed={agreed} onToggle={() => setAgreed((a) => !a)} />
          <div className="row">
            <button type="button" className="key ghost !w-auto" onClick={() => { setPart("details"); setAgreed(false); setError(""); }} disabled={busy}>Back</button>
            <button type="button" className="key center grow" onClick={save} disabled={!agreed || busy}>
              {busy ? "Please wait..." : "Save card"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Real Stripe: the card field, then confirmSetup once the user has authorized. */
function StripeFlow(props: { card: { brand: string; last4: string } | null; onCancel: () => void; onDone: (retry: Retry) => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [complete, setComplete] = useState(false);

  async function prepare(): Promise<Saved | { error: string }> {
    if (!stripe || !elements) return { error: "Card form is still loading" };
    const { error: err, setupIntent } = await stripe.confirmSetup({ elements, redirect: "if_required" });
    if (err || !setupIntent) return { error: err?.message ?? "Card setup failed" };
    return { setupIntentId: setupIntent.id };
  }

  return (
    <Flow
      {...props}
      canContinue={complete && !!stripe}
      prepare={prepare}
      // Stripe adds its own mandate text for saved cards.
      detailsSlot={<PaymentElement options={{ terms: { card: "always" }, wallets: { link: "never" } }} onChange={(e) => setComplete(e.complete)} />}
    />
  );
}

/** No Stripe keys: there is no card to enter, so step 1 only says so. */
function MockFlow(props: { card: { brand: string; last4: string } | null; onCancel: () => void; onDone: (retry: Retry) => void }) {
  return (
    <Flow
      {...props}
      canContinue
      prepare={async () => ({})}
      detailsSlot={<p className="t-sub t-pink !normal-case">Mock payments: no card details are needed. A pretend card is saved. Nothing is ever charged.</p>}
    />
  );
}

export default function CardSetup({
  card,
  consented,
  termsUpdated,
  onSaved,
}: {
  card: { brand: string; last4: string } | null;
  consented: boolean;
  termsUpdated: boolean;
  onSaved: (message: string) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const [mock, setMock] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // A card saved before consent was recorded: agree without replacing it.
  const needsConsentOnly = !!card && !consented;

  function close() {
    setOpen(false);
    setSecret(null);
    setMock(false);
    setError("");
  }

  function finished(message: string) {
    close();
    setAgreed(false);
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

  /** Open the card details step. Asks the server for a Stripe SetupIntent first. */
  async function start() {
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/payment/setup", { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok) return setError(data?.error ?? "Could not start setup");
      if (data.provider === "mock") {
        setMock(true);
      } else {
        if (!stripePromise) return setError("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is not set.");
        setSecret(data.clientSecret);
      }
      setOpen(true);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const done = (retry: Retry) => finished(savedMessage(retry));

  return (
    <div className="space-y-[0.9em]">
      <div className="panel leader">
        <span className="t-sub">{card && open ? "Current card" : "Card on file"}</span>
        <span>{card ? `${card.brand.toUpperCase()} **** ${card.last4}` : "NONE"}</span>
      </div>
      {error && !open && <p className="t-pink" role="alert">** {error} **</p>}

      {!open && needsConsentOnly && (
        <>
          <p className="t-pink">
            {termsUpdated
              ? "** OUR TERMS CHANGED: MISSED-GOAL PENALTIES NOW GO TO CASHER, NOT TO CHARITY. READ BELOW AND AGREE AGAIN TO CREATE GOALS. **"
              : "** AUTHORIZE CHARGES TO CREATE GOALS. **"}
          </p>
          <ConsentBox title="Charge authorization" agreed={agreed} onToggle={() => setAgreed((a) => !a)} />
          <button className="key center" onClick={authorizeExisting} disabled={!agreed || busy}>
            {busy ? "Please wait..." : "Authorize charges"}
          </button>
          <button className="key ghost center" onClick={start} disabled={busy}>
            {busy ? "Please wait..." : "Replace card"}
          </button>
        </>
      )}

      {!open && !needsConsentOnly && (
        <button className="key center" onClick={start} disabled={busy}>
          {busy ? "Please wait..." : card ? "Replace card" : "Add card"}
        </button>
      )}

      {open && mock && <MockFlow card={card} onCancel={close} onDone={done} />}

      {open && secret && stripePromise && (
        <Elements stripe={stripePromise} options={{ clientSecret: secret, appearance }}>
          <StripeFlow card={card} onCancel={close} onDone={done} />
        </Elements>
      )}
    </div>
  );
}
