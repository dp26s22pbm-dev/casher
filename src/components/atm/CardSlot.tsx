"use client";

/**
 * The card reader in the photo, as a button. Signed in it does the same as the "Eject card" key; at the idle prompt
 * it does the same as touching the screen. Whichever screen is live marks .atm-stage with data-slot and handles
 * the "casher:slot" event; with no data-slot the button is hidden. Render inside .atm-stage.
 */
export default function CardSlot() {
  return (
    <button
      type="button"
      className="atm-slot"
      aria-label="Card reader"
      title="Card reader"
      onClick={() => window.dispatchEvent(new Event("casher:slot"))}
    />
  );
}
