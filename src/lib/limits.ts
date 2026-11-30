// Stripe's fee is 2.9% + 30 cents, so tiny penalties lose a large share to fees.
export const MIN_PENALTY_DOLLARS = 5;
export const MAX_PENALTY_DOLLARS = 500;
