import { cn } from "cn";
import { headers } from "next/headers";
import Link from "next/link";
import { SignOutButton } from "@/components/sign-out-button";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { getPendingFamilyRequestCount } from "@/modules/family/queries";

export async function SiteHeader() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  const pendingFamilyCount = session
    ? await getPendingFamilyRequestCount(session.user.id)
    : 0;

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="mx-auto flex min-h-16 max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:flex-nowrap sm:gap-3 sm:py-0">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 text-base font-semibold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span>Community X</span>
        </Link>

        <nav aria-label="Account navigation" className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          {session ? (
            <>
              <Link
                href="/family"
                className={cn(
                  buttonVariants({ variant: "ghost" }),
                  "min-h-11 gap-1.5"
                )}
              >
                <span>Family</span>
                {pendingFamilyCount > 0 && (
                  <Badge variant="default">{pendingFamilyCount}</Badge>
                )}
              </Link>
              <Link
                href="/account"
                className={cn(buttonVariants({ variant: "ghost" }), "min-h-11 gap-2")}
              >
                <span className="max-w-24 truncate sm:max-w-44">
                  {session.user.name}
                </span>
                <Badge variant="secondary" className="hidden sm:inline-flex">
                  {session.user.role ?? "USER"}
                </Badge>
              </Link>
              <SignOutButton />
            </>
          ) : (
            <>
              <Link
                href="/login"
                className={cn(buttonVariants({ variant: "ghost" }), "min-h-11")}
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className={cn(buttonVariants({ variant: "default" }), "min-h-11")}
              >
                Register
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
