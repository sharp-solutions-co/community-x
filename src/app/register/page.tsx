import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RegisterForm } from "@/components/auth/register-form";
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

export default function RegisterPage() {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-8">
      <Suspense fallback={null}>
        <RedirectIfAuthenticated />
      </Suspense>
      <RegisterForm />
    </div>
  );
}
