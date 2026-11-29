import { Suspense } from "react";
import { Empty, Skeleton, TagStatusChip } from "@/components/dashboard";
import { SignOut } from "@/components/dashboard-client";
import { StolenButton, TransferForm } from "@/components/owner-actions";
import { ButtonLink, Logo, Mono } from "@/components/ui";
import { ownedProducts } from "@/server/owners";
import { sessionAndBrand } from "@/server/session-brand";

export const metadata = { title: "Your products", robots: { index: false } };

export default function OwnedPage() {
  return (
    <div className="mx-auto w-full max-w-3xl flex-1 px-5 pt-5 pb-20">
      <header className="flex h-11 items-center justify-between">
        <Logo />
        <SignOut />
      </header>
      <main className="mt-12">
        <h1 className="text-[32px] leading-tight font-medium tracking-[-0.025em]">Your products</h1>
        <p className="mt-2 max-w-[60ch] text-ink-soft">Each one has a public record on Solana with you as its owner. Transfer it when you sell it, or report it stolen.</p>
        <div className="mt-10">
          <Suspense fallback={<Skeleton rows={2} />}>
            <Owned />
          </Suspense>
        </div>
      </main>
    </div>
  );
}

async function Owned() {
  const { session } = await sessionAndBrand();
  const rows = await ownedProducts(session.user.id);
  if (!rows.length) {
    return (
      <Empty title="Nothing here yet" action={<ButtonLink href="/demo" variant="secondary">Try a demo tag</ButtonLink>}>
        Tap the tag on something you bought, then choose Claim this product on the result page.
      </Empty>
    );
  }
  return (
    <ul className="border-t border-line">
      {rows.map((p) => (
        <li key={p.tagId} className="border-b border-line py-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[13px] text-muted">{p.brand}</p>
              <p className="mt-0.5 text-xl font-medium tracking-tight">{p.product}</p>
              <p className="mt-1 text-sm text-muted">
                Serial <Mono>{p.serial ?? p.uid}</Mono>
              </p>
            </div>
            <TagStatusChip status={p.status} />
          </div>
          {p.status !== "revoked" && (
            <details className="group mt-4">
              <summary className="cursor-pointer list-none text-[15px] text-accent underline-offset-4 hover:underline">Transfer or report</summary>
              <div className="mt-4 grid gap-6">
                {p.status === "active" && <TransferForm tagId={p.tagId} />}
                <StolenButton tagId={p.tagId} stolen={p.status === "stolen"} />
              </div>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}
