// Settle overdue goals against a plain SQLite file (DATABASE_URL), e.g. a test database.
// Production settlement runs in the Worker's cron trigger (see worker.ts).
import { PrismaClient } from "@prisma/client";
import { getPaymentProvider } from "../src/lib/payments";
import { settleOverdueGoals } from "../src/lib/settle";

const db = new PrismaClient();
settleOverdueGoals(db, getPaymentProvider())
  .then((r) => console.log(`Settled ${r.length} goal(s)`, r))
  .finally(() => db.$disconnect());
