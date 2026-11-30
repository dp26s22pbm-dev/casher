// The authorization a user accepts before a card is saved. Change the wording only
// together with CONSENT_VERSION: the version is stored with each acceptance, so a
// past agreement can be matched to the exact text that was shown.
export const CONSENT_VERSION = "2026-11-30";

export const CONSENT_TEXT =
  "I authorize Casher to charge this card, automatically and without further notice, " +
  "the penalty amount I set on a goal if I have not marked that goal done by its deadline. " +
  "Each charge is in US dollars and is attributed to the cause I chose for that goal. " +
  "A goal can only be removed within 10 minutes of creating it. " +
  "I can replace this card at any time, and the card on file when a deadline is missed is the card that is charged.";
