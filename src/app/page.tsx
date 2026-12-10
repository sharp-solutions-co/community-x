import { cn } from "cn";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { auth } from "@/lib/auth";

async function AccountStatusCard() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Welcome to Community X</CardTitle>
          <CardDescription>
            Sign in with your phone number or register to join your community
            feed, family tree, jobs, and events.
          </CardDescription>
        </CardHeader>
        <CardFooter className="flex flex-col gap-3 sm:flex-row">
          <Link
            href="/register"
            className={cn(
              buttonVariants({ variant: "default" }),
              "min-h-11 w-full sm:w-auto"
            )}
          >
            Create account
          </Link>
          <Link
            href="/login"
            className={cn(
              buttonVariants({ variant: "outline" }),
              "min-h-11 w-full sm:w-auto"
            )}
          >
            Sign in
          </Link>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-xl">
            Signed in as {session.user.name}
          </CardTitle>
          <Badge variant="secondary">{session.user.role ?? "USER"}</Badge>
        </div>
        <CardDescription>
          Your account is active. Community feed, family tree, and messaging
          modules will appear here next.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">
          Phone privacy:{" "}
          <span className="font-medium text-foreground">
            {session.user.phoneVisibility ?? "private"}
          </span>
        </p>
      </CardContent>
      <CardFooter>
        <Link
          href="/account"
          className={cn(
            buttonVariants({ variant: "outline" }),
            "min-h-11 w-full sm:w-auto"
          )}
        >
          Manage account & privacy
        </Link>
      </CardFooter>
    </Card>
  );
}

export default function HomePage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8">
      <section className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Community Portal
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Connecting families, local jobs, events, announcements, and trusted
          community updates.
        </p>
      </section>

      <Suspense fallback={<Skeleton className="h-44 w-full rounded-xl" />}>
        <AccountStatusCard />
      </Suspense>
    </div>
  );
}
