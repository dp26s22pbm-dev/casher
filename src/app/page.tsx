import { getUser } from "@/lib/auth";
import Welcome from "@/components/atm/Welcome";

export default async function Home() {
  // The splash always shows. A signed-in user touching it goes straight to the main menu instead of signing in again.
  return <Welcome signedIn={!!(await getUser())} />;
}
