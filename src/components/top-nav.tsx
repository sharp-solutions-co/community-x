"use client";

import {
  Home,
  MessageCircle,
  Search,
  ShieldCheck,
  SquarePen,
  UsersRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useComposer } from "@/components/composer-provider";
import { useUnreadDmCount } from "@/components/dm/messages-nav-badge";
import { useFeedSearch } from "@/components/feed/feed-controls";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/user-avatar";
import type { ShellData } from "@/lib/shell-data";
import { cn } from "@/lib/utils";

function TopNavTab({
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
        "relative inline-flex h-full min-w-16 flex-col items-center justify-center gap-0.5 border-b-2 px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "border-primary font-semibold text-primary"
          : "border-transparent text-muted-foreground hover:text-foreground"
      )}
    >
      <span className="relative flex items-center justify-center">
        {icon}
        {badgeCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-2.5 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-4 text-primary-foreground tabular-nums"
          >
            {badgeCount > 99 ? "99+" : badgeCount}
          </span>
        )}
      </span>
      <span>
        {label}
        {badgeCount > 0 && (
          <span className="sr-only">, {badgeCount} pending</span>
        )}
      </span>
    </Link>
  );
}

export function TopNav({ data }: { data: ShellData }) {
  const pathname = usePathname();
  const router = useRouter();
  const { openComposer } = useComposer();
  const { searchInput, setSearchInput, clearSearch } = useFeedSearch();
  const unreadDmCount = useUnreadDmCount(
    data.user?.id ?? "anon",
    data.unreadDmCount
  );

  const isFeed = pathname === "/" || pathname.startsWith("/posts");
  const isMessages = pathname.startsWith("/messages");
  const isMod = pathname.startsWith("/moderation");

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pathname !== "/") {
      router.push("/");
    }
  };

  return (
    <header className="sticky top-0 z-40 hidden border-b border-border bg-card lg:block">
      <div className="mx-auto flex h-14 max-w-[1160px] items-center justify-between gap-4 px-5">
        <div className="flex min-w-0 max-w-sm flex-1 items-center gap-3">
          <Link
            href="/"
            aria-label="Community X Home"
            className="flex shrink-0 items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <UsersRound className="size-4" aria-hidden="true" />
            </span>
            <span className="hidden font-heading text-base font-bold tracking-tight text-foreground xl:inline">
              Community X
            </span>
          </Link>

          <form onSubmit={handleSearchSubmit} role="search" className="relative flex-1">
            <label htmlFor="top-nav-search" className="sr-only">
              Search people, jobs, or news
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="top-nav-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search people, jobs, news..."
              className="h-9 w-full rounded-full border-transparent bg-muted pl-9 pr-9 text-sm focus:border-primary focus:bg-card"
            />
            {searchInput.length > 0 && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:right-0 pointer-coarse:size-11"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </form>
        </div>

        <nav aria-label="Primary navigation" className="flex h-full items-stretch gap-1">
          <TopNavTab
            href="/"
            active={isFeed}
            icon={<Home className="size-5" aria-hidden="true" />}
            label="Home"
          />

          {data.user && (
            <>
              {!data.isBanned && (
                <TopNavTab
                  href="/messages"
                  active={isMessages}
                  icon={<MessageCircle className="size-5" aria-hidden="true" />}
                  label="Messages"
                  badgeCount={unreadDmCount}
                />
              )}

              {data.canMod && (
                <TopNavTab
                  href="/moderation"
                  active={isMod}
                  icon={<ShieldCheck className="size-5" aria-hidden="true" />}
                  label="Moderation"
                  badgeCount={data.totalModCount}
                />
              )}
            </>
          )}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          {data.user ? (
            <>
              {!data.isBanned && (
                <Button
                  type="button"
                  onClick={() => openComposer("general")}
                  className="h-9 gap-1.5 rounded-md bg-primary px-3.5 text-sm font-medium text-primary-foreground hover:bg-primary-hover pointer-coarse:min-h-11"
                >
                  <SquarePen className="size-4" aria-hidden="true" />
                  <span>Post</span>
                </Button>
              )}
              <Link
                href={
                  data.pendingContactsCount > 0
                    ? "/account?tab=requests#trusted-contacts"
                    : "/account"
                }
                title={
                  data.pendingContactsCount > 0
                    ? `${data.user.name} · Profile & ${data.pendingContactsCount} contact request${data.pendingContactsCount === 1 ? "" : "s"}`
                    : `${data.user.name} · Profile & settings`
                }
                aria-label={
                  data.pendingContactsCount > 0
                    ? `Profile: ${data.user.name}, ${data.pendingContactsCount} pending contact requests`
                    : `Profile: ${data.user.name}`
                }
                className="relative inline-flex size-9 items-center justify-center rounded-full ring-offset-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-11"
              >
                <UserAvatar
                  userId={data.user.id}
                  name={data.user.name}
                  image={data.user.image}
                  size="sm"
                />
                {data.pendingContactsCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-4 text-primary-foreground tabular-nums"
                  >
                    {data.pendingContactsCount > 99
                      ? "99+"
                      : data.pendingContactsCount}
                  </span>
                )}
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className={cn(
                  buttonVariants({ variant: "ghost" }),
                  "h-9 rounded-md px-3 text-sm pointer-coarse:min-h-11"
                )}
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className={cn(
                  buttonVariants({ variant: "default" }),
                  "h-9 rounded-md px-3.5 text-sm pointer-coarse:min-h-11"
                )}
              >
                Register
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
