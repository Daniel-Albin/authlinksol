import Link from "next/link";
import { Suspense } from "react";
import { getSession } from "@/server/auth";
import { getBrandForUser } from "@/server/brands";
import { AccountMenu } from "./account-menu";
import { Logo } from "./ui";

/** The header on shopper pages: the logo, and either Sign in or the person's products and menu. */
export function SiteHeader() {
  return (
    <header className="flex h-11 items-center justify-between">
      <Logo />
      <Suspense fallback={null}>
        <AccountNav />
      </Suspense>
    </header>
  );
}

async function AccountNav() {
  const session = await getSession();
  if (!session) {
    return (
      <Link href="/sign-in" className="text-[15px] text-ink-soft transition-colors hover:text-ink">
        Sign in
      </Link>
    );
  }
  const brand = await getBrandForUser(session.user.id);
  return (
    <div className="flex items-center gap-5">
      <Link href="/owned" className="text-[15px] text-ink-soft transition-colors hover:text-ink">
        Your products
      </Link>
      <AccountMenu name={session.user.name} email={session.user.email} hasBrand={brand !== null} />
    </div>
  );
}
