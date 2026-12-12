"use client";

import { MessageCircle } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { UserAvatar } from "@/components/user-avatar";
import { formatRelativeTime } from "@/lib/post-theme";
import { feedSurface, railSurface } from "@/lib/surface";
import { cn } from "@/lib/utils";
import type { NewMemberItem } from "@/modules/feed/queries";

const emptySubscribe = () => () => {};

function buildWelcomeHref(memberId: string, viewerId: string | null): string {
  const dmPath = `/messages?to=${encodeURIComponent(memberId)}`;
  if (viewerId) {
    return dmPath;
  }
  return `/login?next=${encodeURIComponent(dmPath)}`;
}

export function NewMembersRail({
  members,
  viewerId,
  isBanned,
}: {
  members: NewMemberItem[];
  viewerId: string | null;
  isBanned: boolean;
}) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (members.length === 0) return null;

  return (
    <section
      aria-label="New community members"
      className={cn(railSurface, "flex flex-col gap-2.5 p-4")}
    >
      <div>
        <h2 className="font-heading text-[15px] font-semibold text-foreground">
          New members
        </h2>
        <p className="text-xs text-muted-foreground">
          Welcome neighbors who recently joined
        </p>
      </div>

      <ul className="flex flex-col gap-1">
        {members.map((member) => {
          const joinedLabel = `Joined ${formatRelativeTime(member.createdAt, mounted)}`;

          if (isBanned) {
            return (
              <li
                key={member.id}
                className="-mx-2 flex min-h-12 items-center gap-2.5 px-2 py-1.5"
              >
                <UserAvatar
                  userId={member.id}
                  name={member.name}
                  image={member.image}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {member.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground tabular-nums">
                    {joinedLabel}
                  </p>
                </div>
              </li>
            );
          }

          return (
            <li key={member.id}>
              <Link
                href={buildWelcomeHref(member.id, viewerId)}
                aria-label={`Welcome ${member.name} via message`}
                className="-mx-2 flex min-h-12 items-center gap-2.5 rounded-md px-2 py-1.5 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <UserAvatar
                  userId={member.id}
                  name={member.name}
                  image={member.image}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {member.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground tabular-nums">
                    {joinedLabel}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-semibold text-primary">
                  <MessageCircle className="size-3" aria-hidden="true" />
                  <span>Say hi</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function NewMembersStrip({
  members,
  viewerId,
  isBanned,
}: {
  members: NewMemberItem[];
  viewerId: string | null;
  isBanned: boolean;
}) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (members.length === 0) return null;

  return (
    <section
      aria-label="New community members"
      className={cn(feedSurface, "flex flex-col gap-2.5 py-3 lg:hidden")}
    >
      <div className="flex items-center justify-between px-4">
        <h2 className="font-heading text-sm font-semibold text-foreground">
          New members
        </h2>
        <span className="text-xs text-muted-foreground">
          Say hello &amp; welcome
        </span>
      </div>

      <ul className="flex snap-x gap-2.5 overflow-x-auto px-4 pb-1">
        {members.map((member) => {
          const joinedLabel = `Joined ${formatRelativeTime(member.createdAt, mounted)}`;
          const content = (
            <>
              <div className="flex items-center justify-between gap-2">
                <UserAvatar
                  userId={member.id}
                  name={member.name}
                  image={member.image}
                  size="sm"
                />
                {!isBanned && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[11px] font-semibold text-primary">
                    <MessageCircle className="size-3" aria-hidden="true" />
                    <span>Say hi</span>
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-foreground">
                  {member.name}
                </p>
                <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                  {joinedLabel}
                </p>
              </div>
            </>
          );

          return (
            <li key={member.id} className="w-36 shrink-0 snap-start">
              {isBanned ? (
                <div className="flex min-h-11 flex-col gap-2 rounded-lg border border-border bg-background p-2.5">
                  {content}
                </div>
              ) : (
                <Link
                  href={buildWelcomeHref(member.id, viewerId)}
                  aria-label={`Welcome ${member.name} via message`}
                  className="flex min-h-11 flex-col gap-2 rounded-lg border border-border bg-background p-2.5 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {content}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
