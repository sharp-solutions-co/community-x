"use client";

import { Home, ShieldCheck, SquarePen } from "lucide-react";
import Link from "next/link";
import { useComposer } from "@/components/composer-provider";
import { useUnreadDmCount } from "@/components/dm/messages-nav-badge";
import { NewMembersRail } from "@/components/new-members";
import { buttonVariants } from "@/components/ui/button";
import { UserAvatar } from "@/components/user-avatar";
import { formatRoleLabel } from "@/lib/post-theme";
import type { ShellData } from "@/lib/shell-data";
import { railSurface } from "@/lib/surface";
import { cn } from "@/lib/utils";
import type { NewMemberItem } from "@/modules/feed/queries";

export function LeftProfileRail({
  data,
  newMembers = [],
}: {
  data: ShellData;
  newMembers?: NewMemberItem[];
}) {
  const { openComposer } = useComposer();
  const unreadDmCount = useUnreadDmCount(
    data.user?.id ?? "anon",
    data.unreadDmCount
  );

  return (
    <aside
      aria-label="Your profile, shortcuts, and new members"
      className="hidden lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100dvh-6rem)] lg:flex-col lg:gap-3 lg:overflow-y-auto"
    >
      {data.user ? (
        <section className={cn(railSurface, "overflow-hidden")}>
          <Link
            href="/account"
            className="flex flex-col items-center gap-2.5 border-b border-border p-4 text-center transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <UserAvatar
              userId={data.user.id}
              name={data.user.name}
              image={data.user.image}
              size="xl"
            />
            <div className="min-w-0">
              <h2 className="truncate font-heading text-[15px] font-semibold text-foreground">
                {data.user.name}
              </h2>
              <p className="truncate text-xs text-muted-foreground">
                {data.isBanned ? "Suspended" : formatRoleLabel(data.user.role)}
              </p>
            </div>
          </Link>

          <div className="flex flex-col gap-0.5 p-2">
            <Link
              href={data.pendingFamilyCount > 0 ? "/family?tab=requests" : "/family"}
              className="flex min-h-10 items-center justify-between rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground pointer-coarse:min-h-11"
            >
              <span>Family Tree</span>
              {data.pendingFamilyCount > 0 && (
                <span className="font-semibold text-primary tabular-nums">
                  {data.pendingFamilyCount} pending
                </span>
              )}
            </Link>

            {!data.isBanned && (
              <Link
                href="/messages"
                className="flex min-h-10 items-center justify-between rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground pointer-coarse:min-h-11"
              >
                <span>Messages</span>
                {unreadDmCount > 0 && (
                  <span className="font-semibold text-primary tabular-nums">
                    {unreadDmCount} unread
                  </span>
                )}
              </Link>
            )}

            <Link
              href="/account"
              className="flex min-h-10 items-center justify-between rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground pointer-coarse:min-h-11"
            >
              <span>Profile &amp; settings</span>
            </Link>
          </div>
        </section>
      ) : (
        <section className={cn(railSurface, "flex flex-col gap-3 p-4")}>
          <div>
            <h2 className="font-heading text-[15px] font-semibold text-foreground">
              Welcome to Community X
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Sign in to post updates, connect with family, and message neighbors.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Link
              href="/login"
              className={cn(
                buttonVariants({ variant: "default" }),
                "min-h-10 w-full rounded-md text-sm pointer-coarse:min-h-11"
              )}
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "min-h-10 w-full rounded-md text-sm pointer-coarse:min-h-11"
              )}
            >
              Create account
            </Link>
          </div>
        </section>
      )}

      <nav
        aria-label="Community shortcuts"
        className={cn(railSurface, "flex flex-col gap-0.5 p-2")}
      >
        {data.user && !data.isBanned && (
          <button
            type="button"
            onClick={() => openComposer("general")}
            className="flex min-h-10 items-center gap-2.5 rounded-md px-2.5 text-left text-sm font-medium text-primary transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
          >
            <SquarePen className="size-4 shrink-0" aria-hidden="true" />
            <span>Create post</span>
          </button>
        )}

        <Link
          href="/"
          className="flex min-h-10 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground pointer-coarse:min-h-11"
        >
          <Home className="size-4 shrink-0" aria-hidden="true" />
          <span>Feed</span>
        </Link>

        {data.canMod && (
          <Link
            href="/moderation"
            className="flex min-h-10 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground pointer-coarse:min-h-11"
          >
            <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
            <span>Moderation</span>
          </Link>
        )}
      </nav>

      <NewMembersRail
        members={newMembers}
        viewerId={data.user?.id ?? null}
        isBanned={data.isBanned}
      />
    </aside>
  );
}
