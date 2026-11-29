import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";
import AuthForm from "@/components/AuthForm";

export default async function Home() {
  if (await getUser()) redirect("/dashboard");
  return (
    <main className="mx-auto grid min-h-screen max-w-4xl items-center gap-10 px-6 py-12 md:grid-cols-2">
      <div>
        <h1 className="text-4xl font-semibold tracking-tight">Casher</h1>
        <p className="mt-4 text-lg text-stone-600">
          Set a goal and a deadline. Pick an amount and a cause. If you finish in time, nothing happens. If you don&apos;t,
          your card is charged and the money goes to the cause.
        </p>
      </div>
      <AuthForm />
    </main>
  );
}
