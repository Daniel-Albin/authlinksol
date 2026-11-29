"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { buttonStyles } from "./ui";

const field =
  "h-12 w-full rounded-xl border border-line-strong bg-surface px-4 text-base text-ink transition-colors duration-150 hover:border-line-hover focus:border-accent focus:outline-none aria-[invalid=true]:border-danger";

type Errors = Partial<Record<"name" | "email" | "password" | "form", string>>;

export function AuthForm({ mode }: { mode: "sign-in" | "sign-up" }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const claiming = next?.startsWith("/scan/") ?? false;
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const [as, setAs] = useState<"owner" | "brand">(params.get("as") === "brand" ? "brand" : "owner");
  const signUp = mode === "sign-up";
  // Claiming a product already says why they're here; otherwise sign-up asks.
  const choosing = signUp && !claiming;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");

    const found: Errors = {};
    if (signUp && !name) found.name = "Write your name.";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) found.email = "Write an email address with an @, like you@brand.com.";
    if (password.length < 10) found.password = signUp ? "Use at least 10 characters." : "Write your password.";
    setErrors(found);
    if (Object.keys(found).length) return;

    setPending(true);
    const { error } = signUp
      ? await authClient.signUp.email({ email, password, name })
      : await authClient.signIn.email({ email, password });
    setPending(false);
    if (error) {
      setErrors({ form: error.status === 401 ? "That email and password don’t match an account." : (error.message ?? "Something went wrong. Try again.") });
      return;
    }
    router.push(next ?? (choosing ? (as === "brand" ? "/dashboard" : "/owned") : "/start"));
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="w-full max-w-sm">
      <h1 className="text-[28px] leading-tight font-medium tracking-[-0.025em]">
        {claiming
          ? signUp ? "Create an account to claim it" : "Sign in to claim your product"
          : signUp ? "Create your account"
          : "Sign in to AuthLink"}
      </h1>
      <p className="mt-2 text-ink-soft">
        {claiming
          ? "Your account is how you prove the product is yours."
          : signUp ? (as === "brand" ? "Tag your products and see every tap." : "Claim what you buy and prove it’s yours.")
          : "See your products, or your brand’s tags and taps."}
      </p>

      {choosing && (
        <fieldset className="mt-8">
          <legend className="mb-2 text-sm font-medium text-ink-soft">I&rsquo;m here to</legend>
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-line-strong bg-surface p-1">
            {(
              [
                ["owner", "Claim what I buy"],
                ["brand", "Tag my products"],
              ] as const
            ).map(([value, label]) => (
              <label
                key={value}
                className={`flex h-10 cursor-pointer items-center justify-center rounded-lg px-3 text-center text-[15px] transition-colors duration-150 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${
                  as === value ? "bg-surface-2 text-ink ring-1 ring-line-strong" : "text-ink-soft hover:text-ink"
                }`}
              >
                <input type="radio" name="as" value={value} checked={as === value} onChange={() => setAs(value)} className="sr-only" />
                {label}
              </label>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted">Either way, one account does both.</p>
        </fieldset>
      )}

      <div className="mt-8 grid gap-5">
        {signUp && (
          <Field id="name" label="Your name" error={errors.name}>
            <input id="name" name="name" autoComplete="name" className={field} aria-invalid={!!errors.name} aria-describedby={errors.name ? "name-err" : undefined} />
          </Field>
        )}
        <Field id="email" label="Email" error={errors.email}>
          <input id="email" name="email" type="email" autoComplete="email" inputMode="email" className={field} aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-err" : undefined} />
        </Field>
        <Field id="password" label="Password" error={errors.password} hint={signUp ? "At least 10 characters." : undefined}>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={signUp ? "new-password" : "current-password"}
            className={field}
            aria-invalid={!!errors.password}
            aria-describedby={errors.password ? "password-err" : undefined}
          />
        </Field>
      </div>

      {errors.form && (
        <p role="alert" className="mt-5 text-[15px] text-danger">
          {errors.form}
        </p>
      )}

      <button type="submit" disabled={pending} className={`${buttonStyles.primary} mt-7 w-full`}>
        {pending ? (signUp ? "Creating your account…" : "Signing in…") : signUp ? "Create account" : "Sign in"}
      </button>

      <p className="mt-6 text-[15px] text-muted">
        {signUp ? (
          <>
            Already have an account?{" "}
            <Link href={next ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in"} className="text-ink underline">
              Sign in
            </Link>
          </>
        ) : (
          <>
            New to AuthLink?{" "}
            <Link href={next ? `/sign-up?next=${encodeURIComponent(next)}` : "/sign-up"} className="text-ink underline">
              Create an account
            </Link>
          </>
        )}
      </p>
    </form>
  );
}

/** Only same-site paths, so a crafted link can't bounce someone to another site after sign-in. */
function safeNext(value: string | null): string | null {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : null;
}

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium text-ink-soft">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-err`} className="text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p className="text-sm text-muted">{hint}</p>
      ) : null}
    </div>
  );
}
