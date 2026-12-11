import type { Metadata } from "next";
import { CheckCircle2, UsersRound } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";
import { getSafeReturnPath } from "@/lib/url";

export const metadata: Metadata = {
  title: "Sign in",
};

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
    redirect(nextPath ?? "/");
  }
  return <LoginForm nextPath={nextPath} />;
}

export default function LoginPage({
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
              Stay close to your community
            </h1>
            <p className="text-base text-white/85">
              Connect with relatives, discover local jobs and events, and message trusted community members.
            </p>
          </div>
          <ul className="flex flex-col gap-3 text-sm text-white/90">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>Multi-generation family tree &amp; privacy controls</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>Jobs, events, matrimonial &amp; milestone updates</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>Real-time 1-on-1 direct messaging</span>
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
          <Suspense fallback={<Skeleton className="h-96 w-full max-w-md rounded-2xl" />}>
            <LoginContent searchParamsPromise={searchParams} />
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
