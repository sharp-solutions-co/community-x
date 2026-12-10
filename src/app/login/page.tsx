import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { auth } from "@/lib/auth";

async function RedirectIfAuthenticated() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });
  if (session) {
    redirect("/account");
  }
  return null;
}

export default function LoginPage() {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-8">
      <Suspense fallback={null}>
        <RedirectIfAuthenticated />
      </Suspense>
      <LoginForm />
    </div>
  );
}
