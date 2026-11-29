import { TagStatus } from "@authlink/client";
import { isSome } from "@solana/kit";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LocalTime } from "@/components/local-time";
import { Seal, type SealTone } from "@/components/seal";
import { explorerUrl, fetchOnchainTag } from "@/server/chain";
import { getScanView } from "@/server/scan-view";
import type { ScanResult } from "@/server/scans";

export const metadata = { title: "Scan result", robots: { index: false, follow: false } };

function verdict(result: ScanResult, maker: string): { tone: SealTone; title: string; body: string } {
  switch (result) {
    case "genuine":
      return { tone: "genuine", title: "Genuine", body: `The tag on this product passed ${maker}’s security check.` };
    case "replayed":
      return {
        tone: "caution",
        title: "Copied link",
        body: "This link has been used before. A real tag makes a fresh link on every tap, so tap the tag again. If you got here from a link someone sent you, it proves nothing about the item.",
      };
    case "unknown_tag":
      return { tone: "caution", title: "Not recognized", body: `The tag’s signature is valid, but ${maker} has no record of it. Ask the seller where it came from.` };
    case "revoked":
      return { tone: "danger", title: "Revoked", body: `${maker} has withdrawn this tag, usually because of a recall or a faulty tag. Contact ${maker} before buying.` };
    case "stolen":
      return { tone: "danger", title: "Reported stolen", body: "The owner has reported this product stolen. Don’t buy it." };
    case "invalid":
      return { tone: "danger", title: "Not verified", body: "This tag failed the security check. It may be counterfeit or damaged. Don’t rely on it." };
  }
}

const toneText: Record<SealTone, string> = { genuine: "text-genuine", caution: "text-caution", danger: "text-danger" };

export default function ScanPage({ params }: PageProps<"/scan/[id]">) {
  return (
    <div className="mx-auto w-full max-w-xl flex-1 px-5 pt-6 pb-20 sm:px-8">
      <header>
        <Link href="/" className="text-[15px] font-bold tracking-tight">
          AuthLink
        </Link>
      </header>
      <Suspense fallback={<p className="mt-16 text-lg text-muted">Checking the tag…</p>}>
        <Result params={params} />
      </Suspense>
    </div>
  );
}

async function Result({ params }: Pick<PageProps<"/scan/[id]">, "params">) {
  const { id } = await params;
  const view = await getScanView(id);
  if (!view) notFound();

  const maker = view.manufacturer?.name ?? "the maker";
  const v = verdict(view.scan.result, maker);

  return (
    <main>
      <section className="relative mt-10 border-b border-rule pb-10">
        <Seal seed={view.tag?.uid ?? view.scan.id} tone={v.tone} className="seal absolute -top-4 -right-2 w-28 sm:-right-6 sm:w-40" />
        <div className="pr-32 sm:pr-44">
          <p className="text-[15px] text-muted">{view.manufacturer?.name ?? "Unknown maker"}</p>
          <h1 className={`mt-1 text-[44px] leading-[1.02] font-extrabold tracking-[-0.03em] sm:text-6xl ${toneText[v.tone]}`}>
            {v.title}
          </h1>
        </div>
        <p className="mt-6 max-w-[38ch] text-lg leading-snug">{v.body}</p>
        <p className="mt-4 text-sm text-muted">
          Checked <LocalTime iso={view.scan.createdAt.toISOString()} />
        </p>
      </section>

      {view.product && (
        <Section title="Product">
          <p className="text-2xl font-semibold tracking-tight">{view.product.name}</p>
          {view.product.description && <p className="mt-2 max-w-[60ch] text-muted">{view.product.description}</p>}
          <Facts
            items={[
              ["SKU", view.product.sku],
              ["Serial number", view.tag?.serial],
            ]}
          />
        </Section>
      )}

      {view.tag && (
        <Section title="Public record on Solana">
          <Suspense fallback={<p className="text-muted">Reading the record…</p>}>
            <OnchainRecord tagAddress={view.tag.onchainAddress} maker={maker} />
          </Suspense>
        </Section>
      )}

      {view.tag && view.history && (
        <Section title="This tag">
          <Facts
            items={[
              ["Genuine taps", view.history.verified.toLocaleString("en-US")],
              ["First verified", view.history.firstVerifiedAt && <LocalTime iso={view.history.firstVerifiedAt.toISOString()} />],
              ["Tag ID", <span key="uid" className="tabular-nums tracking-wide">{view.tag.uid.match(/../g)!.join(" ")}</span>],
            ]}
          />
        </Section>
      )}
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-rule py-8 last:border-b-0">
      <h2 className="mb-4 text-[15px] font-semibold text-muted">{title}</h2>
      {children}
    </section>
  );
}

function Facts({ items }: { items: [string, React.ReactNode][] }) {
  const shown = items.filter(([, value]) => value !== null && value !== undefined && value !== "");
  if (!shown.length) return null;
  return (
    <dl className="mt-5 grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-6 gap-y-3">
      {shown.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted">{label}</dt>
          <dd className="min-w-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const statusLabel: Record<TagStatus, string> = {
  [TagStatus.Active]: "Active",
  [TagStatus.Stolen]: "Reported stolen",
  [TagStatus.Revoked]: "Revoked",
};

const shortAddress = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

async function OnchainRecord({ tagAddress, maker }: { tagAddress: string | null; maker: string }) {
  if (!tagAddress) return <p className="text-muted">{maker} hasn’t published this tag on Solana yet.</p>;

  let tag;
  try {
    tag = await fetchOnchainTag(tagAddress);
  } catch {
    return <p className="text-muted">Couldn’t reach Solana just now. The security check above doesn’t depend on it.</p>;
  }
  if (!tag) return <p className="text-muted">There’s no record at this tag’s Solana address.</p>;

  const owner = isSome(tag.owner) ? tag.owner.value : null;
  return (
    <>
      <Facts
        items={[
          ["Owner", owner ? <span title={owner} className="tabular-nums">{shortAddress(owner)}</span> : "No owner yet"],
          ["Status", statusLabel[tag.status]],
          ["Registered", <LocalTime key="reg" iso={new Date(Number(tag.registeredAt) * 1000).toISOString()} />],
          ["Changed hands", tag.transferCount === 0 ? "Never" : `${tag.transferCount} ${tag.transferCount === 1 ? "time" : "times"}`],
        ]}
      />
      <a href={explorerUrl(tagAddress)} target="_blank" rel="noreferrer" className="mt-6 inline-block font-medium underline underline-offset-4">
        View on Solana Explorer
      </a>
    </>
  );
}
