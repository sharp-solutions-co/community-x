"use client";

import { Home, MessageCircle, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUnreadDmCount } from "@/components/dm/messages-nav-badge";
import { UserAvatar } from "@/components/user-avatar";
import { cn } from "@/lib/utils";

function NavItem({
  href,
  active,
  icon,
  label,
  badgeCount = 0,
  badgeTone = "primary",
}: {
  href: string;
  active: boolean;
  icon: React.ReactNode;
  label: string;
  badgeCount?: number;
  badgeTone?: "primary" | "danger";
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex h-16 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "font-semibold text-foreground"
          : "text-muted-foreground hover:text-foreground"
      )}
    >
      <span
        className={cn(
          "relative flex h-8 w-14 items-center justify-center rounded-full transition-colors",
          active && "bg-accent text-accent-foreground"
        )}
      >
        {icon}
        {badgeCount > 0 && (
          <span
            className={cn(
              "absolute right-1.5 top-0.5 inline-flex min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold leading-4 tabular-nums",
              badgeTone === "danger"
                ? "bg-red-600 text-white"
                : "bg-primary text-primary-foreground"
            )}
          >
            {badgeCount > 99 ? "99+" : badgeCount}
          </span>
        )}
      </span>
      <span className="truncate">{label}</span>
    </Link>
  );
}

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
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/60 bg-background/95 shadow-[0_-4px_20px_-12px_oklch(0_0_0/0.15)] backdrop-blur-xl supports-[backdrop-filter]:bg-background/85 pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="mx-auto flex max-w-lg items-stretch justify-around px-1">
        <NavItem
          href="/"
          active={isFeed}
          icon={<Home className="size-5" />}
          label="Feed"
        />

        {!isBanned && (
          <NavItem
            href="/messages"
            active={isMessages}
            icon={<MessageCircle className="size-5" />}
            label="Messages"
            badgeCount={unreadDmCount}
          />
        )}

        <NavItem
          href={pendingFamilyCount > 0 ? "/family?tab=requests" : "/family"}
          active={isFamily}
          icon={<Users className="size-5" />}
          label="Family"
          badgeCount={pendingFamilyCount}
        />

        {canMod && (
          <NavItem
            href="/moderation"
            active={isMod}
            icon={<ShieldCheck className="size-5" />}
            label="Mod"
            badgeCount={totalModCount}
            badgeTone="danger"
          />
        )}

        <NavItem
          href="/account"
          active={isAccount}
          icon={
            <UserAvatar
              userId={userId}
              name={userName}
              image={userImage}
              size="xs"
              className={cn(isAccount && "ring-2 ring-primary")}
            />
          }
          label="Account"
        />
      </div>
    </nav>
  );
}
