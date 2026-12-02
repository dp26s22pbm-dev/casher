"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { charityName } from "@/lib/charities";
import { usd } from "@/lib/format";
import AutoRefresh from "@/components/AutoRefresh";
import CardSetup from "@/components/CardSetup";
import GoalActions from "@/components/GoalActions";
import LocalTime from "@/components/LocalTime";
import NewGoal from "./NewGoal";

export type GoalView = {
  id: string;
  title: string;
  description: string;
  deadline: string;
  penaltyCents: number;
  charityId: string;
  recurrence: string;
  endsAt: string | null;
  status: string;
  canRemove: boolean;
  penalty: { status: string; amountCents: number; charityId: string; errorMessage: string | null } | null;
};

type Props = {
  email: string;
  card: { brand: string; last4: string } | null;
  consented: boolean;
  unpaidCents: number;
  mock: boolean;
  active: GoalView[];
  history: GoalView[];
  atStakeCents: number;
  chargedCents: number;
};

type Screen = "menu" | "goals" | "new" | "history" | "card" | "bye";

export default function Dashboard({ email, card, consented, unpaidCents, mock, active, history, atStakeCents, chargedCents }: Props) {
  const router = useRouter();
  const [screen, setScreen] = useState<Screen>("menu");
  const [notice, setNotice] = useState("");
  const cardLabel = card ? `${card.brand.toUpperCase()} **** ${card.last4}` : "NO CARD";

  const go = useCallback((s: Screen) => { setNotice(""); setScreen(s); }, []);
  const say = useCallback((text: string) => setNotice(text), []);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(id);
  }, [notice]);

  function newGoal() {
    if (!card) {
      setScreen("card");
      return say("Add a card before creating a goal.");
    }
    if (!consented) {
      setScreen("card");
      return say("Authorize charges before creating a goal.");
    }
    if (unpaidCents > 0) {
      setScreen("card");
      return say("Pay your unpaid penalty first. Save a working card.");
    }
    go("new");
  }

  async function eject() {
    setScreen("bye");
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    setTimeout(() => { router.push("/"); router.refresh(); }, 3200);
  }

  // The card reader in the photo (CardSlot, in AtmStage) ejects the card too (data-slot="eject" while signed in).
  useEffect(() => {
    const stage = document.querySelector<HTMLElement>(".atm-stage");
    const onSlot = () => { if (screen !== "bye") void eject(); };
    stage?.setAttribute("data-slot", "eject");
    window.addEventListener("casher:slot", onSlot);
    return () => {
      stage?.removeAttribute("data-slot");
      window.removeEventListener("casher:slot", onSlot);
    };
  });

  // Keyboard: 1-4 pick menu items, Escape returns to the menu.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (screen === "bye" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape" && screen !== "menu") return go("menu");
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if (screen !== "menu" || typing) return;
      if (e.key === "1") newGoal();
      if (e.key === "2") go("goals");
      if (e.key === "3") go("history");
      if (e.key === "4") go("card");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const footer = (
    <div className="foot">
      {screen === "menu" ? <span /> : <button className="key ghost" onClick={() => go("menu")}>&lt; Main menu</button>}
      <button className="key ghost foot-eject" onClick={eject}>Eject card</button>
    </div>
  );
  const status = <p className="msg t-cyan" role="status">{notice && `> ${notice.toUpperCase()}`}</p>;

  if (screen === "bye") {
    return (
      <div key="bye" className="atm-content items-center justify-center text-center">
        <p className="t-title !text-[2em] !leading-[1.3]">Please take<br />your card</p>
        <p className="t-sub">Thank you for using Casher</p>
      </div>
    );
  }

  return (
    <>
    <div key={screen} className="atm-content">
      <AutoRefresh deadlines={active.map((g) => g.deadline)} />

      {screen === "menu" && (
        <>
          <div className="row wrap" style={{ justifyContent: "space-between" }}>
            <h1 className="t-title">Main menu</h1>
            <p className="t-sub !normal-case truncate">{email}</p>
          </div>
          <div className="panel space-y-[0.3em]">
            <p className="leader"><span className="t-sub">At stake</span><span>{usd(atStakeCents)}</span></p>
            <p className="leader"><span className="t-sub">Charged so far</span><span className={chargedCents ? "t-pink" : ""}>{usd(chargedCents)}</span></p>
            <p className="leader"><span className="t-sub">Card</span><span className={card ? "" : "t-pink"}>{cardLabel}</span></p>
          </div>
          {!card && <p className="t-pink">** NO CARD ON FILE. ADD A CARD TO CREATE GOALS. **</p>}
          {card && !consented && <p className="t-pink">** CHARGES NOT AUTHORIZED. OPEN THE CARD SCREEN TO CREATE GOALS. **</p>}
          {unpaidCents > 0 && <p className="t-pink">** UNPAID PENALTY {usd(unpaidCents)}. SAVE A WORKING CARD TO PAY IT AND CREATE GOALS. **</p>}
          <div className="cols">
            <button className="key" onClick={newGoal}>1 &nbsp;New goal</button>
            <button className="key" onClick={() => go("goals")}>2 &nbsp;Active goals ({active.length})</button>
            <button className="key" onClick={() => go("history")}>3 &nbsp;History</button>
            <button className="key" onClick={() => go("card")}>4 &nbsp;Card</button>
          </div>
          {status}
          {mock && <p className="t-sub t-pink !normal-case">Mock payments: no Stripe key is set, so no card is ever charged.</p>}
          {footer}
        </>
      )}

      {screen === "goals" && (
        <>
          <h1 className="t-title">Active goals</h1>
          {active.length === 0 && <p className="t-sub">No active goals.</p>}
          {active.map((g) => (
            <div key={g.id} className="panel space-y-[0.5em]">
              <p className="text-[1.15em]">{g.title}</p>
              {g.description && <p className="t-sub !normal-case">{g.description}</p>}
              <p className="t-sub">
                Due <LocalTime iso={g.deadline} /> | <span className="t-pink">{usd(g.penaltyCents)}</span> to {charityName(g.charityId)}
                {g.recurrence !== "none" && (
                  <>
                    {` | repeats ${g.recurrence}, `}
                    {g.endsAt ? <>until <LocalTime iso={g.endsAt} dateOnly /></> : "no end date"}
                  </>
                )}
              </p>
              <GoalActions id={g.id} canRemove={g.canRemove} onNotice={say} />
            </div>
          ))}
          {status}
          <div className="foot">
            <button className="key ghost" onClick={() => go("menu")}>&lt; Main menu</button>
            <button className="key center !w-auto" onClick={newGoal}>New goal</button>
          </div>
        </>
      )}

      {screen === "new" && (
        <NewGoal
          cardLabel={cardLabel}
          onCancel={() => go("menu")}
          onDone={() => { setScreen("goals"); say("Transaction complete. Goal created."); }}
        />
      )}

      {screen === "history" && (
        <>
          <h1 className="t-title">History</h1>
          {history.length === 0 && <p className="t-sub">Nothing yet.</p>}
          {history.map((g) => (
            <div key={g.id} className="panel space-y-[0.25em]">
              <p className="leader">
                <span className="text-[1.1em]">{g.title}</span>
                <span className={g.status === "completed" ? "t-cyan" : "t-pink"}>{g.status === "completed" ? "DONE" : "MISSED"}</span>
              </p>
              <p className="t-sub"><LocalTime iso={g.deadline} /></p>
              {g.status === "missed" && g.penalty && (
                <p className="t-sub !normal-case">
                  {g.penalty.status === "succeeded" && `${usd(g.penalty.amountCents)} attributed to ${charityName(g.penalty.charityId)}`}
                  {g.penalty.status === "failed" && `Charge failed: ${g.penalty.errorMessage}`}
                  {g.penalty.status === "no_payment_method" && "No card on file"}
                </p>
              )}
            </div>
          ))}
          {footer}
        </>
      )}

      {screen === "card" && (
        <>
          <h1 className="t-title">Card</h1>
          <p className="t-sub !normal-case">Your card is charged only when a goal is missed.</p>
          {unpaidCents > 0 && <p className="t-pink">** UNPAID PENALTY {usd(unpaidCents)}. SAVE A WORKING CARD TO PAY IT. **</p>}
          <CardSetup card={card} consented={consented} onSaved={say} />
          {status}
          {mock && <p className="t-sub t-pink !normal-case">Mock payments: this saves a pretend card. Nothing is ever charged.</p>}
          {footer}
        </>
      )}
    </div>
    {/* Phones: the Eject card key is pinned in the bottom bar (beside the music button) on every page. */}
    <button className="key ghost atm-eject-phone" onClick={eject}>Eject card</button>
    </>
  );
}
