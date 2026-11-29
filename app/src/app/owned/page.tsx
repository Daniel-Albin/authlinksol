import Link from "next/link";
import { Suspense } from "react";
import { Empty, Skeleton, TagStatusChip } from "@/components/dashboard";
import { SiteHeader } from "@/components/site-header";
import { ButtonLink, Mono, Thumb } from "@/components/ui";
import { ownedProducts } from "@/server/owners";
import { sessionAndBrand } from "@/server/session-brand";

export const metadata = { title: "Your products", robots: { index: false } };

export default function OwnedPage() {
  return (
    <div className="mx-auto w-full max-w-3xl flex-1 px-5 pt-5 pb-20">
      <SiteHeader />
      <main className="mt-12">
        <h1 className="text-[28px] leading-tight font-medium tracking-[-0.025em]">Your products</h1>
        <p className="mt-2 max-w-[60ch] text-ink-soft">Each one has a public record on Solana with you as its owner. Open one to transfer it when you sell it, or to report it stolen.</p>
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
        <li key={p.tagId} className="border-b border-line">
          <Link href={`/owned/${p.tagId}`} className="group flex items-center gap-4 py-4 transition-colors">
            <Thumb src={p.imageUrl} size="size-16" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] text-muted">{p.brand}</p>
              <p className="text-lg leading-snug font-medium tracking-tight group-hover:underline">{p.product}</p>
              <p className="text-sm text-muted">
                Serial <Mono>{p.serial ?? p.uid}</Mono>
              </p>
              <div className="mt-2 sm:hidden">
                <TagStatusChip status={p.status} />
              </div>
            </div>
            <div className="hidden sm:block">
              <TagStatusChip status={p.status} />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
