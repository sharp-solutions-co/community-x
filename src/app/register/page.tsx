import type { Metadata } from "next";
import { UsersRound } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RegisterForm } from "@/components/auth/register-form";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";
import { getSafeReturnPath } from "@/lib/url";

export const metadata: Metadata = {
  title: "Register",
};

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
    redirect(nextPath ?? "/");
  }
  return <RegisterForm nextPath={nextPath} />;
}

export default function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  return (
    <div className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-6 px-4 py-10">
      <div className="flex items-center gap-2.5">
        <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <UsersRound className="size-4" aria-hidden="true" />
        </span>
        <span className="font-heading text-xl font-bold tracking-tight">
          Community X
        </span>
      </div>

      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <RegisterContent searchParamsPromise={searchParams} />
      </Suspense>

      <Link
        href="/"
        className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        Browse public feed
      </Link>
    </div>
  );
}
