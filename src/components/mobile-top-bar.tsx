"use client";

import { Search, ShieldCheck, UsersRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useFeedSearch } from "@/components/feed/feed-controls";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/user-avatar";
import type { ShellData } from "@/lib/shell-data";
import { cn } from "@/lib/utils";

export function MobileTopBar({ data }: { data: ShellData }) {
  const pathname = usePathname();
  const { searchInput, setSearchInput, clearSearch } = useFeedSearch();

  if (pathname !== "/") {
    return null;
  }

  return (
    <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-border bg-card px-3 lg:hidden">
      {data.user ? (
        <Link
          href="/account"
          aria-label="Account settings"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <UserAvatar
            userId={data.user.id}
            name={data.user.name}
            image={data.user.image}
            size="sm"
          />
        </Link>
      ) : (
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground"
        >
          <UsersRound className="size-4" />
        </span>
      )}

      <div role="search" className="relative min-w-0 flex-1">
        <label htmlFor="mobile-feed-search" className="sr-only">
          Search people, jobs, or news
        </label>
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          id="mobile-feed-search"
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search people, jobs, news..."
          className="h-10 w-full rounded-full border-transparent bg-muted pl-9 pr-11 text-base focus:border-primary focus:bg-card"
        />
        {searchInput.length > 0 && (
          <button
            type="button"
            onClick={clearSearch}
            aria-label="Clear search"
            className="absolute right-0 top-1/2 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {data.user ? (
        data.canMod && (
          <Link
            href="/moderation"
            aria-label={
              data.totalModCount > 0
                ? `Moderation, ${data.totalModCount} pending`
                : "Moderation"
            }
            className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ShieldCheck className="size-5" aria-hidden="true" />
            {data.totalModCount > 0 && (
              <span
                className="absolute right-2.5 top-2.5 size-2 rounded-full bg-primary"
                aria-hidden="true"
              />
            )}
          </Link>
        )
      ) : (
        <Link
          href="/login"
          className={cn(
            buttonVariants({ variant: "default" }),
            "min-h-10 shrink-0 rounded-full px-3.5 text-xs font-semibold pointer-coarse:min-h-11"
          )}
        >
          Sign in
        </Link>
      )}
    </header>
  );
}
