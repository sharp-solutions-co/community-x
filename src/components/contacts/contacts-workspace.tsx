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
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { UserAvatar } from "@/components/user-avatar";
import { formatRoleLabel } from "@/lib/post-theme";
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
    <div className="flex flex-col gap-5">
      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          if (value === "contacts" || value === "requests") {
            setActiveTab(value);
          }
        }}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList className="w-full justify-start rounded-xl bg-muted p-1 sm:w-fit">
            <TabsTrigger
              value="contacts"
              className="min-h-11 flex-1 gap-1.5 rounded-lg px-3 text-xs font-medium tabular-nums sm:flex-initial sm:px-4 sm:text-sm data-active:bg-card data-active:text-foreground data-active:shadow-xs dark:data-active:bg-secondary dark:data-active:text-secondary-foreground"
            >
              <Users className="size-4" aria-hidden="true" />
              <span>Contacts ({contacts.length})</span>
            </TabsTrigger>
            <TabsTrigger
              value="requests"
              className="min-h-11 flex-1 gap-1.5 rounded-lg px-3 text-xs font-medium tabular-nums sm:flex-initial sm:px-4 sm:text-sm data-active:bg-card data-active:text-foreground data-active:shadow-xs dark:data-active:bg-secondary dark:data-active:text-secondary-foreground"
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

          {!isBanned && (
            <AddTrustedContactDialog onSuccess={() => router.refresh()} />
          )}
        </div>

        <TabsContent value="contacts" className="pt-4">
          {contacts.length === 0 ? (
            <Card>
              <CardContent className="p-6">
                <EmptyState
                  icon={<Users />}
                  title="No trusted contacts yet"
                  description="Adding trusted contacts is completely optional. People you mutually connect with can see your private phone number and message you directly."
                  action={
                    !isBanned ? (
                      <AddTrustedContactDialog
                        triggerLabel="Add your first contact"
                        onSuccess={() => router.refresh()}
                      />
                    ) : undefined
                  }
                />
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {contacts.map((contact) => {
                const confirming = confirmRemoveId === contact.id;
                const isBusy = busyId === contact.id;
                return (
                  <Card key={contact.id} className="py-0">
                    <CardContent className="flex flex-col gap-3 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <Link
                          href={`/users/${contact.userId}`}
                          className="group flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <UserAvatar
                            userId={contact.userId}
                            name={contact.name}
                            image={contact.image}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate font-heading text-sm font-semibold text-foreground group-hover:underline">
                                {contact.name}
                              </p>
                              {contact.role !== "USER" && (
                                <Badge variant="secondary" className="h-5 text-[11px]">
                                  {formatRoleLabel(contact.role)}
                                </Badge>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              Trusted contact
                            </p>
                          </div>
                        </Link>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 border-t border-border/50 pt-3">
                        {contact.phoneNumber && (
                          <a
                            href={`tel:${contact.phoneNumber}`}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-muted/60 px-3 text-xs font-mono text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Phone
                              className="size-3.5 text-primary"
                              aria-hidden="true"
                            />
                            <span>{contact.phoneNumber}</span>
                          </a>
                        )}

                        {!isBanned && (
                          <Link
                            href={`/messages?to=${encodeURIComponent(contact.userId)}`}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <MessageCircle
                              className="size-3.5 text-primary"
                              aria-hidden="true"
                            />
                            <span>Message</span>
                          </Link>
                        )}

                        {!isBanned && (
                          <div className="ml-auto flex items-center gap-1.5">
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
                            )}
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="requests" className="pt-4">
          {pendingTotal === 0 ? (
            <Card>
              <CardContent className="p-6">
                <EmptyState
                  icon={<Inbox />}
                  title="No pending contact requests"
                  description="When someone asks to connect as a trusted contact, you can accept or decline here."
                />
              </CardContent>
            </Card>
          ) : (
            <div className="flex flex-col gap-6">
              {requests.incoming.length > 0 && (
                <section className="flex flex-col gap-3">
                  <h2 className="text-sm font-semibold text-foreground">
                    Incoming ({requests.incoming.length})
                  </h2>
                  <div className="flex flex-col gap-2.5">
                    {requests.incoming.map((req) => (
                      <Card key={req.id} className="py-0">
                        <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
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
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </section>
              )}

              {requests.outgoing.length > 0 && (
                <section className="flex flex-col gap-3">
                  <h2 className="text-sm font-semibold text-foreground">
                    Sent ({requests.outgoing.length})
                  </h2>
                  <div className="flex flex-col gap-2.5">
                    {requests.outgoing.map((req) => (
                      <Card key={req.id} className="py-0">
                        <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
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
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
