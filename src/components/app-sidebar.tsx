"use client";

import {
  Home,
  MessageCircle,
  ShieldCheck,
  SquarePen,
  User,
  Users,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useComposer } from "@/components/composer-provider";
import { useUnreadDmCount } from "@/components/dm/messages-nav-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { UserAvatar } from "@/components/user-avatar";
import { formatRoleLabel } from "@/lib/post-theme";
import type { ShellData } from "@/lib/shell-data";
import { cn } from "@/lib/utils";

function SidebarLink({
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
        "flex min-h-11 items-center justify-between gap-3 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "bg-secondary font-semibold text-secondary-foreground"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      )}
    >
      <span className="flex items-center gap-3">
        {icon}
        <span>{label}</span>
      </span>
      {badgeCount > 0 && (
        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground tabular-nums">
          {badgeCount > 99 ? "99+" : badgeCount}
        </span>
      )}
    </Link>
  );
}

export function AppSidebar({ data }: { data: ShellData }) {
  const pathname = usePathname();
  const { openComposer } = useComposer();
  const unreadDmCount = useUnreadDmCount(
    data.user?.id ?? "anon",
    data.unreadDmCount
  );

  const isFeed = pathname === "/" || pathname.startsWith("/posts");
  const isFamily = pathname.startsWith("/family");
  const isMessages = pathname.startsWith("/messages");
  const isMod = pathname.startsWith("/moderation");
  const isAccount = pathname.startsWith("/account");

  return (
    <aside
      aria-label="Primary navigation"
      className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-between lg:gap-4 lg:overflow-y-auto lg:border-r lg:border-border lg:py-6 lg:pr-4"
    >
      <div className="flex flex-col gap-5">
        <Link
          href="/"
          className="flex min-h-11 items-center gap-2.5 rounded-md px-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <UsersRound className="size-4" aria-hidden="true" />
          </span>
          <span className="font-heading text-xl font-bold tracking-tight text-foreground">
            Community X
          </span>
        </Link>

        <nav aria-label="Main sections" className="flex flex-col gap-1">
          <SidebarLink
            href="/"
            active={isFeed}
            icon={<Home className="size-5" aria-hidden="true" />}
            label="Home"
          />

          {data.user && (
            <>
              <SidebarLink
                href={data.pendingFamilyCount > 0 ? "/family?tab=requests" : "/family"}
                active={isFamily}
                icon={<Users className="size-5" aria-hidden="true" />}
                label="Family"
                badgeCount={data.pendingFamilyCount}
              />

              {!data.isBanned && (
                <SidebarLink
                  href="/messages"
                  active={isMessages}
                  icon={<MessageCircle className="size-5" aria-hidden="true" />}
                  label="Messages"
                  badgeCount={unreadDmCount}
                />
              )}

              {data.canMod && (
                <SidebarLink
                  href="/moderation"
                  active={isMod}
                  icon={<ShieldCheck className="size-5" aria-hidden="true" />}
                  label="Moderation"
                  badgeCount={data.totalModCount}
                />
              )}

              <SidebarLink
                href="/account"
                active={isAccount}
                icon={<User className="size-5" aria-hidden="true" />}
                label="Profile"
              />
            </>
          )}
        </nav>

        {data.user && !data.isBanned && (
          <Button
            type="button"
            onClick={() => openComposer("job")}
            className="min-h-11 w-full gap-2 rounded-md bg-primary text-primary-foreground hover:bg-primary-hover"
          >
            <SquarePen className="size-4" aria-hidden="true" />
            <span>Create post</span>
          </Button>
        )}
      </div>

      <div className="border-t border-border pt-4">
        {data.user ? (
          <Link
            href="/account"
            className="flex min-h-11 items-center gap-3 rounded-md px-2 py-1.5 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <UserAvatar
              userId={data.user.id}
              name={data.user.name}
              image={data.user.image}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">
                {data.user.name}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {data.isBanned ? "Suspended" : formatRoleLabel(data.user.role)}
              </p>
            </div>
          </Link>
        ) : (
          <div className="flex flex-col gap-2">
            <Link
              href="/login"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "min-h-11 w-full rounded-md"
              )}
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className={cn(
                buttonVariants({ variant: "default" }),
                "min-h-11 w-full rounded-md"
              )}
            >
              Register
            </Link>
          </div>
        )}
      </div>
    </aside>
  );
}
