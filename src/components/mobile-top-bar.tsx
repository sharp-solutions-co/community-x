"use client";

import { MessageCircle, Search, ShieldCheck, UsersRound } from "lucide-react";
import Link from "next/link";
import { useUnreadDmCount } from "@/components/dm/messages-nav-badge";
import { buttonVariants } from "@/components/ui/button";
import type { ShellData } from "@/lib/shell-data";
import { cn } from "@/lib/utils";

export function MobileTopBar({ data }: { data: ShellData }) {
  const unreadDmCount = useUnreadDmCount(
    data.user?.id ?? "anon",
    data.unreadDmCount
  );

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
        {data.user ? (
          <>
            <Link
              href="/#feed-search"
              aria-label="Search Community X"
              className="inline-flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Search className="size-5" aria-hidden="true" />
            </Link>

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
