# Casher

Set a goal, a deadline, a penalty amount and a cause. Mark the goal done before the deadline and nothing happens. Miss it and your saved card is charged, with the penalty recorded against the cause you picked.

## Run it

```bash
cp .env.example .env
npm install
npm run db:push
npm run dev
```

With no Stripe keys in `.env`, the app uses a **mock payment provider**: no card is ever charged, which is handy for trying the flow.

### Stripe (test mode)

1. Put your test keys in `.env`: `STRIPE_SECRET_KEY` (`sk_test_...`) and `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (`pk_test_...`).
2. Use Stripe's test card `4242 4242 4242 4242` when adding a card.
3. Nothing real is charged until you switch to live keys.

## How it works

- **Card on file**: a Stripe SetupIntent saves the card for off-session use.
- **Settlement**: `settleOverdueGoals` (`src/lib/settle.ts`) marks overdue goals as missed and charges the card. Each goal is claimed with an atomic status change and a Stripe idempotency key (`penalty_<goalId>`), so it can never be charged twice.
- **When it runs**: on every dashboard load (fine for development), and via `POST /api/cron/settle` with `Authorization: Bearer $CRON_SECRET`. In production, call that endpoint from a scheduler every few minutes. `npm run settle` does the same from the command line.
- **Recurring goals** (daily/weekly) create the next occurrence when completed or missed.
- **No escape hatch**: a goal can only be removed within 10 minutes of creating it.
- A failed charge or a missing card is recorded on the penalty (`failed`, `no_payment_method`) and shown in the history.

## Where the money goes

Stripe pays the charges out to **your** Stripe account. The app records which cause each penalty belongs to, but it doesn't disburse to the organizations. Passing money to charities automatically needs either a donation API (for example Every.org or The Giving Block) or Stripe Connect with each recipient onboarded. Paying money onward to individuals can bring money-transmission rules into play, so check that before building it.

Before going live, also look at: Stripe's rules on penalty-style charges, refund and dispute handling, and consent language at card setup (you're authorizing future charges).

## Tests

```bash
DATABASE_URL="file:./test.db" npx prisma db push --skip-generate
DATABASE_URL="file:./test.db" npm test
```
