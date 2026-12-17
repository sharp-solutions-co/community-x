"use client";

import {
  Check,
  Inbox,
  MessageCircle,
  Phone,
  Trash2,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UserAvatar } from "@/components/user-avatar";
import { formatRoleLabel } from "@/lib/post-theme";
import { cn } from "@/lib/utils";
import {
  cancelTrustedContactRequestAction,
  removeTrustedContactAction,
  respondTrustedContactRequestAction,
} from "@/modules/contacts/actions";
import type {
  TrustedContactDTO,
  TrustedContactRequestDTO,
} from "@/modules/contacts/queries";
import { AddTrustedContactDialog } from "./add-contact-dialog";

export function ContactsWorkspace({
  contacts,
  requests,
  initialTab = "contacts",
  isBanned = false,
}: {
  contacts: TrustedContactDTO[];
  requests: {
    incoming: TrustedContactRequestDTO[];
    outgoing: TrustedContactRequestDTO[];
  };
  initialTab?: "contacts" | "requests";
  isBanned?: boolean;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"contacts" | "requests">(
    initialTab
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const pendingTotal = requests.incoming.length + requests.outgoing.length;

  async function handleRespond(
    requestId: string,
    decision: "accepted" | "declined"
  ) {
    setBusyId(requestId);
    try {
      const result = await respondTrustedContactRequestAction({
        requestId,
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
      setBusyId(null);
    }
  }

  async function handleCancel(requestId: string) {
    setBusyId(requestId);
    try {
      const result = await cancelTrustedContactRequestAction(requestId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Request cancelled.");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemove(contactId: string) {
    setBusyId(contactId);
    try {
      const result = await removeTrustedContactAction(contactId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setConfirmRemoveId(null);
      toast.success("Removed from trusted contacts.");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <CardContent className="px-0">
        <Tabs
          value={activeTab}
          onValueChange={(value) => {
            if (value === "contacts" || value === "requests") {
              setActiveTab(value);
            }
          }}
          className="gap-0"
        >
          <div className="divide-y divide-border/60">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
              <div className="min-w-0">
                <h2
                  id="trusted-contacts-heading"
                  className="font-heading text-base font-semibold text-foreground sm:text-lg"
                >
                  Trusted contacts
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
                  Share your private phone and skip DM requests.
                </p>
              </div>

              {!isBanned && (
                <AddTrustedContactDialog
                  triggerVariant="outline"
                  triggerSize="sm"
                  onSuccess={() => router.refresh()}
                />
              )}
            </div>

            <div className="px-4 py-2.5 sm:px-5">
              <TabsList className="grid w-full grid-cols-2 rounded-lg bg-muted p-1">
                <TabsTrigger
                  value="contacts"
                  className="min-h-10 gap-1.5 rounded-md px-3 text-xs font-medium tabular-nums sm:text-sm pointer-coarse:min-h-11 data-active:bg-card data-active:text-foreground data-active:shadow-xs dark:data-active:bg-secondary dark:data-active:text-secondary-foreground"
                >
                  <Users className="size-4" aria-hidden="true" />
                  <span>Contacts ({contacts.length})</span>
                </TabsTrigger>
                <TabsTrigger
                  value="requests"
                  className="min-h-10 gap-1.5 rounded-md px-3 text-xs font-medium tabular-nums sm:text-sm pointer-coarse:min-h-11 data-active:bg-card data-active:text-foreground data-active:shadow-xs dark:data-active:bg-secondary dark:data-active:text-secondary-foreground"
                >
                  <Inbox className="size-4" aria-hidden="true" />
                  <span>Requests</span>
                  {requests.incoming.length > 0 && (
                    <Badge className="ml-0.5 px-1.5 py-0 text-[11px] tabular-nums">
                      {requests.incoming.length}
                    </Badge>
                  )}
                </TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="contacts" className="mt-0">
              {contacts.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={<Users />}
                    title="No trusted contacts yet"
                    description="Adding trusted contacts is completely optional. People you connect with can see your private phone number and message you directly."
                    action={
                      !isBanned ? (
                        <AddTrustedContactDialog
                          triggerLabel="Add your first contact"
                          onSuccess={() => router.refresh()}
                        />
                      ) : undefined
                    }
                  />
                </div>
              ) : (
                <div className="divide-y divide-border/60">
                  {contacts.map((contact) => {
                    const confirming = confirmRemoveId === contact.id;
                    const isBusy = busyId === contact.id;
                    return (
                      <div
                        key={contact.id}
                        className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <Link
                            href={`/users/${contact.userId}`}
                            aria-label={`View profile of ${contact.name}`}
                            className="shrink-0 rounded-full transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <UserAvatar
                              userId={contact.userId}
                              name={contact.name}
                              image={contact.image}
                              size="md"
                            />
                          </Link>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link
                                href={`/users/${contact.userId}`}
                                className="truncate font-heading text-sm font-semibold text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                {contact.name}
                              </Link>
                              {contact.role !== "USER" && (
                                <Badge variant="secondary" className="h-5 text-[11px]">
                                  {formatRoleLabel(contact.role)}
                                </Badge>
                              )}
                            </div>
                            {contact.phoneNumber ? (
                              <a
                                href={`tel:${contact.phoneNumber}`}
                                className="mt-0.5 inline-flex max-w-full items-center gap-1 truncate text-xs font-mono text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                <Phone className="size-3 shrink-0" aria-hidden="true" />
                                <span className="truncate">{contact.phoneNumber}</span>
                              </a>
                            ) : (
                              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                Trusted contact
                              </p>
                            )}
                          </div>
                        </div>

                        {!isBanned && (
                          <div className="flex shrink-0 items-center gap-1">
                            {confirming ? (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="destructive"
                                  disabled={isBusy}
                                  onClick={() => void handleRemove(contact.id)}
                                  className="min-h-11"
                                >
                                  Remove
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  disabled={isBusy}
                                  onClick={() => setConfirmRemoveId(null)}
                                  className="min-h-11"
                                >
                                  Cancel
                                </Button>
                              </>
                            ) : (
                              <>
                                <Link
                                  href={`/messages?to=${encodeURIComponent(contact.userId)}`}
                                  aria-label={`Message ${contact.name}`}
                                  className={cn(
                                    buttonVariants({
                                      variant: "outline",
                                      size: "sm",
                                    }),
                                    "min-h-11 gap-1.5 px-3"
                                  )}
                                >
                                  <MessageCircle
                                    className="size-4 text-primary"
                                    aria-hidden="true"
                                  />
                                  <span className="hidden min-[420px]:inline">
                                    Message
                                  </span>
                                </Link>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  disabled={isBusy}
                                  aria-label={`Remove ${contact.name}`}
                                  onClick={() => setConfirmRemoveId(contact.id)}
                                  className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
                                >
                                  <Trash2 className="size-4" aria-hidden="true" />
                                </Button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </TabsContent>

            <TabsContent value="requests" className="mt-0">
              {pendingTotal === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={<Inbox />}
                    title="No pending contact requests"
                    description="When someone asks to connect as a trusted contact, you can accept or decline here."
                  />
                </div>
              ) : (
                <div className="divide-y divide-border/60">
                  {requests.incoming.length > 0 && (
                    <div className="divide-y divide-border/60">
                      <div className="bg-muted/30 px-4 py-2 text-xs font-semibold text-muted-foreground sm:px-5">
                        Incoming ({requests.incoming.length})
                      </div>
                      {requests.incoming.map((req) => (
                        <div
                          key={req.id}
                          className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center sm:p-5"
                        >
                          <div className="flex min-w-0 items-start gap-3">
                            <Link
                              href={`/users/${req.counterpartUserId}`}
                              aria-label={`View profile of ${req.counterpartName}`}
                              className="shrink-0 rounded-full transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <UserAvatar
                                userId={req.counterpartUserId}
                                name={req.counterpartName}
                                image={req.counterpartImage}
                                size="md"
                              />
                            </Link>
                            <div className="min-w-0">
                              <Link
                                href={`/users/${req.counterpartUserId}`}
                                className="block truncate font-heading text-sm font-semibold text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                {req.counterpartName}
                              </Link>
                              <p className="text-xs text-muted-foreground">
                                Wants to connect as a trusted contact
                              </p>
                              {req.message && (
                                <p className="mt-1 rounded-lg bg-muted/50 px-2.5 py-1.5 text-xs text-foreground">
                                  &ldquo;{req.message}&rdquo;
                                </p>
                              )}
                            </div>
                          </div>

                          {!isBanned && (
                            <div className="flex shrink-0 items-center gap-2">
                              <Button
                                type="button"
                                size="sm"
                                disabled={busyId === req.id}
                                onClick={() =>
                                  void handleRespond(req.id, "accepted")
                                }
                                className="min-h-11 flex-1 gap-1.5 sm:flex-initial"
                              >
                                <Check className="size-4" aria-hidden="true" />
                                <span>Accept</span>
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={busyId === req.id}
                                onClick={() =>
                                  void handleRespond(req.id, "declined")
                                }
                                className="min-h-11 flex-1 gap-1.5 sm:flex-initial"
                              >
                                <X className="size-4" aria-hidden="true" />
                                <span>Decline</span>
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {requests.outgoing.length > 0 && (
                    <div className="divide-y divide-border/60">
                      <div className="bg-muted/30 px-4 py-2 text-xs font-semibold text-muted-foreground sm:px-5">
                        Sent ({requests.outgoing.length})
                      </div>
                      {requests.outgoing.map((req) => (
                        <div
                          key={req.id}
                          className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center sm:p-5"
                        >
                          <Link
                            href={`/users/${req.counterpartUserId}`}
                            className="group flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <UserAvatar
                              userId={req.counterpartUserId}
                              name={req.counterpartName}
                              image={req.counterpartImage}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-heading text-sm font-semibold text-foreground group-hover:underline">
                                {req.counterpartName}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Waiting for response
                              </p>
                            </div>
                          </Link>

                          {!isBanned && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={busyId === req.id}
                              onClick={() => void handleCancel(req.id)}
                              className="min-h-11 self-start sm:self-auto"
                            >
                              Cancel request
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </TabsContent>
          </div>
        </Tabs>
      </CardContent>
    </Card>
  );
}
