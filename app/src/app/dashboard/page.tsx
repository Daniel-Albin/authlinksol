import Link from "next/link";
import { Suspense } from "react";
import { Empty, knownPlace, PageHeader, Place, ResultChip, Skeleton, table } from "@/components/dashboard";
import { BrandSetupForm, PublishBrandButton } from "@/components/dashboard-client";
import { LocalTime } from "@/components/local-time";
import { ButtonLink, Mono } from "@/components/ui";
import { getOverview, needsAttention } from "@/server/dashboard";
import { env } from "@/server/env";
import { sessionAndBrand } from "@/server/session-brand";
import { chainConfigured } from "@/server/solana";

export const metadata = { title: "Overview" };

export default function OverviewPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <Overview />
    </Suspense>
  );
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

async function Overview() {
  const { brand } = await sessionAndBrand();
  if (!brand) {
    return (
      <div className="max-w-2xl">
        <PageHeader title="Set up your brand" description="Your brand gets its own keys for its tags and an address every tag opens. You can add products and tags right after." />
        <BrandSetupForm appUrl={env().APP_URL} />
        <p className="mt-10 text-[15px] text-muted">
          Here for something you bought?{" "}
          <Link href="/owned" className="text-ink underline">
            See your products
          </Link>
        </p>
      </div>
    );
  }

  const [o, attention] = await Promise.all([getOverview(brand.id), needsAttention(brand.id)]);
  const week = [
    plural(o.week.genuine, "genuine tap", "genuine taps"),
    plural(o.week.copied, "copied link caught", "copied links caught"),
    o.week.failed ? plural(o.week.failed, "failed check", "failed checks") : null,
  ].filter(Boolean);

  return (
    <div className="max-w-5xl">
      <PageHeader
        title={brand.name}
        description={
          o.tags === 0
            ? "Add a product and its tags, then test a tap to see what shoppers see."
            : `${plural(o.tags, "tag", "tags")} across ${plural(o.products, "product", "products")}. In the last 7 days: ${week.join(", ")}.`
        }
        actions={o.tags > 0 ? <ButtonLink href="/dashboard/products/new" variant="secondary">Add a product</ButtonLink> : undefined}
      />

      {/* Keyed on the record, not the status: a brand can be active here and still not be on Solana. */}
      {!brand.onchainAddress && brand.status !== "suspended" && (
        <div className="mb-8 grid gap-4 rounded-xl border border-line bg-surface px-5 py-4 sm:flex sm:items-center sm:justify-between">
          <p className="max-w-[60ch] text-[15px] text-ink-soft">
            Your tags work and every tap is checked. Publish your brand to give each product a public record on Solana that shoppers can see.
          </p>
          {chainConfigured() ? <PublishBrandButton /> : <p className="text-sm text-muted">Publishing isn&rsquo;t set up on this server.</p>}
        </div>
      )}

      {o.tags === 0 ? (
        <Empty title="No tags yet" action={<ButtonLink href="/dashboard/products/new">Add a product</ButtonLink>}>
          Each product gets as many tags as you make of it. Every tag has its own key, made from your brand&rsquo;s.
        </Empty>
      ) : (
        <>
        {attention.length > 0 && (
          <section className="mb-10">
            <h2 className="mb-3 text-[15px] font-medium text-muted">Needs attention this week</h2>
            <ul className="border-t border-line">
              {attention.map((a) => (
                <li key={`${a.tagId}-${a.result}`} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line py-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-3">
                    <ResultChip value={a.result} />
                    {a.tagId ? (
                      <Link href={`/dashboard/tags/${a.tagId}`} className="hover:underline">
                        <Mono>{a.serial ?? a.uid}</Mono>
                      </Link>
                    ) : (
                      <span className="text-muted">A tag you don&rsquo;t have on file</span>
                    )}
                    {a.product && <span className="text-ink-soft">{a.product}</span>}
                  </div>
                  <p className="text-[15px] text-ink-soft">
                    {a.taps} {a.taps === 1 ? "tap" : "taps"}
                    {a.countries.length > 0 && <> from {a.countries.join(", ")}</>}
                    {a.latest && (
                      <span className="text-muted">
                        , last <LocalTime iso={new Date(a.latest).toISOString()} short />
                      </span>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <h2 className="mb-3 text-[15px] font-medium text-muted">Recent taps</h2>
          {o.recent.length === 0 ? (
            <Empty title="No taps yet">Open a tag and choose Test a tap to see the result page shoppers get.</Empty>
          ) : (
            <div className={table.wrap}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th className={table.th}>When</th>
                    <th className={table.th}>Tag</th>
                    <th className={`${table.th} ${table.optional}`}>Product</th>
                    <th className={table.th}>Result</th>
                    {o.recent.some(knownPlace) && <th className={`${table.th} ${table.optional}`}>Where</th>}
                  </tr>
                </thead>
                <tbody>
                  {o.recent.map((s) => (
                    <tr key={s.id} className={table.row}>
                      <td className={`${table.td} text-ink-soft`}>
                        <LocalTime iso={s.createdAt.toISOString()} short />
                      </td>
                      <td className={table.td}>
                        {s.tagId ? (
                          <Link href={`/dashboard/tags/${s.tagId}`} className="hover:underline">
                            <Mono>{s.serial ?? s.uid}</Mono>
                          </Link>
                        ) : (
                          <span className="text-muted">Unknown</span>
                        )}
                      </td>
                      <td className={`${table.td} ${table.optional}`}>{s.product ?? <span className="text-muted">Unknown</span>}</td>
                      <td className={table.td}>
                        <ResultChip value={s.result} />
                      </td>
                      {o.recent.some(knownPlace) && (
                        <td className={`${table.td} ${table.optional} text-ink-soft`}>
                          <Place city={s.city} country={s.country} />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        </>
      )}
    </div>
  );
}
