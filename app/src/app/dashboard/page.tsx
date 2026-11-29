import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSession } from "@/server/auth";

export const metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-16">
      <h1 className="text-2xl font-semibold">Dashboard</h1>
      <Suspense fallback={<p className="mt-4 text-neutral-500">Loading…</p>}>
        <Account />
      </Suspense>
    </main>
  );
}

async function Account() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return (
    <p className="mt-4 text-neutral-600 dark:text-neutral-400">
      Signed in as {session.user.name} ({session.user.email}).
    </p>
  );
}
