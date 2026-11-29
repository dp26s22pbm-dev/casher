import { db } from "../src/lib/db";
import { getPaymentProvider } from "../src/lib/payments";
import { settleOverdueGoals } from "../src/lib/settle";

settleOverdueGoals(db, getPaymentProvider())
  .then((r) => console.log(`Settled ${r.length} goal(s)`, r))
  .finally(() => db.$disconnect());
