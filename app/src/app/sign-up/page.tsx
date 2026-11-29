import { AuthForm } from "@/components/auth-form";
import { Logo } from "@/components/ui";

export const metadata = { title: "Create a brand account" };

export default function Page() {
  return (
    <div className="flex flex-1 flex-col px-5 pt-5 pb-16 sm:px-8">
      <header className="flex h-11 items-center">
        <Logo />
      </header>
      <main className="flex flex-1 items-start justify-center pt-16 sm:pt-24">
        <AuthForm mode="sign-up" />
      </main>
    </div>
  );
}
