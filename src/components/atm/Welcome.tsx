"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AuthForm from "@/components/AuthForm";

/** The idle ATM prompt, shown on every visit. Touching the screen (or pressing Enter) moves on to sign in, or straight to the main menu when a card is already in (`signedIn`). */
export default function Welcome({ signedIn = false }: { signedIn?: boolean }) {
  const router = useRouter();
  const [started, setStarted] = useState(false);
  const start = () => { if (signedIn) router.push("/dashboard"); else setStarted(true); };

  // The card reader in the photo (CardSlot) starts sign in too, but only at this idle prompt.
  useEffect(() => {
    if (started) return;
    const stage = document.querySelector<HTMLElement>(".atm-stage");
    const onSlot = start;
    stage?.setAttribute("data-slot", "insert");
    window.addEventListener("casher:slot", onSlot);
    return () => {
      stage?.removeAttribute("data-slot");
      window.removeEventListener("casher:slot", onSlot);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, signedIn]);

  if (started) return <AuthForm onCancel={() => setStarted(false)} />;

  return (
    <button
      type="button"
      onClick={start}
      autoFocus
      aria-label="Touch to start"
      className="atm-content cursor-pointer items-center justify-center text-center !gap-[1.6em] outline-none"
    >
      <span className="t-title !text-[2.1em] !leading-[1.25] !tracking-[0.14em]">
        Insert card or<br />touch to start<span className="blink">_</span>
      </span>
      <span className="t-sub max-w-[34em] space-y-[0.35em] !normal-case">
        <span className="t-cyan block !tracking-[0.2em]">CASHER</span>
        <span className="block">1. Set a goal, a deadline and a penalty.</span>
        <span className="block">2. Finish in time and nothing happens. High fives all around.</span>
        <span className="block">3. Miss it and Casher keeps your penalty. Yes, really. It does not go to charity.</span>
      </span>
    </button>
  );
}
