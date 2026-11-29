import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Create an account" };

export default function SignUpPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-24">
      <AuthForm mode="sign-up" />
    </main>
  );
}
