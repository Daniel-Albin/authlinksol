import { TagStatus } from "@authlink/client";
import { isSome } from "@solana/kit";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ClaimButton } from "@/components/claim-button";
import { LocalTime } from "@/components/local-time";
import { ButtonLink, Facts, Mono, ProductPhoto, toneText, VerdictIcon, type Tone } from "@/components/ui";
import { SiteHeader } from "@/components/site-header";
import { getSession } from "@/server/auth";
import { explorerUrl, fetchOnchainTag } from "@/server/chain";
import { claimBlock } from "@/server/claims";
import { env } from "@/server/env";
import { chainConfigured } from "@/server/solana";
import { TAP_COOKIE, verifyTapToken } from "@/server/tap-token";
import { walletAddressOf } from "@/server/wallets";
import { DEMO_SLUG } from "@/server/demo";
import { getScanView } from "@/server/scan-view";
import type { ScanResult } from "@/server/scans";

export const metadata = { title: "Scan result", robots: { index: false, follow: false } };

function verdict(result: ScanResult, maker: string): { tone: Tone; title: string; body: string } {
  switch (result) {
    case "genuine":
      return { tone: "genuine", title: "Genuine", body: `The tag on this product passed ${maker}’s security check.` };
    case "replayed":
      return {
        tone: "caution",
        title: "Copied link",
        body: "This link was used before. Tap the tag itself for a fresh check. A link someone sent you proves nothing about the item.",
      };
    case "unknown_tag":
      return { tone: "caution", title: "Not recognized", body: `The tag is real, but ${maker} has no record of it. Ask the seller where it came from.` };
    case "revoked":
      return { tone: "danger", title: "Revoked", body: `${maker} has withdrawn this tag, usually after a recall. Contact ${maker} before buying.` };
    case "stolen":
      return { tone: "danger", title: "Reported stolen", body: "The owner reported this product stolen. Don’t buy it." };
    case "invalid":
      return { tone: "danger", title: "Not verified", body: "This tag failed the security check. It may be counterfeit or damaged." };
  }
}

export default function ScanPage({ params }: PageProps<"/scan/[id]">) {
  return (
    <div className="mx-auto w-full max-w-[34rem] flex-1 px-5 pt-5 pb-20">
      <SiteHeader />
      <Suspense fallback={<ResultSkeleton />}>
        <Result params={params} />
      </Suspense>
    </div>
  );
}

function ResultSkeleton() {
  return (
    <div className="mt-12 animate-pulse" aria-label="Checking the tag">
      <div className="h-4 w-24 rounded bg-surface" />
      <div className="mt-3 h-11 w-56 rounded bg-surface" />
      <div className="mt-5 h-4 w-full max-w-sm rounded bg-surface" />
      <div className="mt-2 h-4 w-2/3 rounded bg-surface" />
    </div>
  );
}

async function Result({ params }: Pick<PageProps<"/scan/[id]">, "params">) {
  const { id } = await params;
  const view = await getScanView(id);
  if (!view) notFound();

  const maker = view.manufacturer?.name ?? "the maker";
  const v = verdict(view.scan.result, maker);
  const isDemo = view.manufacturer?.slug === DEMO_SLUG;
  const session = await getSession();
  const viewerWallet = session ? await walletAddressOf(session.user.id) : null;
  const tapScanId = verifyTapToken(env().BETTER_AUTH_SECRET, (await cookies()).get(TAP_COOKIE)?.value);
  const canClaim = chainConfigured() && (await claimBlock(view.scan.id, tapScanId)).block === null;

  return (
    <main className="mt-12">
      <p className="text-[15px] text-muted">{view.manufacturer?.name ?? "Unknown maker"}</p>
      <h1 className={`mt-2 flex items-center gap-3 text-[36px] leading-none font-medium tracking-[-0.03em] ${toneText[v.tone]}`}>
        <VerdictIcon tone={v.tone} className="size-8" />
        {v.title}
      </h1>
      <p className="mt-4 max-w-[40ch] text-[17px] leading-relaxed text-ink-soft">{v.body}</p>
      <p className="mt-3 text-sm text-muted">
        Checked <LocalTime iso={view.scan.createdAt.toISOString()} />
      </p>

      {isDemo && (
        <div className="mt-7 flex flex-wrap gap-3">
          {view.scan.result === "genuine" ? (
            <>
              <ButtonLink href={`/demo/copy?from=${view.scan.id}`} prefetch={false}>
                Open a copied link
              </ButtonLink>
              <ButtonLink href="/demo" variant="secondary" prefetch={false}>
                Tap another tag
              </ButtonLink>
            </>
          ) : (
            <ButtonLink href="/demo" prefetch={false}>
              Tap a fresh demo tag
            </ButtonLink>
          )}
        </div>
      )}

      {canClaim && (
        <section className="mt-10 rounded-2xl border border-line bg-surface px-5 py-5">
          <h2 className="text-lg font-medium">Bought this? Claim it.</h2>
          <p className="mt-1.5 max-w-[46ch] text-ink-soft">
            Your account goes on the product&rsquo;s public record as its owner, so you can prove it&rsquo;s yours and report it if it&rsquo;s stolen.
          </p>
          <div className="mt-4">
            {session ? (
              <ClaimButton scanId={view.scan.id} />
            ) : (
              <ButtonLink href={`/sign-in?next=${encodeURIComponent(`/scan/${view.scan.id}`)}`}>Sign in to claim</ButtonLink>
            )}
          </div>
        </section>
      )}

      {view.product && (
        <Section title="Product">
          <ProductPhoto src={view.product.imageUrl} alt={view.product.name} />
          <p className="text-[20px] font-medium tracking-tight">{view.product.name}</p>
          {view.product.description && <p className="mt-1.5 mb-5 max-w-[60ch] text-ink-soft">{view.product.description}</p>}
          <Facts
            items={[
              ["Product code", view.product.sku && <Mono>{view.product.sku}</Mono>],
              ["Serial number", view.tag?.serial && <Mono>{view.tag.serial}</Mono>],
            ]}
          />
        </Section>
      )}

      {view.tag && (
        <Section title="Public record on Solana">
          <Suspense fallback={<p className="text-muted">Reading the record…</p>}>
            <OnchainRecord tagAddress={view.tag.onchainAddress} maker={maker} viewerWallet={viewerWallet} />
          </Suspense>
        </Section>
      )}

      {view.tag && view.history && (
        <Section title="This tag">
          <Facts
            items={[
              ["Genuine taps", <span key="n" className="tabular">{view.history.verified.toLocaleString("en-US")}</span>],
              ["First checked", view.history.firstVerifiedAt && <LocalTime iso={view.history.firstVerifiedAt.toISOString()} />],
              ["Tag ID", <Mono key="uid">{view.tag.uid.match(/../g)!.join(" ")}</Mono>],
            ]}
          />
        </Section>
      )}
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-12">
      <h2 className="mb-3 text-[15px] font-medium text-muted">{title}</h2>
      {children}
    </section>
  );
}

const statusLabel: Record<TagStatus, string> = {
  [TagStatus.Active]: "Active",
  [TagStatus.Stolen]: "Reported stolen",
  [TagStatus.Revoked]: "Revoked",
};

const shortAddress = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

async function OnchainRecord({ tagAddress, maker, viewerWallet }: { tagAddress: string | null; maker: string; viewerWallet: string | null }) {
  if (!tagAddress) return <p className="text-ink-soft">{maker} hasn’t published this tag on Solana yet.</p>;

  let tag;
  try {
    tag = await fetchOnchainTag(tagAddress);
  } catch {
    return <p className="text-ink-soft">Couldn’t reach Solana just now. The security check above doesn’t depend on it.</p>;
  }
  if (!tag) return <p className="text-ink-soft">There’s no record at this tag’s Solana address.</p>;

  const owner = isSome(tag.owner) ? tag.owner.value : null;
  return (
    <>
      <Facts
        items={[
          ["Owner", owner ? (
            owner === viewerWallet ? (
              <Link key="o" href="/owned" className="text-accent underline">
                You
              </Link>
            ) : (
              <Mono key="o">{shortAddress(owner)}</Mono>
            )
          ) : "No owner yet"],
          ["Status", statusLabel[tag.status]],
          ["Registered", <LocalTime key="reg" iso={new Date(Number(tag.registeredAt) * 1000).toISOString()} />],
          ["Changed hands", tag.transferCount === 0 ? "Never" : `${tag.transferCount} ${tag.transferCount === 1 ? "time" : "times"}`],
        ]}
      />
      <a href={explorerUrl(tagAddress)} target="_blank" rel="noreferrer" className="mt-4 inline-block text-[15px] text-accent underline">
        View on Solana Explorer
      </a>
    </>
  );
}
