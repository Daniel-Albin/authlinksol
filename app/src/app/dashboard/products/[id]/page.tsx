import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Empty, PageHeader, Skeleton } from "@/components/dashboard";
import { AddTagsForm, PublishTagsButton } from "@/components/dashboard-client";
import { PhotoUpload } from "@/components/photo-upload";
import { TagsTable } from "@/components/tags-table";
import { Facts, Mono } from "@/components/ui";
import { getProduct, listTags } from "@/server/dashboard";
import { requireBrand } from "@/server/session-brand";
import { chainConfigured } from "@/server/solana";

export const metadata = { title: "Product" };

export default function ProductPage({ params }: PageProps<"/dashboard/products/[id]">) {
  return (
    <Suspense fallback={<Skeleton />}>
      <Product params={params} />
    </Suspense>
  );
}

/** A short serial prefix: the SKU's first part, else the name's initials. */
function suggestPrefix(name: string, sku: string | null) {
  const fromSku = sku?.split(/[-\s]/)[0]?.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (fromSku) return fromSku.slice(0, 6);
  const initials = name.split(/\s+/).map((w) => w[0] ?? "").join("").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return (initials || "TAG").slice(0, 4);
}

async function Product({ params }: Pick<PageProps<"/dashboard/products/[id]">, "params">) {
  const { id } = await params;
  const { brand } = await requireBrand();
  const product = await getProduct(brand.id, id);
  if (!product) notFound();
  const rows = await listTags(brand.id, product.id);

  return (
    <div className="max-w-5xl">
      <PageHeader title={product.name} description={product.description ?? undefined} back={{ href: "/dashboard/products", label: "Products" }} />
      <div className="mb-10 max-w-lg">
        <Facts items={[["Product code", product.sku ? <Mono key="sku">{product.sku}</Mono> : "None"], ["Tags", <span key="n" className="tabular">{rows.length}</span>]]} />
      </div>

      <section className="mb-10">
        <h2 className="mb-4 text-lg font-medium">Photo</h2>
        <PhotoUpload productId={product.id} current={product.imageUrl} name={product.name} />
      </section>

      <section className="mb-10">
        <h2 className="mb-1 text-lg font-medium">Add tags</h2>
        <p className="mb-5 max-w-[65ch] text-ink-soft">Each new tag gets its own key, made from your brand&rsquo;s. Serials continue from the last one.</p>
        <AddTagsForm productId={product.id} suggestedPrefix={suggestPrefix(product.name, product.sku)} />
      </section>

      {rows.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-1 text-lg font-medium">Public record</h2>
          <PublicRecord published={brand.onchainAddress !== null} total={rows.length} pending={rows.filter((t) => t.status === "provisioned").length} productId={product.id} />
        </section>
      )}

      <section>
        <h2 className="mb-3 text-[15px] font-medium text-muted">Tags</h2>
        {rows.length ? <TagsTable rows={rows} showProduct={false} /> : <Empty title="No tags for this product yet">Add some above, then open one to test a tap.</Empty>}
      </section>
    </div>
  );
}

function PublicRecord({ published, total, pending, productId }: { published: boolean; total: number; pending: number; productId: string }) {
  if (!published) return <p className="text-ink-soft">Publish your brand from the overview first. Its tags can go on Solana after that.</p>;
  if (pending === 0) return <p className="text-ink-soft">{total === 1 ? "Its tag is" : `All ${total} tags are`} on Solana. Shoppers see the record after a genuine tap.</p>;
  return (
    <div className="grid gap-4">
      <p className="max-w-[65ch] text-ink-soft">
        {total - pending} of {total} tags are on Solana. Publishing gives each one a public record of who made it, who owns it and whether it was reported stolen.
      </p>
      {chainConfigured() ? <PublishTagsButton productId={productId} count={pending} /> : <p className="text-sm text-muted">Publishing isn&rsquo;t set up on this server.</p>}
    </div>
  );
}
