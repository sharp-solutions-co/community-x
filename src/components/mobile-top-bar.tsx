"use client";

import {
  ArrowLeft,
  MessageCircle,
  Search,
  ShieldCheck,
  UsersRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useUnreadDmCount } from "@/components/dm/messages-nav-badge";
import { useFeedSearch } from "@/components/feed/feed-controls";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ShellData } from "@/lib/shell-data";
import { cn } from "@/lib/utils";

export function MobileTopBar({ data }: { data: ShellData }) {
  const pathname = usePathname();
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { searchInput, setSearchInput, clearSearch } = useFeedSearch();
  const unreadDmCount = useUnreadDmCount(
    data.user?.id ?? "anon",
    data.unreadDmCount
  );

  const hasActiveSearch = searchInput.trim().length > 0;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pathname !== "/") {
      router.push("/");
    }
    inputRef.current?.blur();
  };

  if (searchOpen) {
    return (
      <header className="sticky top-0 z-40 flex h-14 items-center gap-1.5 border-b border-border bg-card px-2 lg:hidden">
        <button
          type="button"
          onClick={() => setSearchOpen(false)}
          aria-label="Close search"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-5" aria-hidden="true" />
        </button>

        <form onSubmit={handleSearchSubmit} role="search" className="relative flex-1">
          <label htmlFor="mobile-nav-search" className="sr-only">
            Search people, jobs, or news
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            ref={inputRef}
            id="mobile-nav-search"
            type="search"
            autoFocus
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setSearchOpen(false);
              }
            }}
            placeholder="Search people, jobs, news..."
            className="h-10 w-full rounded-full border-transparent bg-muted pl-9 pr-11 text-base focus:border-primary focus:bg-card"
          />
          {searchInput.length > 0 && (
            <button
              type="button"
              onClick={() => {
                clearSearch();
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="absolute right-0 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </form>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-2 border-b border-border bg-card px-4 lg:hidden">
      <Link
        href="/"
        className="flex min-h-11 items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <UsersRound className="size-4" aria-hidden="true" />
        </span>
        <span className="font-heading text-lg font-bold tracking-tight text-foreground">
          Community X
        </span>
      </Link>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label={
            hasActiveSearch
              ? "Search Community X, filter active"
              : "Search Community X"
          }
          className="relative inline-flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Search className="size-5" aria-hidden="true" />
          {hasActiveSearch && (
            <span
              className="absolute right-2.5 top-2.5 size-2 rounded-full bg-primary"
              aria-hidden="true"
            />
          )}
        </button>

        {data.user ? (
          <>
            {!data.isBanned && (
              <Link
                href="/messages"
                aria-label={
                  unreadDmCount > 0
                    ? `Messages, ${unreadDmCount} unread`
                    : "Messages"
                }
                className="relative inline-flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <MessageCircle className="size-5" aria-hidden="true" />
                {unreadDmCount > 0 && (
                  <span
                    className="absolute right-2.5 top-2.5 size-2 rounded-full bg-primary"
                    aria-hidden="true"
                  />
                )}
              </Link>
            )}

            {data.canMod && (
              <Link
                href="/moderation"
                aria-label={
                  data.totalModCount > 0
                    ? `Moderation, ${data.totalModCount} pending`
                    : "Moderation"
                }
                className="relative inline-flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ShieldCheck className="size-5" aria-hidden="true" />
                {data.totalModCount > 0 && (
                  <span
                    className="absolute right-2.5 top-2.5 size-2 rounded-full bg-primary"
                    aria-hidden="true"
                  />
                )}
              </Link>
            )}
          </>
        ) : (
          <div className="flex items-center gap-1.5">
            <Link
              href="/login"
              className={cn(
                buttonVariants({ variant: "ghost" }),
                "min-h-11 rounded-md px-3 text-sm"
              )}
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className={cn(
                buttonVariants({ variant: "default" }),
                "min-h-11 rounded-md px-3.5 text-sm"
              )}
            >
              Register
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
