import { z } from "zod";
import { isValidCharity } from "./charities";

import { MIN_PENALTY_DOLLARS, MAX_PENALTY_DOLLARS } from "./limits";

export { MIN_PENALTY_DOLLARS, MAX_PENALTY_DOLLARS };

export const goalSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).default(""),
  penaltyDollars: z.coerce
    .number()
    .min(MIN_PENALTY_DOLLARS, `The minimum penalty is $${MIN_PENALTY_DOLLARS}.`)
    .max(MAX_PENALTY_DOLLARS, `The maximum penalty is $${MAX_PENALTY_DOLLARS}.`),
  charityId: z.string().refine(isValidCharity, "Unknown charity"),
  deadline: z.coerce.date(),
  recurrence: z.enum(["none", "daily", "weekly"]).default("none"),
  // Repeating goals only: no occurrence is created with a deadline after this. Empty = never ends.
  endsAt: z.preprocess((v) => (v == null || v === "" ? null : v), z.coerce.date().nullable()),
});
