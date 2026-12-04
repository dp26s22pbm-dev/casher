# Casher

Set a goal, a deadline and a penalty amount. Mark the goal done before the deadline and nothing happens. Miss it and your saved card is charged, and Casher keeps the penalty.

Runs on Cloudflare Workers (Next.js through OpenNext) with a D1 database. A cron trigger checks for missed goals every 5 minutes.

## The interface

The whole app lives inside the screen of an ATM. `public/atm.webp` is the photo (the original JPEG, de-blocked and upscaled 2x); `src/components/atm/AtmStage.tsx` and `src/app/globals.css` scale it so the CRT glass in the photo sits under the live screen, and every page renders inside that glass. On landscape windows the ATM body shows around the screen; on portrait phones the screen fills the window. If you swap the photo, update the glass coordinates (centre 772, 820; 535 x 436 px) and the 1493 x 2000 size in the `.atm-photo` rules.

### Sound

`public/audio` holds the background songs (any mp3 dropped in there is picked up on the next build). One song starts at random, and each time a song ends the next one is chosen at random from the others. The mute button silences it.

## Run it locally

```bash
cp .env.example .env
npm install
npm run db:local     # creates the local D1 database
npm run dev
```

Open http://localhost:3000. With no Stripe keys in `.env`, the app uses a **mock payment provider**: no card is ever charged.

To run the real Worker locally, including the cron trigger:

```bash
npm run preview
```

### Stripe (test mode)

1. Put your test keys in `.env`: `STRIPE_SECRET_KEY` (`sk_test_...`) and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (`pk_test_...`).
2. Use Stripe's test card `4242 4242 4242 4242` when adding a card.
3. Nothing real is charged until you switch to live keys.

`npm run dev` and `npm run preview` run `scripts/check-stripe-env.mjs` first. It reads `.env` and prints a warning if only one of the two keys is set: with just the secret key no card can be saved, and with just the publishable key the app stays on the mock provider. It only warns and never stops the command. It doesn't run on `build` or `deploy`, where the secret key is a Worker secret.

## Deploy to Cloudflare (casher.live)

`casher.live` must be a zone in your Cloudflare account; `wrangler.jsonc` attaches it to the Worker as a custom domain.

```bash
npx wrangler login
npx wrangler d1 create casher        # copy the database_id it prints into wrangler.jsonc and commit it (it isn't a secret)
npm run db:remote                    # applies migrations/ to the production database

npx wrangler secret put SESSION_SECRET      # a long random string
npx wrangler secret put CRON_SECRET         # another long random string
npx wrangler secret put STRIPE_SECRET_KEY   # optional; omit to stay on the mock provider

# NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is baked in at build time, so set it in .env first.
npm run deploy
```

The Worker refuses to sign sessions if `SESSION_SECRET` is missing in production.

### Automatic deploys

`.github/workflows/deploy.yml` deploys whenever something is merged to `main`: it installs, type-checks, runs the tests, applies any new D1 migrations, then builds and deploys. If the tests fail, nothing is deployed. You can also run it by hand from the repo's Actions tab.

One-time setup in GitHub (repo Settings, Secrets and variables, Actions):

1. Create a Cloudflare API token (Cloudflare dashboard, My Profile, API Tokens, Create Token, "Edit Cloudflare Workers" template) and add **Edit D1** permission if the template doesn't include it. Save it as the secret `CLOUDFLARE_API_TOKEN`.
2. Save your Cloudflare account ID (shown on the Workers & Pages overview page) as the secret `CLOUDFLARE_ACCOUNT_ID`.
3. Optional, for Stripe test or live mode: add the variable `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (a variable, not a secret; publishable keys are public).

`STRIPE_SECRET_KEY`, `SESSION_SECRET` and `CRON_SECRET` stay as Worker secrets (`npx wrangler secret put`). They live in Cloudflare and the workflow never touches them.

## How it works

- **Card on file**: a Stripe SetupIntent saves the card for off-session use.
- **Settlement**: `settleOverdueGoals` (`src/lib/settle.ts`) marks overdue goals as missed and charges the card. Each goal is claimed with an atomic status change and a Stripe idempotency key (`penalty_<goalId>`), so it can't be charged twice.
- **When it runs**: every 5 minutes from the Worker's cron trigger (`worker.ts` calls `POST /api/cron/settle` with `CRON_SECRET`), and on each dashboard load.
- **Recurring goals** (daily/weekly) have a time-of-day cutoff (and a weekday for weekly) and an optional last day (`Goal.endsAt`). The next occurrence is created when one is completed or missed, unless its deadline would fall after the last day. With no last day they repeat indefinitely.
- **No escape hatch**: a goal can only be removed within 10 minutes of creating it.
- **Stopping a repeating goal**: "Stop repeating" on the Active goals screen (`stopRepeating` in `src/lib/settle.ts`, `POST /api/goals/[id]/stop`) makes the open deadline the series' last by setting `endsAt` to it. That deadline still counts and is charged if missed; no further ones are created. It does not refund or cancel anything already settled.
- **Unpaid penalties**: a penalty whose charge fails (or that had no card to charge) stays unpaid. While any penalty is unpaid the user can't create goals, and the menu and Card screen say so. Saving a card charges every unpaid penalty to it (`retryUnpaidPenalties` in `src/lib/settle.ts`). The Stripe idempotency key is per penalty and card, so one card is never charged twice for the same penalty and a new card gets a fresh attempt. Failed charges are not retried on a schedule.
- **Charge authorization**: before a card is saved, the user ticks a checkbox next to the wording in `src/lib/consent.ts` (and Stripe adds its own mandate text under the card field). The server stores when they agreed and which wording version they saw (`User.consentAt`, `User.consentVersion`), refuses to save a card without it, and refuses to create goals until it is on record. Accounts whose card predates this are asked to authorize without re-entering the card. If you change the wording, change `CONSENT_VERSION` in the same commit.
- A failed charge or a missing card is recorded on the penalty (`failed`, `no_payment_method`) and shown in the history.
- Passwords are hashed with PBKDF2 (Web Crypto), which runs natively on Workers.

## Changing the schema

Edit `prisma/schema.prisma`, then add a new SQL file to `migrations/` (for example with `npx prisma migrate diff --from-schema-datamodel <old> --to-schema-datamodel prisma/schema.prisma --script`), apply it with `npm run db:local` and `npm run db:remote`, and run `npx prisma generate`.

## Where the money goes

Penalties are Casher's revenue. Stripe pays the charges out to **your** Stripe account. The app says so on the welcome screen, when a goal is created, on the Card screen and in the authorization wording in `src/lib/consent.ts`. Keep those in step with how you actually treat the money.

Penalties used to be attributed to a charity the user picked. The `charityId` columns on `Goal` and `Penalty` remain so those past records stay intact. They are no longer read or shown, and new rows get the default `casher`. Dropping them is a separate, irreversible change to production data.

Before going live, also look at: Stripe's rules on penalty-style charges, refund and dispute handling, how goals created under the old charity wording should be treated (the new `CONSENT_VERSION` makes existing users agree again before they create new goals, but it doesn't stop charges on goals they already have), and consent language at card setup (you're authorizing future charges).

## Tests

```bash
DATABASE_URL="file:./test.db" npx prisma db push --skip-generate
DATABASE_URL="file:./test.db" npm test
```
