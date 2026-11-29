import { Suspense } from "react";
import { Empty, PageHeader, Skeleton } from "@/components/dashboard";
import { TagsTable } from "@/components/tags-table";
import { ButtonLink } from "@/components/ui";
import { listTags } from "@/server/dashboard";
import { requireBrand } from "@/server/session-brand";

export const metadata = { title: "Tags" };

export default function TagsPage() {
  return (
    <Suspense fallback={<Skeleton rows={8} />}>
      <Tags />
    </Suspense>
  );
}

async function Tags() {
  const { brand } = await requireBrand();
  const rows = await listTags(brand.id);
  return (
    <div className="max-w-5xl">
      <PageHeader title="Tags" description="Every tag your brand has made. Open one to see its taps or test it." />
      {rows.length ? (
        <TagsTable rows={rows} />
      ) : (
        <Empty title="No tags yet" action={<ButtonLink href="/dashboard/products">Go to products</ButtonLink>}>
          Tags are added from a product&rsquo;s page.
        </Empty>
      )}
    </div>
  );
}
