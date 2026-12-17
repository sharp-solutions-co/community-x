"use client";

import {
  Home,
  LogIn,
  MessageCircle,
  PlusSquare,
  User,
  UserPlus,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useComposer } from "@/components/composer-provider";
import { useUnreadDmCount } from "@/components/dm/messages-nav-badge";
import type { ShellData } from "@/lib/shell-data";
import { cn } from "@/lib/utils";

function NavItem({
  href,
  active,
  icon,
  label,
  badgeCount = 0,
}: {
  href: string;
  active: boolean;
  icon: React.ReactNode;
  label: string;
  badgeCount?: number;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "font-semibold text-primary"
          : "text-muted-foreground hover:text-foreground"
      )}
    >
      <span className="relative flex items-center justify-center">
        {icon}
        {badgeCount > 0 && (
          <span className="absolute -right-2 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-4 text-primary-foreground tabular-nums">
            {badgeCount > 99 ? "99+" : badgeCount}
          </span>
        )}
      </span>
      <span className="truncate">{label}</span>
    </Link>
  );
}

export function MobileBottomNav({ data }: { data: ShellData }) {
  const pathname = usePathname();
  const { openComposer } = useComposer();
  const unreadDmCount = useUnreadDmCount(
    data.user?.id ?? "anon",
    data.unreadDmCount
  );

  if (!data.user) {
    if (pathname === "/login" || pathname === "/register") {
      return null;
    }
    return (
      <nav
        data-mobile-nav
        aria-label="Mobile account navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="mx-auto flex max-w-lg items-center gap-2 px-3 py-2">
          <Link
            href="/"
            aria-current={pathname === "/" ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              pathname === "/"
                ? "bg-muted font-semibold text-primary"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            )}
          >
            <Home className="size-4" aria-hidden="true" />
            <span>Feed</span>
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-border px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <LogIn className="size-4" aria-hidden="true" />
              <span>Sign in</span>
            </Link>
            <Link
              href="/register"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <UserPlus className="size-4" aria-hidden="true" />
              <span>Join</span>
            </Link>
          </div>
        </div>
      </nav>
    );
  }

  const isFeed = pathname === "/" || pathname.startsWith("/posts");
  const isFamily = pathname.startsWith("/family");
  const isMessages = pathname.startsWith("/messages");
  const isAccount = pathname.startsWith("/account");

  return (
    <nav
      data-mobile-nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div
        className={cn(
          "mx-auto grid max-w-lg items-center px-2",
          data.isBanned ? "grid-cols-3" : "grid-cols-5"
        )}
      >
        <NavItem
          href="/"
          active={isFeed}
          icon={<Home className="size-5" aria-hidden="true" />}
          label="Home"
        />

        <NavItem
          href={data.pendingFamilyCount > 0 ? "/family?tab=requests" : "/family"}
          active={isFamily}
          icon={<Users className="size-5" aria-hidden="true" />}
          label="Family"
          badgeCount={data.pendingFamilyCount}
        />

        {!data.isBanned && (
          <button
            type="button"
            onClick={() => openComposer("general")}
            aria-label="Create post"
            className="flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <PlusSquare className="size-6" aria-hidden="true" />
            <span>Create</span>
          </button>
        )}

        {!data.isBanned && (
          <NavItem
            href="/messages"
            active={isMessages}
            icon={<MessageCircle className="size-5" aria-hidden="true" />}
            label="Messages"
            badgeCount={unreadDmCount}
          />
        )}

        <NavItem
          href="/account"
          active={isAccount}
          icon={<User className="size-5" aria-hidden="true" />}
          label="Profile"
        />
      </div>
    </nav>
  );
}
