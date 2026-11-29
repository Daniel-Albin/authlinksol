import { Suspense } from "react";
import { PageHeader } from "@/components/dashboard";
import { ProductForm } from "@/components/dashboard-client";
import { requireBrand } from "@/server/session-brand";

export const metadata = { title: "Add a product" };

export default function NewProductPage() {
  return (
    <div className="max-w-2xl">
      <PageHeader title="Add a product" description="Shoppers see these details on the result page after a genuine tap." back={{ href: "/dashboard/products", label: "Products" }} />
      <Suspense fallback={null}>
        <Gate />
      </Suspense>
    </div>
  );
}

async function Gate() {
  await requireBrand();
  return <ProductForm />;
}
