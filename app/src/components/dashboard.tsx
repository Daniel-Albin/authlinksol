import Link from "next/link";
import type { ScanResult } from "@/server/scans";

type TagStatus = "provisioned" | "active" | "stolen" | "revoked";

const chip = "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium whitespace-nowrap";
const dot = "size-1.5 rounded-full bg-current";

const tagStatus: Record<TagStatus, [string, string]> = {
  provisioned: ["Not on Solana yet", "bg-surface-2 text-muted"],
  active: ["On Solana", "bg-surface-2 text-ink-soft"],
  stolen: ["Reported stolen", "bg-danger/12 text-danger"],
  revoked: ["Revoked", "bg-surface-2 text-muted line-through decoration-1"],
};

export function TagStatusChip({ status }: { status: TagStatus }) {
  const [label, cls] = tagStatus[status];
  return <span className={`${chip} ${cls}`}>{label}</span>;
}

const result: Record<ScanResult, [string, string]> = {
  genuine: ["Genuine", "bg-genuine/12 text-genuine"],
  replayed: ["Copied link", "bg-caution/12 text-caution"],
  unknown_tag: ["Unknown tag", "bg-caution/12 text-caution"],
  invalid: ["Failed check", "bg-danger/12 text-danger"],
  revoked: ["Revoked tag", "bg-danger/12 text-danger"],
  stolen: ["Stolen tag", "bg-danger/12 text-danger"],
};

export function ResultChip({ value }: { value: ScanResult }) {
  const [label, cls] = result[value];
  return (
    <span className={`${chip} ${cls}`}>
      <span className={dot} aria-hidden="true" />
      {label}
    </span>
  );
}

export function PageHeader({ title, description, actions, back }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="mb-8">
      {back && (
        <Link href={back.href} className="mb-3 inline-flex text-sm text-muted transition-colors hover:text-ink">
          ← {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight font-medium tracking-[-0.02em]">{title}</h1>
          {description && <p className="mt-1.5 max-w-[65ch] text-ink-soft">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
      </div>
    </header>
  );
}

export function Empty({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line-strong px-6 py-12 text-center">
      <p className="text-lg font-medium">{title}</p>
      <p className="mx-auto mt-1.5 max-w-md text-ink-soft">{children}</p>
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}

/** A plain table: hairlines between rows, labels muted, numbers in tabular figures. */
export const table = {
  wrap: "overflow-x-auto rounded-2xl border border-line",
  table: "w-full border-collapse text-left text-[15px] sm:min-w-[560px]",
  th: "border-b border-line bg-surface px-4 py-2.5 text-[13px] font-medium text-muted",
  td: "border-b border-line px-4 py-3 align-middle",
  /** A column phones can do without. */
  optional: "hidden sm:table-cell",
  row: "transition-colors hover:bg-surface/60 [&:last-child>td]:border-b-0",
};

/** Whether a tap's place is known (the host's geo headers; none in local development). A column of
 * nothing but "Unknown" is left out. */
export const knownPlace = (s: { city: string | null; country: string | null }) => Boolean(s.city || s.country);

export function Place({ city, country }: { city: string | null; country: string | null }) {
  const text = [city, country].filter(Boolean).join(", ");
  return <span className={text ? "" : "text-muted"}>{text || "Unknown"}</span>;
}

export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="animate-pulse" aria-label="Loading">
      <div className="h-7 w-48 rounded bg-surface" />
      <div className="mt-3 h-4 w-80 max-w-full rounded bg-surface" />
      <div className="mt-8 space-y-2">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="h-12 rounded-lg bg-surface" />
        ))}
      </div>
    </div>
  );
}
