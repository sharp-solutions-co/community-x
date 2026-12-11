"use client";

import { Home, MessageCircle, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUnreadDmCount } from "@/components/dm/messages-nav-badge";
import { UserAvatar } from "@/components/user-avatar";
import { cn } from "@/lib/utils";

export function MobileBottomNav({
  userId,
  userName,
  userImage,
  isBanned,
  initialUnreadDmCount,
  pendingFamilyCount,
  canMod,
  totalModCount,
}: {
  userId: string;
  userName: string;
  userImage?: string | null;
  isBanned: boolean;
  initialUnreadDmCount: number;
  pendingFamilyCount: number;
  canMod: boolean;
  totalModCount: number;
}) {
  const pathname = usePathname();
  const unreadDmCount = useUnreadDmCount(userId, initialUnreadDmCount);

  const isFeed = pathname === "/" || pathname.startsWith("/posts");
  const isMessages = pathname.startsWith("/messages");
  const isFamily = pathname.startsWith("/family");
  const isMod = pathname.startsWith("/moderation");
  const isAccount = pathname.startsWith("/account");

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85 pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="mx-auto flex max-w-lg items-stretch justify-around px-1 py-1">
        <Link
          href="/"
          aria-current={isFeed ? "page" : undefined}
          className={cn(
            "relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            isFeed
              ? "text-primary font-semibold"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <Home className="size-5" />
          <span>Feed</span>
        </Link>

        {!isBanned && (
          <Link
            href="/messages"
            aria-current={isMessages ? "page" : undefined}
            className={cn(
              "relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isMessages
                ? "text-primary font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <div className="relative">
              <MessageCircle className="size-5" />
              {unreadDmCount > 0 && (
                <span className="absolute -right-2 -top-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-4 text-primary-foreground">
                  {unreadDmCount > 99 ? "99+" : unreadDmCount}
                </span>
              )}
            </div>
            <span>Messages</span>
          </Link>
        )}

        <Link
          href="/family"
          aria-current={isFamily ? "page" : undefined}
          className={cn(
            "relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            isFamily
              ? "text-primary font-semibold"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <div className="relative">
            <Users className="size-5" />
            {pendingFamilyCount > 0 && (
              <span className="absolute -right-2 -top-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-4 text-primary-foreground">
                {pendingFamilyCount > 99 ? "99+" : pendingFamilyCount}
              </span>
            )}
          </div>
          <span>Family</span>
        </Link>

        {canMod && (
          <Link
            href="/moderation"
            aria-current={isMod ? "page" : undefined}
            className={cn(
              "relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isMod
                ? "text-primary font-semibold"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <div className="relative">
              <ShieldCheck className="size-5" />
              {totalModCount > 0 && (
                <span className="absolute -right-2 -top-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-4 text-white">
                  {totalModCount > 99 ? "99+" : totalModCount}
                </span>
              )}
            </div>
            <span>Mod</span>
          </Link>
        )}

        <Link
          href="/account"
          aria-current={isAccount ? "page" : undefined}
          className={cn(
            "relative flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            isAccount
              ? "text-primary font-semibold"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          <UserAvatar
            userId={userId}
            name={userName}
            image={userImage}
            size="xs"
            className={cn(isAccount && "ring-2 ring-primary")}
          />
          <span>Account</span>
        </Link>
      </div>
    </nav>
  );
}
