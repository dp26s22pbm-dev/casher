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
      className="atm-content cursor-pointer items-center justify-center text-center outline-none"
      style={{ gap: "6cqw", textShadow: "none" }}
    >
      <span className="absolute left-0 right-0 text-center" style={{ top: "5cqw", fontSize: "3.3cqw", letterSpacing: "0.3em", color: "#ffab63" }}>
        WELCOME
      </span>
      <span
        className="block leading-none"
        style={{ fontSize: "20cqw", letterSpacing: "0.025em", color: "#1fe0c8", textShadow: "0 0 0.22em rgba(31,224,200,0.7), 0 0 0.03em #1fe0c8" }}
      >
        CASHER
      </span>
      <span className="block" style={{ fontSize: "5.5cqw", lineHeight: 1.45, color: "#ff74e4", textShadow: "0 0 0.4em rgba(255,116,228,0.5)" }}>
        complete your goals<br />save your cash
      </span>
      <span className="absolute left-0 right-0 text-center" style={{ bottom: "7cqw", fontSize: "3.8cqw", letterSpacing: "0.2em", color: "#ffab63" }}>
        TOUCH TO BEGIN<span className="blink">&#9646;</span>
      </span>
    </button>
  );
}
