import Link from "next/link";
import { Suspense } from "react";
import { Empty, PageHeader, Skeleton, table } from "@/components/dashboard";
import { ButtonLink, Mono, Thumb } from "@/components/ui";
import { listProducts } from "@/server/dashboard";
import { requireBrand } from "@/server/session-brand";

export const metadata = { title: "Products" };

export default function ProductsPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <Products />
    </Suspense>
  );
}

async function Products() {
  const { brand } = await requireBrand();
  const rows = await listProducts(brand.id);
  return (
    <div className="max-w-5xl">
      <PageHeader title="Products" description="What you make. Each product holds the tags you attach to it." actions={rows.length ? <ButtonLink href="/dashboard/products/new">Add a product</ButtonLink> : undefined} />
      {rows.length === 0 ? (
        <Empty title="No products yet" action={<ButtonLink href="/dashboard/products/new">Add a product</ButtonLink>}>
          Start with one product, then add its tags.
        </Empty>
      ) : (
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th className={table.th}>Product</th>
                <th className={table.th}>Product code</th>
                <th className={`${table.th} text-right`}>Tags</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className={table.row}>
                  <td className={table.td}>
                    <Link href={`/dashboard/products/${p.id}`} className="flex items-center gap-3 font-medium hover:underline">
                      <Thumb src={p.imageUrl} />
                      {p.name}
                    </Link>
                  </td>
                  <td className={table.td}>{p.sku ? <Mono>{p.sku}</Mono> : <span className="text-muted">None</span>}</td>
                  <td className={`${table.td} tabular text-right`}>{p.tags}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
