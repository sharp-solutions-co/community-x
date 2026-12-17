"use client";

import { AlertCircle, Check, Loader2, Search, UserPlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/user-avatar";
import { formatRoleLabel } from "@/lib/post-theme";
import { cn } from "@/lib/utils";
import { sendTrustedContactRequestAction } from "@/modules/contacts/actions";
import type { ContactMemberSearchResultDTO } from "@/modules/contacts/queries";

export function AddTrustedContactDialog({
  onSuccess,
  triggerLabel = "Add contact",
  triggerVariant = "default",
  triggerSize = "default",
  iconOnly = false,
}: {
  onSuccess?: () => void;
  triggerLabel?: string;
  triggerVariant?: "default" | "outline";
  triggerSize?: "default" | "sm";
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [memberQuery, setMemberQuery] = useState("");
  const [memberResults, setMemberResults] = useState<
    ContactMemberSearchResultDTO[]
  >([]);
  const [searchingMembers, setSearchingMembers] = useState(false);
  const [selectedMember, setSelectedMember] =
    useState<ContactMemberSearchResultDTO | null>(null);
  const [message, setMessage] = useState("");

  function resetForm() {
    setError(null);
    setMemberQuery("");
    setMemberResults([]);
    setSelectedMember(null);
    setMessage("");
  }

  useEffect(() => {
    if (!open) return;
    const trimmed = memberQuery.trim();
    if (trimmed.length < 2) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchingMembers(true);
      try {
        const res = await fetch(
          `/api/contacts/members?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error("Search failed");
        const json = (await res.json()) as {
          items?: ContactMemberSearchResultDTO[];
        };
        setMemberResults(json.items ?? []);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setMemberResults([]);
        }
      } finally {
        setSearchingMembers(false);
      }
    }, 250);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [memberQuery, open]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMember) {
      setError("Select a community member first.");
      return;
    }

    setPending(true);
    setError(null);

    try {
      const result = await sendTrustedContactRequestAction({
        targetUserId: selectedMember.id,
        message: message.trim() || null,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(`Request sent to ${selectedMember.name}.`);
      setOpen(false);
      resetForm();
      onSuccess?.();
    } catch {
      setError("Unable to send request right now. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) resetForm();
      }}
    >
      <DialogTrigger
        render={
          <Button
            type="button"
            variant={triggerVariant}
            size={iconOnly ? "icon" : triggerSize}
            aria-label={iconOnly ? triggerLabel : undefined}
            title={iconOnly ? triggerLabel : undefined}
            className={
              iconOnly
                ? "min-h-11 min-w-11 shrink-0"
                : "min-h-11 shrink-0 gap-1.5"
            }
          >
            <UserPlus className="size-4" aria-hidden="true" />
            {!iconOnly && <span>{triggerLabel}</span>}
          </Button>
        }
      />

      <DialogContent className="flex max-h-[88dvh] flex-col gap-4 overflow-y-auto p-5 sm:max-w-md">
        <DialogHeader className="pr-10">
          <DialogTitle>Add trusted contact</DialogTitle>
          <DialogDescription>
            Trusted contacts can see your private phone number and message you
            directly without going through Requests.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="size-4" />
              <AlertTitle>Cannot send request</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {selectedMember ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border bg-muted/40 p-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <UserAvatar
                  userId={selectedMember.id}
                  name={selectedMember.name}
                  image={selectedMember.image}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {selectedMember.name}
                  </p>
                  {selectedMember.role !== "USER" && (
                    <p className="text-xs text-muted-foreground">
                      {formatRoleLabel(selectedMember.role)}
                    </p>
                  )}
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSelectedMember(null)}
                className="min-h-11 shrink-0"
              >
                Change
              </Button>
            </div>
          ) : (
            <Field>
              <FieldLabel htmlFor="contact-member-search">
                Find a member
              </FieldLabel>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="contact-member-search"
                  autoFocus
                  value={memberQuery}
                  onChange={(e) => {
                    const next = e.target.value;
                    setMemberQuery(next);
                    if (next.trim().length < 2) {
                      setMemberResults([]);
                      setSearchingMembers(false);
                    }
                  }}
                  placeholder="Search by name..."
                  className="min-h-11 pl-9 pr-11 text-base sm:text-sm"
                />
                {memberQuery.length > 0 && (
                  <button
                    type="button"
                    aria-label="Clear member search"
                    onClick={() => {
                      setMemberQuery("");
                      setMemberResults([]);
                      setSearchingMembers(false);
                    }}
                    className="absolute right-0 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="mt-2 flex max-h-60 min-h-28 flex-col gap-1 overflow-y-auto rounded-xl border border-border/75 bg-muted/20 p-1.5">
                {memberQuery.trim().length < 2 ? (
                  <div className="flex flex-1 items-center justify-center px-4 py-6 text-center text-sm text-muted-foreground">
                    Type at least 2 letters to search community members.
                  </div>
                ) : searchingMembers ? (
                  <div className="flex flex-1 items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
                    <Loader2
                      className="size-4 animate-spin motion-reduce:animate-none"
                      aria-hidden="true"
                    />
                    <span>Searching members...</span>
                  </div>
                ) : memberResults.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center px-4 py-6 text-center text-sm text-muted-foreground">
                    No matching members found.
                  </div>
                ) : (
                  memberResults.map((member) => {
                    const unavailable = member.connectionStatus !== "none";
                    return (
                      <button
                        key={member.id}
                        type="button"
                        disabled={unavailable}
                        onClick={() => {
                          setSelectedMember(member);
                          setError(null);
                        }}
                        className={cn(
                          "flex min-h-12 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          unavailable
                            ? "cursor-not-allowed opacity-65"
                            : "hover:bg-muted"
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <UserAvatar
                            userId={member.id}
                            name={member.name}
                            image={member.image}
                            size="sm"
                          />
                          <span className="truncate text-sm font-medium">
                            {member.name}
                          </span>
                        </span>
                        {member.connectionStatus === "accepted" ? (
                          <Badge variant="secondary" className="shrink-0 gap-1">
                            <Check className="size-3" aria-hidden="true" />
                            Connected
                          </Badge>
                        ) : member.connectionStatus === "pending_outgoing" ? (
                          <Badge variant="outline" className="shrink-0">
                            Sent
                          </Badge>
                        ) : member.connectionStatus === "pending_incoming" ? (
                          <Badge variant="outline" className="shrink-0">
                            Pending
                          </Badge>
                        ) : member.role !== "USER" ? (
                          <Badge variant="secondary" className="shrink-0">
                            {formatRoleLabel(member.role)}
                          </Badge>
                        ) : null}
                      </button>
                    );
                  })
                )}
              </div>
            </Field>
          )}

          {selectedMember && (
            <Field>
              <FieldLabel htmlFor="contact-request-note">
                Note (optional)
              </FieldLabel>
              <Textarea
                id="contact-request-note"
                rows={2}
                maxLength={240}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Hi! Adding you as a trusted contact."
                className="text-base sm:text-sm"
              />
            </Field>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => setOpen(false)}
              className="min-h-11"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={pending || !selectedMember}
              className="min-h-11 gap-1.5"
            >
              {pending && (
                <Loader2
                  className="size-4 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              )}
              <span>{pending ? "Sending..." : "Send request"}</span>
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
