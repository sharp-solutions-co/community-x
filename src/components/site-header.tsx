import { UsersRound } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { DmUnreadSync } from "@/components/dm/messages-nav-badge";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import { DesktopNavLinks } from "@/components/nav-links";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { UserAvatar } from "@/components/user-avatar";
import { auth } from "@/lib/auth";
import { isActivelyBanned, isModeratorOrAdmin } from "@/lib/permissions";
import { formatRoleLabel } from "@/lib/post-theme";
import { cn } from "@/lib/utils";
import { getUnreadDmCount } from "@/modules/dm/queries";
import { getPendingFamilyRequestCount } from "@/modules/family/queries";
import { getModerationBadgeCounts } from "@/modules/moderation/queries";

export async function SiteHeader() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  const isBanned = Boolean(session && isActivelyBanned(session.user));
  const canMod = Boolean(
    session && !isBanned && isModeratorOrAdmin(session.user.role)
  );

  const [pendingFamilyCount, unreadDmCount, modCounts] = await Promise.all([
    session ? getPendingFamilyRequestCount(session.user.id) : Promise.resolve(0),
    session && !isBanned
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
    <>
      {session && !isBanned && (
        <DmUnreadSync
          userId={session.user.id}
          initialCount={unreadDmCount}
        />
      )}
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-xl supports-[backdrop-filter]:bg-background/75">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4 sm:px-6 md:h-16">
          <div className="flex items-center gap-5">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center gap-2.5 rounded-xl font-heading text-lg font-bold tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-chart-1 text-primary-foreground shadow-xs ring-1 ring-inset ring-white/20">
                <UsersRound className="size-4" aria-hidden="true" />
              </span>
              <span>Community X</span>
            </Link>

            {session && (
              <DesktopNavLinks
                userId={session.user.id}
                isBanned={isBanned}
                unreadDmCount={unreadDmCount}
                pendingFamilyCount={pendingFamilyCount}
                canMod={canMod}
                totalModCount={totalModCount}
              />
            )}
          </div>

          <nav
            aria-label="Account navigation"
            className="flex items-center gap-1.5 sm:gap-2"
          >
            <ThemeToggle variant="icon" />

            {session ? (
              <Link
                href="/account"
                aria-label={`Account: ${session.user.name}`}
                className={cn(
                  buttonVariants({ variant: "ghost" }),
                  "h-11 gap-2 rounded-full p-1 md:pl-1.5 md:pr-3"
                )}
              >
                <UserAvatar
                  userId={session.user.id}
                  name={session.user.name}
                  image={!isBanned ? session.user.image : null}
                  size="sm"
                />
                <span className="hidden max-w-36 truncate text-sm font-medium md:inline">
                  {session.user.name}
                </span>
                {session.user.role && session.user.role !== "USER" && (
                  <Badge variant="secondary" className="hidden md:inline-flex">
                    {formatRoleLabel(session.user.role)}
                  </Badge>
                )}
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className={cn(
                    buttonVariants({ variant: "ghost" }),
                    "h-10 rounded-full px-3.5 pointer-coarse:h-11"
                  )}
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  className={cn(
                    buttonVariants({ variant: "default" }),
                    "h-10 rounded-full px-4 pointer-coarse:h-11"
                  )}
                >
                  Register
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {session && (
        <MobileBottomNav
          userId={session.user.id}
          userName={session.user.name}
          userImage={!isBanned ? session.user.image : null}
          isBanned={isBanned}
          initialUnreadDmCount={unreadDmCount}
          pendingFamilyCount={pendingFamilyCount}
          canMod={canMod}
          totalModCount={totalModCount}
        />
      )}
    </>
  );
}
