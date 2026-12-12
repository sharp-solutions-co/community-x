"use client";

import { MessageCircle, Users } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { UserAvatar } from "@/components/user-avatar";
import { formatRelativeTime } from "@/lib/post-theme";
import { railSurface } from "@/lib/surface";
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
  onNavigate,
}: {
  members: NewMemberItem[];
  viewerId: string | null;
  isBanned: boolean;
  onNavigate?: () => void;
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
          <li key={member.id}>
            <Link
              href={buildWelcomeHref(member.id, viewerId)}
              onClick={onNavigate}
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

      <NewMembersList
        members={members}
        viewerId={viewerId}
        isBanned={isBanned}
      />
    </section>
  );
}

export function NewMembersSheetTrigger({
  members,
  viewerId,
  isBanned,
}: {
  members: NewMemberItem[];
  viewerId: string | null;
  isBanned: boolean;
}) {
  const [open, setOpen] = useState(false);
  if (members.length === 0) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-center gap-2 px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
          >
            <Users className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">New members</span>
            <span className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-muted px-1.5 text-[11px] font-semibold text-muted-foreground tabular-nums">
              {members.length}
            </span>
          </button>
        }
      />

      <DialogContent className="max-h-[85dvh] gap-3 overflow-hidden sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New members</DialogTitle>
          <DialogDescription>
            Say hello and welcome neighbors who recently joined.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[65dvh] overflow-y-auto px-1">
          <NewMembersList
            members={members}
            viewerId={viewerId}
            isBanned={isBanned}
            onNavigate={() => setOpen(false)}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
