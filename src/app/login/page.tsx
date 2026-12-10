import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { auth } from "@/lib/auth";
import { getSafeReturnPath } from "@/lib/url";

async function LoginContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ next?: string }>;
}) {
  const [session, sp] = await Promise.all([
    auth.api.getSession({
      headers: await headers(),
    }),
    searchParamsPromise,
  ]);
  const nextPath = getSafeReturnPath(sp.next);
  if (session) {
    redirect(nextPath ?? "/account");
  }
  return <LoginForm nextPath={nextPath} />;
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-8">
      <Suspense fallback={<LoginForm nextPath={null} />}>
        <LoginContent searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}
