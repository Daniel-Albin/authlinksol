"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { addTagsAction, createBrandAction, createProductAction, publishBrandAction, publishTagsAction, setTagStatusAction, type FormState } from "@/app/dashboard/actions";
import { authClient } from "@/lib/auth-client";
import { buttonStyles } from "./ui";

const links = [
  { href: "/dashboard", label: "Overview", exact: true },
  { href: "/dashboard/products", label: "Products" },
  { href: "/dashboard/tags", label: "Tags" },
];

/** The dashboard's links; `path` marks the current one (null while the URL isn't known yet). */
export function NavLinks({ path }: { path: string | null }) {
  return (
    <nav aria-label="Dashboard" className="flex gap-1 md:flex-col">
      {links.map((l) => {
        const on = path !== null && (l.exact ? path === l.href : path.startsWith(l.href));
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={on ? "page" : undefined}
            className={`rounded-lg px-3 py-2 text-[15px] transition-colors duration-150 ${on ? "bg-surface-2 text-ink" : "text-ink-soft hover:bg-surface hover:text-ink"}`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Reads the URL, so the layout renders it inside <Suspense> with <NavLinks path={null} /> as the fallback. */
export function DashNav() {
  return <NavLinks path={usePathname()} />;
}

export function SignOut() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await authClient.signOut();
        router.push("/");
        router.refresh();
      }}
      className="text-sm text-muted transition-colors hover:text-ink disabled:opacity-50"
    >
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}

export function SubmitButton({ children, pending: pendingLabel, variant = "primary", className = "" }: { children: React.ReactNode; pending: string; variant?: keyof typeof buttonStyles; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${buttonStyles[variant]} ${className}`}>
      {pending ? pendingLabel : children}
    </button>
  );
}

export const inputClass =
  "h-12 w-full rounded-xl border border-line-strong bg-surface px-4 text-base text-ink transition-colors duration-150 hover:border-line-hover focus:border-accent focus:outline-none aria-[invalid=true]:border-danger";

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: React.ReactNode; children: React.ReactNode }) {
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

const err = (s: FormState, k: string) => s?.fieldErrors?.[k];
const describedBy = (s: FormState, k: string) => (err(s, k) ? `${k}-err` : undefined);

/** First run: the brand's name and the address its tags will point to. */
export function BrandSetupForm({ appUrl }: { appUrl: string }) {
  const [state, action] = useActionState(createBrandAction, undefined);
  const [name, setName] = useState(state?.values?.name ?? "");
  const [slug, setSlug] = useState(state?.values?.slug ?? "");
  const [slugEdited, setSlugEdited] = useState(Boolean(state?.values?.slug));
  const auto = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const shown = slugEdited ? slug : auto;
  const host = appUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");

  return (
    <form action={action} noValidate className="grid max-w-md gap-5">
      <Field id="name" label="Brand name" error={err(state, "name")}>
        <input id="name" name="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="organization" className={inputClass} aria-invalid={!!err(state, "name")} aria-describedby={describedBy(state, "name")} />
      </Field>
      <Field
        id="slug"
        label="Tag address"
        error={err(state, "slug")}
        hint={
          <>
            Every tag will open <span className="font-mono text-ink-soft">{host}/t/{shown || "your-brand"}</span>. It can&rsquo;t change once tags are made.
          </>
        }
      >
        <input
          id="slug"
          name="slug"
          value={shown}
          onChange={(e) => {
            setSlugEdited(true);
            setSlug(e.target.value.toLowerCase());
          }}
          autoCapitalize="none"
          spellCheck={false}
          className={`${inputClass} font-mono text-[15px]`}
          aria-invalid={!!err(state, "slug")}
          aria-describedby={describedBy(state, "slug")}
        />
      </Field>
      <div>
        <SubmitButton pending="Setting up your brand…">Set up brand</SubmitButton>
      </div>
    </form>
  );
}

export function ProductForm() {
  const [state, action] = useActionState(createProductAction, undefined);
  const v = state?.values ?? {};
  return (
    <form action={action} noValidate className="grid max-w-lg gap-5">
      <Field id="name" label="Product name" error={err(state, "name")}>
        <input id="name" name="name" defaultValue={v.name} className={inputClass} aria-invalid={!!err(state, "name")} aria-describedby={describedBy(state, "name")} />
      </Field>
      <Field id="sku" label="Product code (SKU)" error={err(state, "sku")} hint="Optional. Your code for this exact version, like RSJ-24. Shoppers see it as the product code.">
        <input id="sku" name="sku" defaultValue={v.sku} autoCapitalize="characters" className={`${inputClass} font-mono text-[15px]`} aria-invalid={!!err(state, "sku")} aria-describedby={describedBy(state, "sku")} />
      </Field>
      <Field id="description" label="Description" error={err(state, "description")} hint="Optional. One or two sentences shoppers see after a tap.">
        <textarea
          id="description"
          name="description"
          defaultValue={v.description}
          rows={3}
          className={`${inputClass} h-auto py-3 leading-relaxed`}
          aria-invalid={!!err(state, "description")}
          aria-describedby={describedBy(state, "description")}
        />
      </Field>
      <div>
        <SubmitButton pending="Adding product…">Add product</SubmitButton>
      </div>
    </form>
  );
}

export function AddTagsForm({ productId, suggestedPrefix }: { productId: string; suggestedPrefix: string }) {
  const [state, action] = useActionState(addTagsAction, undefined);
  const v = state?.values ?? {};
  return (
    <form action={action} noValidate className="grid gap-4 sm:grid-cols-[8rem_10rem_auto] sm:items-start">
      <input type="hidden" name="productId" value={productId} />
      <Field id="count" label="How many" error={err(state, "count")}>
        <input id="count" name="count" defaultValue={v.count ?? "10"} inputMode="numeric" className={`${inputClass} tabular`} aria-invalid={!!err(state, "count")} aria-describedby={describedBy(state, "count")} />
      </Field>
      <Field id="prefix" label="Serial prefix" error={err(state, "prefix")}>
        <input id="prefix" name="prefix" defaultValue={v.prefix ?? suggestedPrefix} autoCapitalize="characters" className={`${inputClass} font-mono text-[15px] uppercase`} aria-invalid={!!err(state, "prefix")} aria-describedby={describedBy(state, "prefix")} />
      </Field>
      <div className="sm:pt-7">
        <SubmitButton pending="Adding tags…">Add tags</SubmitButton>
      </div>
      {state?.error && <p className="text-sm text-danger sm:col-span-3">{state.error}</p>}
    </form>
  );
}

/** One button that writes to Solana, with its error shown beside it. */
export function PublishBrandButton() {
  const [state, action] = useActionState(publishBrandAction, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <SubmitButton pending="Publishing on Solana…">Publish on Solana</SubmitButton>
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
    </form>
  );
}

export function PublishTagsButton({ productId, count }: { productId: string; count: number }) {
  const [state, action] = useActionState(publishTagsAction, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="productId" value={productId} />
      <SubmitButton pending={`Publishing ${count} ${count === 1 ? "tag" : "tags"}…`}>
        Publish {count} {count === 1 ? "tag" : "tags"} on Solana
      </SubmitButton>
      {state?.error && <p className="text-sm text-danger">{state.error}</p>}
    </form>
  );
}

/** Report stolen, clear it or revoke, with Solana's answer shown under the button. */
export function TagStatusButton({
  tagId,
  intent,
  children,
  pending,
  variant = "secondary",
  className = "",
}: {
  tagId: string;
  intent: "stolen" | "clear" | "revoke";
  children: React.ReactNode;
  pending: string;
  variant?: keyof typeof buttonStyles;
  className?: string;
}) {
  const [state, action] = useActionState(setTagStatusAction, undefined);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="tagId" value={tagId} />
      <input type="hidden" name="intent" value={intent} />
      <div>
        <SubmitButton variant={variant} pending={pending} className={className}>
          {children}
        </SubmitButton>
      </div>
      {state?.error && <p className="max-w-xs text-sm text-danger">{state.error}</p>}
    </form>
  );
}
