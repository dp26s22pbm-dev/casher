import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import Welcome from "@/components/atm/Welcome";

export default async function Home() {
  if (await getUser()) redirect("/dashboard");
  return <Welcome />;
}
