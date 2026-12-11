"use client";

import { Home, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessagesNavBadge } from "@/components/dm/messages-nav-badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function DesktopNavLinks({
  userId,
  isBanned,
  unreadDmCount,
  pendingFamilyCount,
  canMod,
  totalModCount,
}: {
  userId: string;
  isBanned: boolean;
  unreadDmCount: number;
  pendingFamilyCount: number;
  canMod: boolean;
  totalModCount: number;
}) {
  const pathname = usePathname();
  const isFeed = pathname === "/" || pathname.startsWith("/posts");
  const isFamily = pathname.startsWith("/family");
  const isMod = pathname.startsWith("/moderation");

  const linkClass = (active: boolean) =>
    cn(
      buttonVariants({ variant: "ghost" }),
      "h-10 gap-1.5 rounded-full px-4 pointer-coarse:h-11",
      active
        ? "bg-accent font-semibold text-accent-foreground hover:bg-accent"
        : "text-muted-foreground hover:text-foreground"
    );

  return (
    <div className="hidden items-center gap-1 md:flex">
      <Link
        href="/"
        aria-current={isFeed ? "page" : undefined}
        className={linkClass(isFeed)}
      >
        <Home className="size-4" />
        <span>Feed</span>
      </Link>

      {!isBanned && (
        <MessagesNavBadge userId={userId} initialCount={unreadDmCount} />
      )}

      <Link
        href={pendingFamilyCount > 0 ? "/family?tab=requests" : "/family"}
        aria-current={isFamily ? "page" : undefined}
        className={linkClass(isFamily)}
      >
        <Users className="size-4" />
        <span>Family</span>
        {pendingFamilyCount > 0 && (
          <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold leading-5 text-primary-foreground tabular-nums">
            {pendingFamilyCount}
          </span>
        )}
      </Link>

      {canMod && (
        <Link
          href="/moderation"
          aria-current={isMod ? "page" : undefined}
          className={linkClass(isMod)}
        >
          <ShieldCheck className="size-4" />
          <span>Moderation</span>
          {totalModCount > 0 && (
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold leading-5 text-primary-foreground tabular-nums">
              {totalModCount}
            </span>
          )}
        </Link>
      )}
    </div>
  );
}
