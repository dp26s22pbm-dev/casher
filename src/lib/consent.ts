// The authorization a user accepts before a card is saved. Change the wording only
// together with CONSENT_VERSION: the version is stored with each acceptance, so a
// past agreement can be matched to the exact text that was shown. A user whose stored
// version differs from the current one has not agreed to the current text and is asked again.
export const CONSENT_VERSION = "2026-12-03-v4";

export const CONSENT_TEXT =
  "I authorize Casher to charge the card I have on file, including a card I am saving now. " +
  "If I have not marked a goal done by its deadline, Casher may charge the penalty amount I set on that goal, automatically and without further notice. " +
  "Each charge is in US dollars. A penalty I pay is Casher's revenue. It is not a charitable donation, and Casher does not pass it to any charity. " +
  "A goal can only be removed within 10 minutes of creating it. " +
  "I can replace my card at any time, and the card on file when a deadline is missed is the card that is charged. " +
  "If that charge fails, or there is no card on file, the penalty stays unpaid: " +
  "I cannot create new goals until it is paid, and I authorize Casher to charge it to the next card I save.";

export function hasCurrentConsent(u: { consentAt: Date | null; consentVersion: string | null }): boolean {
  return !!u.consentAt && u.consentVersion === CONSENT_VERSION;
}
