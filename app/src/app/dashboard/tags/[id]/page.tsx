import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { setTagStatusAction, testTapAction } from "@/app/dashboard/actions";
import { Empty, PageHeader, Place, ResultChip, Skeleton, TagStatusChip, table } from "@/components/dashboard";
import { SubmitButton } from "@/components/dashboard-client";
import { LocalTime } from "@/components/local-time";
import { Facts, Mono } from "@/components/ui";
import { getTag } from "@/server/dashboard";
import { requireBrand } from "@/server/session-brand";
import { tagBaseUrl } from "@/server/tags";
import { explorerUrl } from "@/server/chain";

export const metadata = { title: "Tag" };

export default function TagPage({ params }: PageProps<"/dashboard/tags/[id]">) {
  return (
    <Suspense fallback={<Skeleton />}>
      <Tag params={params} />
    </Suspense>
  );
}

async function Tag({ params }: Pick<PageProps<"/dashboard/tags/[id]">, "params">) {
  const { id } = await params;
  const { brand } = await requireBrand();
  const data = await getTag(brand.id, id);
  if (!data) notFound();
  const { tag, product, scans } = data;
  const live = tag.status !== "revoked";

  return (
    <div className="max-w-5xl">
      <PageHeader
        back={{ href: "/dashboard/tags", label: "Tags" }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span className="font-mono tracking-tight">{tag.serial ?? tag.uid}</span>
            <TagStatusChip status={tag.status} />
          </span>
        }
        description={
          <Link href={`/dashboard/products/${product.id}`} className="hover:underline">
            {product.name}
          </Link>
        }
        actions={
          live ? (
            <>
              <form action={testTapAction}>
                <input type="hidden" name="tagId" value={tag.id} />
                <SubmitButton pending="Tapping…">Test a tap</SubmitButton>
              </form>
              <form action={setTagStatusAction}>
                <input type="hidden" name="tagId" value={tag.id} />
                <input type="hidden" name="intent" value={tag.status === "stolen" ? "clear" : "stolen"} />
                <SubmitButton variant="secondary" pending="Saving…">
                  {tag.status === "stolen" ? "Clear stolen report" : "Report stolen"}
                </SubmitButton>
              </form>
            </>
          ) : undefined
        }
      />

      <div className="grid gap-10 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <section>
          <h2 className="mb-3 text-[15px] font-medium text-muted">Details</h2>
          <Facts
            items={[
              ["Tag ID", <Mono key="uid">{tag.uid.match(/../g)!.join(" ")}</Mono>],
              ["Taps accepted", <span key="c" className="tabular">{tag.lastCounter}</span>],
              ["Public record", tag.onchainAddress ? (
                <a key="a" href={explorerUrl(tag.onchainAddress)} target="_blank" rel="noreferrer" className="text-accent underline">
                  <Mono>{tag.onchainAddress.slice(0, 4)}…{tag.onchainAddress.slice(-4)}</Mono>
                </a>
              ) : "Not on Solana yet"],
              ["Opens", <Mono key="u">{tagBaseUrl(brand).replace(/^https?:\/\//, "")}</Mono>],
            ]}
          />
          {live && (
            <details className="group mt-8">
              <summary className="cursor-pointer list-none text-sm text-muted transition-colors hover:text-danger">Revoke this tag</summary>
              <div className="mt-3 rounded-xl border border-danger/30 bg-danger/5 p-4">
                <p className="text-[15px] text-ink-soft">Every later tap will show &ldquo;Revoked&rdquo;. This can&rsquo;t be undone.</p>
                <form action={setTagStatusAction} className="mt-4">
                  <input type="hidden" name="tagId" value={tag.id} />
                  <input type="hidden" name="intent" value="revoke" />
                  <SubmitButton variant="secondary" pending="Revoking…" className="text-danger">
                    Revoke tag
                  </SubmitButton>
                </form>
              </div>
            </details>
          )}
        </section>

        <section className="min-w-0">
          <h2 className="mb-3 text-[15px] font-medium text-muted">Taps</h2>
          {scans.length === 0 ? (
            <Empty title="No taps yet">{live ? "Choose Test a tap to see what a shopper sees." : "This tag was revoked before anyone tapped it."}</Empty>
          ) : (
            <div className={table.wrap}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th className={table.th}>When</th>
                    <th className={`${table.th} ${table.optional} text-right`}>Tap</th>
                    <th className={table.th}>Result</th>
                    <th className={`${table.th} ${table.optional}`}>Where</th>
                  </tr>
                </thead>
                <tbody>
                  {scans.map((s) => (
                    <tr key={s.id} className={table.row}>
                      <td className={`${table.td} text-ink-soft`}>
                        <Link href={`/scan/${s.id}`} className="hover:underline">
                          <LocalTime iso={s.createdAt.toISOString()} short />
                        </Link>
                      </td>
                      <td className={`${table.td} ${table.optional} tabular text-right`}>{s.counter ?? "–"}</td>
                      <td className={table.td}>
                        <ResultChip value={s.result} />
                      </td>
                      <td className={`${table.td} ${table.optional} text-ink-soft`}>
                        <Place city={s.city} country={s.country} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
