"use client";

import {
  Calendar,
  Check,
  FileText,
  MessageCircle,
  Phone,
  Settings,
  UserMinus,
  UserPlus,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { ReportDialog } from "@/components/moderation/report-dialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { UserAvatar } from "@/components/user-avatar";
import { formatRoleLabel } from "@/lib/post-theme";
import { cn } from "@/lib/utils";
import {
  cancelTrustedContactRequestAction,
  removeTrustedContactAction,
  respondTrustedContactRequestAction,
  sendTrustedContactRequestAction,
} from "@/modules/contacts/actions";
import type { PublicUserProfileDTO } from "@/modules/users/queries";

const emptySubscribe = () => () => {};

function formatJoinDate(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    year: "numeric",
    timeZone,
  }).format(new Date(iso));
}

export function UserProfileHeader({
  profile,
  viewerId,
  viewerIsBanned = false,
}: {
  profile: PublicUserProfileDTO;
  viewerId: string | null;
  viewerIsBanned?: boolean;
}) {
  const router = useRouter();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const timeZone = mounted ? undefined : "UTC";
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const isSelf = viewerId === profile.id;
  const canInteract =
    Boolean(viewerId) &&
    !viewerIsBanned &&
    !isSelf &&
    profile.isActive &&
    !profile.isBlocked;

  async function handleAddContact() {
    setBusy(true);
    try {
      const result = await sendTrustedContactRequestAction({
        targetUserId: profile.id,
        message: null,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Trusted contact request sent to ${profile.name}.`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleRespond(decision: "accepted" | "declined") {
    if (!profile.connectionId) return;
    setBusy(true);
    try {
      const result = await respondTrustedContactRequestAction({
        requestId: profile.connectionId,
        decision,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        decision === "accepted"
          ? "Trusted contact added."
          : "Request declined."
      );
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    if (!profile.connectionId) return;
    setBusy(true);
    try {
      const result = await cancelTrustedContactRequestAction(
        profile.connectionId
      );
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Request cancelled.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove() {
    if (!profile.connectionId) return;
    setBusy(true);
    try {
      const result = await removeTrustedContactAction(profile.connectionId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setConfirmRemove(false);
      toast.success("Removed from trusted contacts.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="py-0">
      <CardContent className="flex flex-col gap-4 p-4 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
            <UserAvatar
              userId={profile.id}
              name={profile.name}
              image={profile.image}
              size="xl"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate font-heading text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                  {profile.name}
                </h1>
                {profile.role !== "USER" && (
                  <Badge variant="secondary">
                    {formatRoleLabel(profile.role)}
                  </Badge>
                )}
                {!profile.isActive && (
                  <Badge variant="destructive">Suspended</Badge>
                )}
                {profile.connectionStatus === "accepted" && (
                  <Badge variant="secondary" className="gap-1">
                    <Check className="size-3" aria-hidden="true" />
                    Trusted contact
                  </Badge>
                )}
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground sm:text-sm">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Calendar className="size-3.5" aria-hidden="true" />
                  Joined {formatJoinDate(profile.joinedAt, timeZone)}
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <FileText className="size-3.5" aria-hidden="true" />
                  {profile.postCount}{" "}
                  {profile.postCount === 1 ? "post" : "posts"}
                </span>
              </div>
            </div>
          </div>

          {isSelf && (
            <Link
              href="/account"
              className={cn(
                buttonVariants({ variant: "outline" }),
                "min-h-11 shrink-0 gap-1.5"
              )}
            >
              <Settings className="size-4" aria-hidden="true" />
              <span>Edit profile</span>
            </Link>
          )}
        </div>

        {(profile.phoneNumber || canInteract || (!viewerId && profile.isActive)) && (
          <div className="flex flex-col gap-2.5 border-t border-border/60 pt-3">
            <div
              className={cn(
                "grid gap-2 sm:flex sm:flex-wrap sm:items-center",
                isSelf ? "grid-cols-1" : "grid-cols-2"
              )}
            >
              {!viewerId && profile.isActive && (
                <>
                  <Link
                    href={`/login?next=${encodeURIComponent(`/messages?to=${profile.id}`)}`}
                    className={cn(
                      buttonVariants({ variant: "default" }),
                      "min-h-11 gap-1.5"
                    )}
                  >
                    <MessageCircle className="size-4" aria-hidden="true" />
                    <span>Message</span>
                  </Link>
                  <Link
                    href={`/login?next=${encodeURIComponent(`/users/${profile.id}`)}`}
                    className={cn(
                      buttonVariants({ variant: "outline" }),
                      "min-h-11 gap-1.5"
                    )}
                  >
                    <UserPlus className="size-4" aria-hidden="true" />
                    <span>Add contact</span>
                  </Link>
                </>
              )}

              {canInteract && (
                <Link
                  href={`/messages?to=${encodeURIComponent(profile.id)}`}
                  className={cn(
                    buttonVariants({ variant: "default" }),
                    "min-h-11 gap-1.5"
                  )}
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  <span>Message</span>
                </Link>
              )}

              {profile.phoneNumber && (
                <a
                  href={`tel:${profile.phoneNumber}`}
                  className={cn(
                    buttonVariants({ variant: "outline" }),
                    "min-h-11 gap-1.5 font-mono text-xs sm:text-sm",
                    !viewerId && profile.isActive && "col-span-2 sm:col-span-1",
                    isSelf && "w-fit"
                  )}
                >
                  <Phone className="size-4 text-primary" aria-hidden="true" />
                  <span className="truncate">{profile.phoneNumber}</span>
                </a>
              )}

              {canInteract && profile.connectionStatus === "none" && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void handleAddContact()}
                  className={cn(
                    "min-h-11 gap-1.5",
                    profile.phoneNumber && "col-span-2 sm:col-span-1"
                  )}
                >
                  <UserPlus className="size-4" aria-hidden="true" />
                  <span>Add contact</span>
                </Button>
              )}

              {canInteract && profile.connectionStatus === "pending_outgoing" && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void handleCancel()}
                  className={cn(
                    "min-h-11 gap-1.5",
                    profile.phoneNumber && "col-span-2 sm:col-span-1"
                  )}
                >
                  <X className="size-4" aria-hidden="true" />
                  <span>Cancel request</span>
                </Button>
              )}

              {canInteract && profile.connectionStatus === "pending_incoming" && (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void handleRespond("accepted")}
                    className="min-h-11 gap-1.5"
                  >
                    <Check className="size-4" aria-hidden="true" />
                    <span>Accept contact</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void handleRespond("declined")}
                    className="min-h-11 gap-1.5"
                  >
                    <X className="size-4" aria-hidden="true" />
                    <span>Decline</span>
                  </Button>
                </>
              )}
            </div>

            {canInteract && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-2">
                {profile.connectionStatus === "accepted" ? (
                  confirmRemove ? (
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleRemove()}
                        className="min-h-11"
                      >
                        Remove contact
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={() => setConfirmRemove(false)}
                        className="min-h-11"
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => setConfirmRemove(true)}
                      className="-ml-2 min-h-11 gap-1.5 text-xs text-muted-foreground hover:text-destructive"
                    >
                      <UserMinus className="size-4" aria-hidden="true" />
                      <span>Remove contact</span>
                    </Button>
                  )
                ) : (
                  <span />
                )}

                <ReportDialog
                  targetType="user"
                  targetId={profile.id}
                  targetLabel="user"
                />
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
