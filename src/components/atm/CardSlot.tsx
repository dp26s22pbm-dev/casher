"use client";

/**
 * The card reader in the photo, as a button. Does the same as the "Eject card" key. Only shown while signed in
 * (the Dashboard marks .atm-stage with data-session). Render inside .atm-stage.
 */
export default function CardSlot() {
  return (
    <button
      type="button"
      className="atm-slot"
      aria-label="Eject card"
      title="Eject card"
      onClick={() => window.dispatchEvent(new Event("casher:eject"))}
    />
  );
}
