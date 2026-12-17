"use client";

import { MessageCircle, UserPlus } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { UserAvatar } from "@/components/user-avatar";
import type { NewMemberFeedGroup } from "@/lib/new-members-feed";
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

function NewMembersList({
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

  return (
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
          <li
            key={member.id}
            className="-mx-2 flex min-h-12 items-center gap-2 rounded-md px-2 py-1 transition-colors hover:bg-muted"
          >
            <Link
              href={`/users/${member.id}`}
              className="group flex min-w-0 flex-1 items-center gap-2 rounded-md py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <UserAvatar
                userId={member.id}
                name={member.name}
                image={member.image}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-foreground group-hover:underline">
                  {member.name}
                </p>
                <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                  {joinedLabel}
                </p>
              </div>
            </Link>
            <Link
              href={buildWelcomeHref(member.id, viewerId)}
              title={`Say hi to ${member.name}`}
              aria-label={`Welcome ${member.name} via message`}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-background text-primary transition-colors hover:border-primary/40 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-11"
            >
              <MessageCircle className="size-3.5" aria-hidden="true" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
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
  if (members.length === 0) return null;

  return (
    <section
      aria-label="New community members"
      className={cn(railSurface, "flex shrink-0 flex-col gap-2.5 p-4")}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-heading text-[15px] font-semibold text-foreground">
            New members
          </h2>
          <p className="text-xs text-muted-foreground">
            Tap to say hello and welcome
          </p>
        </div>
        <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 px-1.5 text-[11px] font-semibold text-primary tabular-nums">
          {members.length}
        </span>
      </div>

      <NewMembersList
        members={members}
        viewerId={viewerId}
        isBanned={isBanned}
      />
    </section>
  );
}

function formatGroupHeadline(members: NewMemberItem[]): string {
  if (members.length === 0) return "";
  if (members.length === 1) return `${members[0].name} joined`;
  if (members.length === 2) {
    return `${members[0].name} & ${members[1].name} joined`;
  }
  const rest = members.length - 2;
  return `${members[0].name}, ${members[1].name} & ${rest} ${rest === 1 ? "other" : "others"} joined`;
}

export function NewMemberFeedCard({
  group,
  viewerId,
  isBanned,
}: {
  group: NewMemberFeedGroup;
  viewerId: string | null;
  isBanned: boolean;
}) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (group.members.length === 0) return null;

  const joinedLabel = formatRelativeTime(group.joinedAt, mounted);

  if (group.members.length === 1) {
    const member = group.members[0];
    const firstName = member.name.split(" ")[0] ?? member.name;

    return (
      <section
        aria-label={`Welcome ${member.name}`}
        className={cn(
          feedSurface,
          "flex items-center justify-between gap-3 border-t-0 px-4 py-3.5 sm:border-t sm:px-5 lg:hidden"
        )}
      >
        <Link
          href={`/users/${member.id}`}
          className="group flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <UserAvatar
            userId={member.id}
            name={member.name}
            image={member.image}
            size="md"
          />
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-primary">
              <UserPlus className="size-3.5 shrink-0" aria-hidden="true" />
              <span>
                New member{joinedLabel ? ` · ${joinedLabel}` : ""}
              </span>
            </span>
            <p className="truncate font-heading text-sm font-semibold text-foreground group-hover:underline">
              {member.name}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              Welcome {firstName} to Community X
            </p>
          </div>
        </Link>

        {!isBanned && (
          <Link
            href={buildWelcomeHref(member.id, viewerId)}
            aria-label={`Say hi to ${member.name}`}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MessageCircle
              className="size-3.5 text-primary"
              aria-hidden="true"
            />
            <span>Say hi</span>
          </Link>
        )}
      </section>
    );
  }

  return (
    <section
      aria-label="New community members"
      className={cn(
        feedSurface,
        "flex flex-col gap-3 border-t-0 px-4 py-3.5 sm:border-t sm:px-5 lg:hidden"
      )}
    >
      <div className="flex items-center gap-3">
        <div className="flex shrink-0 -space-x-2">
          {group.members.slice(0, 3).map((member) => (
            <UserAvatar
              key={member.id}
              userId={member.id}
              name={member.name}
              image={member.image}
              size="sm"
              className="ring-2 ring-card"
            />
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-heading text-sm font-semibold leading-snug text-foreground">
            {formatGroupHeadline(group.members)}
          </p>
          <p className="text-xs text-muted-foreground">
            {joinedLabel
              ? `Joined ${joinedLabel} · Say hello to welcome them`
              : "Say hello to welcome neighbors"}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {group.members.map((member) => {
          const shortName = member.name.split(" ")[0] ?? member.name;
          if (isBanned) {
            return (
              <div
                key={member.id}
                className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-border bg-muted/40 pl-1.5 pr-3 text-xs font-medium text-foreground"
              >
                <UserAvatar
                  userId={member.id}
                  name={member.name}
                  image={member.image}
                  size="sm"
                />
                <span className="max-w-28 truncate">{shortName}</span>
              </div>
            );
          }

          return (
            <Link
              key={member.id}
              href={buildWelcomeHref(member.id, viewerId)}
              aria-label={`Say hi to ${member.name}`}
              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-border bg-muted/30 pl-1.5 pr-3.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <UserAvatar
                userId={member.id}
                name={member.name}
                image={member.image}
                size="sm"
              />
              <span className="max-w-24 truncate">{shortName}</span>
              <span className="inline-flex items-center gap-1 font-semibold text-primary">
                <MessageCircle className="size-3.5" aria-hidden="true" />
                <span>Say hi</span>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
