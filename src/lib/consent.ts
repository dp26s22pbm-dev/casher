// The authorization a user accepts before a card is saved. Change the wording only
// together with CONSENT_VERSION: the version is stored with each acceptance, so a
// past agreement can be matched to the exact text that was shown. A user whose stored
// version differs from the current one has not agreed to the current text and is asked again.
export const CONSENT_VERSION = "2026-12-03-v5";

export const CONSENT_TEXT =
  "I authorize Casher to automatically charge my card on file (including the card I am saving now) in US dollars whenever I fail to mark a goal done by its deadline. " +
  "Casher will charge the penalty amount I set for that goal without further notice, and retains all penalties as revenue. " +
  "Goals can only be removed within 10 minutes of creation. " +
  "I can replace my card at any time; the card on file at the time of a missed deadline will be charged. " +
  "If a charge fails or no card is on file, my account carries an unpaid balance, blocking me from creating new goals until it is paid, and I authorize Casher to charge that balance to the next card I save.";

export function hasCurrentConsent(u: { consentAt: Date | null; consentVersion: string | null }): boolean {
  return !!u.consentAt && u.consentVersion === CONSENT_VERSION;
}
