import { cn } from "cn";
import { headers } from "next/headers";
import Link from "next/link";
import { MessagesNavBadge } from "@/components/dm/messages-nav-badge";
import { SignOutButton } from "@/components/sign-out-button";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { isActivelyBanned, isModeratorOrAdmin } from "@/lib/permissions";
import { getUnreadDmCount } from "@/modules/dm/queries";
import { getPendingFamilyRequestCount } from "@/modules/family/queries";
import { getModerationBadgeCounts } from "@/modules/moderation/queries";

export async function SiteHeader() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  const canMod = Boolean(
    session &&
      !isActivelyBanned(session.user) &&
      isModeratorOrAdmin(session.user.role)
  );

  const [pendingFamilyCount, unreadDmCount, modCounts] = await Promise.all([
    session ? getPendingFamilyRequestCount(session.user.id) : Promise.resolve(0),
    session && !isActivelyBanned(session.user)
      ? getUnreadDmCount(session.user.id).catch((err: unknown) => {
          console.error("Failed to load unread DM count:", err);
          return 0;
        })
      : Promise.resolve(0),
    session && canMod
      ? getModerationBadgeCounts().catch((err: unknown) => {
          console.error("Failed to load moderation badge counts:", err);
          return { pendingCount: 0, openReportsCount: 0 };
        })
      : Promise.resolve({ pendingCount: 0, openReportsCount: 0 }),
  ]);

  const totalModCount = modCounts.pendingCount + modCounts.openReportsCount;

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
              {!isActivelyBanned(session.user) && (
                <MessagesNavBadge
                  userId={session.user.id}
                  initialCount={unreadDmCount}
                />
              )}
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
              {canMod && (
                <Link
                  href="/moderation"
                  className={cn(
                    buttonVariants({ variant: "ghost" }),
                    "min-h-11 gap-1.5"
                  )}
                >
                  <span>Moderation</span>
                  {totalModCount > 0 && (
                    <Badge variant="destructive">{totalModCount}</Badge>
                  )}
                </Link>
              )}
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
