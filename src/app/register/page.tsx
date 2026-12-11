import type { Metadata } from "next";
import { CheckCircle2, UsersRound } from "lucide-react";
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
    <div className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-4 py-8 sm:px-6">
      <div className="grid w-full grid-cols-1 items-center gap-8 lg:grid-cols-12">
        <div className="hidden rounded-3xl bg-gradient-to-br from-primary to-chart-1 p-10 text-primary-foreground shadow-(--shadow-raised) lg:col-span-6 lg:flex lg:flex-col lg:gap-6">
          <div className="inline-flex w-fit items-center gap-2.5 rounded-full bg-white/15 px-3.5 py-1.5 text-sm font-semibold backdrop-blur">
            <UsersRound className="size-4" />
            <span>Community X</span>
          </div>
          <div className="flex flex-col gap-3">
            <h1 className="font-heading text-3xl font-bold tracking-tight text-white">
              Join your community
            </h1>
            <p className="text-base text-white/85">
              One phone number, one verified member profile. Keep your phone private to family or share it openly.
            </p>
          </div>
          <ul className="flex flex-col gap-3 text-sm text-white/90">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>Share jobs, matrimonial profiles, and announcements</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>Build and explore your family tree</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>Private phone protection within 3 family degrees</span>
            </li>
          </ul>
          <Link
            href="/"
            className="mt-2 inline-flex w-fit items-center text-sm font-medium text-white underline underline-offset-4 hover:text-white/80"
          >
            Browse public feed
          </Link>
        </div>

        <div className="flex flex-col items-center gap-4 lg:col-span-6">
          <Suspense fallback={<Skeleton className="h-120 w-full max-w-md rounded-2xl" />}>
            <RegisterContent searchParamsPromise={searchParams} />
          </Suspense>
          <Link
            href="/"
            className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground lg:hidden"
          >
            Browse public feed
          </Link>
        </div>
      </div>
    </div>
  );
}
