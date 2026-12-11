import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";
import { getSafeReturnPath } from "@/lib/url";

async function LoginContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ next?: string | string[] }>;
}) {
  const [session, sp] = await Promise.all([
    auth.api.getSession({
      headers: await headers(),
    }),
    searchParamsPromise,
  ]);
  const nextPath = getSafeReturnPath(
    typeof sp.next === "string" ? sp.next : null
  );
  if (session) {
    redirect(nextPath ?? "/account");
  }
  return <LoginForm nextPath={nextPath} />;
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  return (
    <div className="flex flex-1 items-center justify-center bg-gradient-to-b from-secondary/40 via-background to-background px-4 py-8">
      <Suspense fallback={<Skeleton className="h-96 w-full max-w-md rounded-xl" />}>
        <LoginContent searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}
