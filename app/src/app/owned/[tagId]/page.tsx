import { TagStatus } from "@authlink/client";
import { isSome } from "@solana/kit";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton, TagStatusChip } from "@/components/dashboard";
import { LocalTime } from "@/components/local-time";
import { StolenButton, TransferForm } from "@/components/owner-actions";
import { SiteHeader } from "@/components/site-header";
import { Facts, Mono, ProductPhoto } from "@/components/ui";
import { explorerUrl, fetchOnchainTag } from "@/server/chain";
import { ownedProduct } from "@/server/owners";
import { sessionAndBrand } from "@/server/session-brand";

export const metadata = { title: "Your product", robots: { index: false } };

export default function OwnedProductPage({ params }: PageProps<"/owned/[tagId]">) {
  return (
    <div className="mx-auto w-full max-w-3xl flex-1 px-5 pt-5 pb-20">
      <SiteHeader />
      <Suspense fallback={<div className="mt-12"><Skeleton rows={3} /></div>}>
        <Product params={params} />
      </Suspense>
    </div>
  );
}

async function Product({ params }: Pick<PageProps<"/owned/[tagId]">, "params">) {
  const { tagId } = await params;
  const { session } = await sessionAndBrand();
  const p = await ownedProduct(session.user.id, tagId);
  if (!p) notFound();

  return (
    <main className="mt-8">
      <Link href="/owned" className="text-sm text-muted transition-colors hover:text-ink">
        ← Your products
      </Link>
      <div className="mt-6 grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-start">
        <div>
          <ProductPhoto src={p.imageUrl} alt={p.product} />
          <p className="text-[15px] text-muted">{p.brand}</p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-[32px] leading-tight font-medium tracking-[-0.025em]">{p.product}</h1>
            <TagStatusChip status={p.status} />
          </div>
          {p.description && <p className="mt-3 max-w-[60ch] text-ink-soft">{p.description}</p>}
          <div className="mt-6">
            <Facts
              items={[
                ["Product code", p.sku && <Mono key="sku">{p.sku}</Mono>],
                ["Serial number", p.serial && <Mono key="s">{p.serial}</Mono>],
                ["Tag ID", <Mono key="uid">{p.uid.match(/../g)!.join(" ")}</Mono>],
              ]}
            />
          </div>
        </div>

        <div className="grid gap-10">
          <section>
            <h2 className="mb-3 text-[15px] font-medium text-muted">Public record on Solana</h2>
            {p.onchainAddress ? (
              <Suspense fallback={<p className="text-muted">Reading the record…</p>}>
                <Record address={p.onchainAddress} />
              </Suspense>
            ) : (
              <p className="text-ink-soft">Not on Solana yet.</p>
            )}
          </section>

          {p.status === "active" && (
            <section>
              <h2 className="mb-1 text-lg font-medium">Transfer</h2>
              <p className="mb-4 max-w-[46ch] text-ink-soft">Sold it or giving it away? The new owner needs an AuthLink account. The public record changes to them.</p>
              <TransferForm tagId={p.tagId} />
            </section>
          )}

          {p.status !== "revoked" && (
            <section>
              <h2 className="mb-1 text-lg font-medium">{p.status === "stolen" ? "Reported stolen" : "Report it stolen"}</h2>
              <p className="mb-4 max-w-[46ch] text-ink-soft">
                {p.status === "stolen"
                  ? "Anyone who taps it sees a warning not to buy it, and it can’t change hands. Clear the report if you get it back."
                  : "Anyone who taps it will see a warning not to buy it, and it can’t change hands until you clear the report."}
              </p>
              <StolenButton tagId={p.tagId} stolen={p.status === "stolen"} />
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

async function Record({ address }: { address: string }) {
  let tag;
  try {
    tag = await fetchOnchainTag(address);
  } catch {
    return <p className="text-ink-soft">Couldn’t reach Solana just now.</p>;
  }
  if (!tag) return <p className="text-ink-soft">There’s no record at this address.</p>;
  const status = { [TagStatus.Active]: "Active", [TagStatus.Stolen]: "Reported stolen", [TagStatus.Revoked]: "Revoked" }[tag.status];
  return (
    <>
      <Facts
        items={[
          ["Owner", isSome(tag.owner) ? "You" : "No owner yet"],
          ["Status", status],
          ["Registered", <LocalTime key="r" iso={new Date(Number(tag.registeredAt) * 1000).toISOString()} />],
          ["Changed hands", tag.transferCount === 0 ? "Never" : `${tag.transferCount} ${tag.transferCount === 1 ? "time" : "times"}`],
        ]}
      />
      <a href={explorerUrl(address)} target="_blank" rel="noreferrer" className="mt-4 inline-block text-[15px] text-accent underline">
        View on Solana Explorer
      </a>
    </>
  );
}
