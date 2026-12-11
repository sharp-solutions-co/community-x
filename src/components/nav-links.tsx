"use client";

import { Home, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessagesNavBadge } from "@/components/dm/messages-nav-badge";
import { Badge } from "@/components/ui/badge";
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

  return (
    <div className="hidden items-center gap-1 md:flex">
      <Link
        href="/"
        aria-current={isFeed ? "page" : undefined}
        className={cn(
          buttonVariants({ variant: isFeed ? "secondary" : "ghost" }),
          "min-h-10 gap-1.5 rounded-full px-3.5",
          isFeed && "font-semibold"
        )}
      >
        <Home className="size-4" />
        <span>Feed</span>
      </Link>

      {!isBanned && (
        <MessagesNavBadge userId={userId} initialCount={unreadDmCount} />
      )}

      <Link
        href="/family"
        aria-current={isFamily ? "page" : undefined}
        className={cn(
          buttonVariants({ variant: isFamily ? "secondary" : "ghost" }),
          "min-h-10 gap-1.5 rounded-full px-3.5",
          isFamily && "font-semibold"
        )}
      >
        <Users className="size-4" />
        <span>Family</span>
        {pendingFamilyCount > 0 && (
          <Badge variant="default">{pendingFamilyCount}</Badge>
        )}
      </Link>

      {canMod && (
        <Link
          href="/moderation"
          aria-current={isMod ? "page" : undefined}
          className={cn(
            buttonVariants({ variant: isMod ? "secondary" : "ghost" }),
            "min-h-10 gap-1.5 rounded-full px-3.5",
            isMod && "font-semibold"
          )}
        >
          <ShieldCheck className="size-4" />
          <span>Moderation</span>
          {totalModCount > 0 && (
            <Badge variant="destructive">{totalModCount}</Badge>
          )}
        </Link>
      )}
    </div>
  );
}
