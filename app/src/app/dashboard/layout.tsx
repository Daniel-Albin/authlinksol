import { Suspense } from "react";
import { DashNav, NavLinks, SignOut } from "@/components/dashboard-client";
import { Logo } from "@/components/ui";
import { sessionAndBrand } from "@/server/session-brand";

export const metadata = { title: { default: "Dashboard", template: "%s · AuthLink" }, robots: { index: false } };

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <aside className="flex flex-col gap-4 border-b border-line bg-[#0d111a] px-5 py-4 md:sticky md:top-0 md:h-svh md:w-60 md:flex-none md:gap-8 md:border-r md:border-b-0 md:py-6">
        <div className="flex items-center justify-between md:block">
          <Logo href="/dashboard" />
          <Suspense fallback={null}>
            <BrandName />
          </Suspense>
        </div>
        <Suspense fallback={<NavLinks path={null} />}>
          <DashNav />
        </Suspense>
        <div className="mt-auto hidden md:block">
          <Suspense fallback={null}>
            <Account />
          </Suspense>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-5 py-8 md:px-10 md:py-10">{children}</main>
    </div>
  );
}

async function BrandName() {
  const { brand } = await sessionAndBrand();
  return brand ? <p className="truncate text-sm text-muted md:mt-2">{brand.name}</p> : null;
}

async function Account() {
  const { session } = await sessionAndBrand();
  return (
    <div className="grid gap-1.5 border-t border-line pt-4">
      <p className="truncate text-sm text-ink-soft">{session.user.email}</p>
      <div>
        <SignOut />
      </div>
    </div>
  );
}
