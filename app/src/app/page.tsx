import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-6 py-24">
      <h1 className="text-4xl font-semibold tracking-tight">AuthLink</h1>
      <p className="text-lg text-neutral-600 dark:text-neutral-400">
        Every product carries an NFC tag that signs each tap. Tap it with your phone to see who made it, who owns it, and
        whether it&apos;s genuine.
      </p>
      <div className="flex gap-3">
        <Link href="/sign-up" className="rounded-md bg-neutral-900 px-4 py-2 text-white dark:bg-white dark:text-neutral-900">
          Create an account
        </Link>
        <Link href="/sign-in" className="rounded-md border border-neutral-300 px-4 py-2 dark:border-neutral-700">
          Sign in
        </Link>
      </div>
    </main>
  );
}
