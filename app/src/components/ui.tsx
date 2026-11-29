import Link from "next/link";

/** The stack mark, as on the landing page and the favicon. */
export function Mark({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <rect x="2" y="2.5" width="20" height="5.5" rx="2.75" />
      <rect x="2" y="9.25" width="14" height="5.5" rx="2.75" />
      <rect x="2" y="16" width="8" height="5.5" rx="2.75" />
    </svg>
  );
}

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 text-[17px] font-medium tracking-tight text-ink">
      <Mark className="size-5 text-genuine" />
      AuthLink
    </Link>
  );
}

const base =
  "inline-flex h-11 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-medium transition-[background-color,transform] duration-150 ease-out active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50";

export const buttonStyles = {
  primary: `${base} bg-accent text-accent-ink hover:bg-accent-hover`,
  secondary: `${base} bg-surface-2 text-ink hover:bg-surface-3`,
};

export function ButtonLink({
  href,
  variant = "primary",
  children,
  className = "",
  prefetch,
}: {
  href: string;
  variant?: keyof typeof buttonStyles;
  children: React.ReactNode;
  className?: string;
  prefetch?: boolean;
}) {
  return (
    <Link href={href} prefetch={prefetch} className={`${buttonStyles[variant]} ${className}`}>
      {children}
    </Link>
  );
}

export type Tone = "genuine" | "caution" | "danger";

export const toneText: Record<Tone, string> = { genuine: "text-genuine", caution: "text-caution", danger: "text-danger" };

export function VerdictIcon({ tone, className = "size-9" }: { tone: Tone; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} flex-none`} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      {tone === "genuine" && <path d="m7.5 12.5 3 3 6-6.5" />}
      {tone === "caution" && <path d="M12 7v6M12 16.5v.5" />}
      {tone === "danger" && <path d="m8.5 8.5 7 7M15.5 8.5l-7 7" />}
    </svg>
  );
}

/** Label / value rows closed by hairlines, as on the landing's phone screen. */
export function Facts({ items }: { items: [string, React.ReactNode][] }) {
  const shown = items.filter(([, v]) => v !== null && v !== undefined && v !== "" && v !== false);
  if (!shown.length) return null;
  return (
    <dl className="border-t border-line">
      {shown.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-6 border-b border-line py-3">
          <dt className="text-[15px] text-muted">{label}</dt>
          <dd className="min-w-0 text-right text-[15px] break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Mono({ children }: { children: React.ReactNode }) {
  return <span className="font-mono text-[14px] tracking-tight">{children}</span>;
}

/** A small square of the product's photo, or an empty tile of the same size. */
export function Thumb({ src, size = "size-10" }: { src: string | null; size?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={`${size} flex-none rounded-lg border border-line object-cover`} />
  ) : (
    <span aria-hidden="true" className={`${size} flex-none rounded-lg border border-line bg-surface`} />
  );
}

/** The product's photo at full column width; nothing at all when there isn't one. */
export function ProductPhoto({ src, alt }: { src: string | null; alt: string }) {
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className="mb-6 aspect-[4/3] w-full rounded-2xl border border-line bg-surface object-cover" />;
}
