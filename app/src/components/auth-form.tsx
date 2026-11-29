"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    const { error } =
      mode === "sign-up"
        ? await authClient.signUp.email({ email, password, name: String(form.get("name")) })
        : await authClient.signIn.email({ email, password });
    setPending(false);
    if (error) return setError(error.message ?? "Something went wrong");
    router.push("/dashboard");
    router.refresh();
  }

  const input = "rounded-md border border-neutral-300 bg-transparent px-3 py-2 dark:border-neutral-700";
  return (
    <form onSubmit={onSubmit} className="flex w-full max-w-sm flex-col gap-3">
      <h1 className="mb-2 text-2xl font-semibold">{mode === "sign-up" ? "Create an account" : "Sign in"}</h1>
      {mode === "sign-up" && <input name="name" placeholder="Name" required className={input} autoComplete="name" />}
      <input name="email" type="email" placeholder="Email" required className={input} autoComplete="email" />
      <input
        name="password"
        type="password"
        placeholder="Password"
        required
        minLength={10}
        className={input}
        autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
      />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button disabled={pending} className="rounded-md bg-neutral-900 px-4 py-2 text-white disabled:opacity-50 dark:bg-white dark:text-neutral-900">
        {pending ? "…" : mode === "sign-up" ? "Create account" : "Sign in"}
      </button>
      <p className="text-sm text-neutral-500">
        {mode === "sign-up" ? (
          <>Have an account? <Link href="/sign-in" className="underline">Sign in</Link></>
        ) : (
          <>New here? <Link href="/sign-up" className="underline">Create an account</Link></>
        )}
      </p>
    </form>
  );
}
