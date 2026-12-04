import BackgroundAudio from "@/components/BackgroundAudio";
import CardSlot from "./CardSlot";
import ScrollHint from "./ScrollHint";

/** The ATM photo with the CRT glass lined up over its screen. Everything in the app renders inside the glass. */
export default function AtmStage({ children }: { children: React.ReactNode }) {
  return (
    <div className="atm-stage">
      <div className="atm-photo" aria-hidden />
      <div className="atm-shade" aria-hidden />
      <div className="atm-housing" aria-hidden />
      <BackgroundAudio />
      <CardSlot />
      <main className="atm-glass">
        <div className="atm-screen">
          {children}
          <ScrollHint />
        </div>
      </main>
    </div>
  );
}
