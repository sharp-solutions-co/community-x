import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RegisterForm } from "@/components/auth/register-form";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";
import { getSafeReturnPath } from "@/lib/url";

async function RegisterContent({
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
  return <RegisterForm nextPath={nextPath} />;
}

export default function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  return (
    <div className="flex flex-1 items-center justify-center bg-gradient-to-b from-secondary/40 via-background to-background px-4 py-8">
      <Suspense fallback={<Skeleton className="h-120 w-full max-w-md rounded-xl" />}>
        <RegisterContent searchParamsPromise={searchParams} />
      </Suspense>
    </div>
  );
}
