import { ButtonLink, Logo } from "@/components/ui";

export const metadata = { title: "Not found", robots: { index: false } };

export default function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-[34rem] flex-1 flex-col px-5 pt-5 pb-20">
      <header className="flex h-11 items-center">
        <Logo />
      </header>
      <main className="mt-16">
        <h1 className="text-[28px] leading-tight font-medium tracking-[-0.025em]">This page doesn&rsquo;t exist</h1>
        <p className="mt-3 max-w-[40ch] text-ink-soft">The link may be old or mistyped. If you tapped a tag, tap it again for a fresh check.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink href="/">Go to AuthLink</ButtonLink>
          <ButtonLink href="/demo" variant="secondary" prefetch={false}>
            Try a demo tag
          </ButtonLink>
        </div>
      </main>
    </div>
  );
}
