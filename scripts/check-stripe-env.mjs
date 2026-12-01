// Warns when only one of the two Stripe keys is set. Never fails the command it runs before.
// Run before `dev` and `preview`, where both keys come from .env. Not run before `build` or
// `deploy`: there the secret key is a Worker secret, so it is not expected in the build environment.
import { readFileSync } from "node:fs";

function fromDotenv() {
  const out = {};
  try {
    for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!m || m[1].startsWith("#")) continue;
      out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
    }
  } catch {
    // No .env file: fall back to the process environment alone.
  }
  return out;
}

const env = { ...fromDotenv(), ...process.env };
const secret = (env.STRIPE_SECRET_KEY ?? "").trim();
const publishable = (env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "").trim();

if (secret && !publishable) {
  console.warn("\n[stripe] STRIPE_SECRET_KEY is set but NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is not.\n" +
    "         The Card screen will show \"NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is not set\" and no card can be saved.\n");
} else if (!secret && publishable) {
  console.warn("\n[stripe] NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is set but STRIPE_SECRET_KEY is not.\n" +
    "         The app will use the mock payment provider and save a fake Visa 4242 instead of the card entered.\n");
}
