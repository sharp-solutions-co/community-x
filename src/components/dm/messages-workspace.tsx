"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Ban,
  Check,
  MessageSquarePlus,
  Search,
  Send,
  ShieldOff,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ReportDialog } from "@/components/moderation/report-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  blockUserAction,
  markConversationReadAction,
  respondDmRequestAction,
  sendMessageAction,
  unblockUserAction,
} from "@/modules/dm/actions";
import type {
  DmConversationItem,
  DmMemberSearchItem,
  DmThreadResult,
} from "@/modules/dm/queries";

function formatShortTime(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(iso));
}

export function MessagesWorkspace({
  currentUserId,
  initialConversations,
  initialUnreadCount,
  initialThread,
  activeConversationId,
  activeRecipientId,
}: {
  currentUserId: string;
  initialConversations: DmConversationItem[];
  initialUnreadCount: number;
  initialThread: DmThreadResult | null;
  activeConversationId: string | null;
  activeRecipientId: string | null;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [sseConnected, setSseConnected] = useState(false);
  const [listTab, setListTab] = useState<"inbox" | "requests">("inbox");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [olderMessagesByKey, setOlderMessagesByKey] = useState<
    Record<string, DmThreadResult["messages"]>
  >({});
  const [olderCursorByKey, setOlderCursorByKey] = useState<
    Record<string, string | null | undefined>
  >({});
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [newDmOpen, setNewDmOpen] = useState(false);
  const [memberQuery, setMemberQuery] = useState("");
  const [memberResults, setMemberResults] = useState<DmMemberSearchItem[]>([]);
  const [searchingMembers, setSearchingMembers] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const draftRevisionRef = useRef(0);
  const skipNextScrollRef = useRef(false);

  const hasThreadTarget = Boolean(activeConversationId || activeRecipientId);
  const draftKey = activeConversationId
    ? `c:${activeConversationId}`
    : activeRecipientId
      ? `to:${activeRecipientId}`
      : "";
  const draftBody = draftKey ? (drafts[draftKey] ?? "") : "";

  const listQuery = useQuery<{
    conversations: DmConversationItem[];
    unreadCount: number;
  }>({
    queryKey: ["dm", "conversations", currentUserId],
    initialData: {
      conversations: initialConversations,
      unreadCount: initialUnreadCount,
    },
    queryFn: async () => {
      const res = await fetch("/api/messages");
      if (!res.ok) throw new Error("Failed to load conversations.");
      return (await res.json()) as {
        conversations: DmConversationItem[];
        unreadCount: number;
      };
    },
    refetchInterval: sseConnected ? 30_000 : 15_000,
    refetchOnWindowFocus: true,
  });

  const threadQuery = useQuery<DmThreadResult | null>({
    queryKey: [
      "dm",
      "thread",
      activeConversationId,
      activeRecipientId,
      currentUserId,
    ],
    enabled: hasThreadTarget,
    initialData: hasThreadTarget ? initialThread : null,
    queryFn: async () => {
      const params = new URLSearchParams();
      if (activeConversationId) params.set("c", activeConversationId);
      else if (activeRecipientId) params.set("to", activeRecipientId);
      const res = await fetch(`/api/messages?${params.toString()}`);
      if (!res.ok) return null;
      return (await res.json()) as DmThreadResult;
    },
    refetchInterval: sseConnected ? 30_000 : 15_000,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    const source = new EventSource("/api/messages/stream");

    const onOpen = () => setSseConnected(true);
    const onError = () => setSseConnected(false);
    const onDm = () => {
      void queryClient.invalidateQueries({ queryKey: ["dm"] });
    };

    source.addEventListener("open", onOpen);
    source.addEventListener("error", onError);
    source.addEventListener("dm", onDm);

    return () => {
      source.removeEventListener("open", onOpen);
      source.removeEventListener("error", onError);
      source.removeEventListener("dm", onDm);
      source.close();
    };
  }, [queryClient]);

  const thread = threadQuery.data;
  const activeConv = thread?.conversation ?? null;
  const olderMessages = draftKey ? (olderMessagesByKey[draftKey] ?? []) : [];
  const mergedMessages = (() => {
    const base = thread?.messages ?? [];
    if (olderMessages.length === 0) return base;
    const seen = new Set(olderMessages.map((m) => m.id));
    return [...olderMessages, ...base.filter((m) => !seen.has(m.id))];
  })();
  const effectiveCursor =
    draftKey && draftKey in olderCursorByKey
      ? olderCursorByKey[draftKey]
      : (thread?.nextCursor ?? null);

  useEffect(() => {
    const lastMsg = thread?.messages.at(-1);
    if (!activeConv || activeConv.unreadCount === 0 || !lastMsg) return;
    if (
      activeConv.status === "accepted" ||
      activeConv.requestedById !== currentUserId
    ) {
      void markConversationReadAction({
        conversationId: activeConv.id,
        lastReadMessageId: lastMsg.id,
      }).then((res) => {
        if (res.ok) {
          void queryClient.invalidateQueries({ queryKey: ["dm"] });
        }
      });
    }
  }, [activeConv, thread?.messages, currentUserId, queryClient]);

  useEffect(() => {
    if (skipNextScrollRef.current) {
      skipNextScrollRef.current = false;
      return;
    }
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mergedMessages.length]);

  const conversations = listQuery.data?.conversations ?? [];
  const inboxConversations = conversations.filter(
    (c) =>
      c.status === "accepted" ||
      (c.status === "pending" && c.requestedById === currentUserId)
  );
  const requestConversations = conversations.filter(
    (c) => c.status === "pending" && c.requestedById !== currentUserId
  );

  const counterpart =
    activeConv?.counterpart ?? thread?.draftCounterpart ?? null;
  const hasActiveThread = Boolean(hasThreadTarget && counterpart);
  const isIncomingPendingRequest = Boolean(
    activeConv &&
      activeConv.status === "pending" &&
      activeConv.requestedById !== currentUserId
  );
  const isBlocked = Boolean(
    thread?.isBlockedByViewer || thread?.isBlockingViewer
  );
  const isDeclinedForSender = Boolean(
    activeConv &&
      activeConv.status === "declined" &&
      activeConv.requestedById === currentUserId
  );

  async function handleMemberSearch() {
    const q = memberQuery.trim();
    if (q.length < 2) {
      setMemberResults([]);
      return;
    }
    setSearchingMembers(true);
    try {
      const res = await fetch(
        `/api/messages/members?q=${encodeURIComponent(q)}`
      );
      if (!res.ok) throw new Error("Search failed.");
      const data = (await res.json()) as { members: DmMemberSearchItem[] };
      setMemberResults(data.members);
    } catch {
      toast.error("Could not search community members.");
    } finally {
      setSearchingMembers(false);
    }
  }

  async function handleLoadOlder() {
    if (!activeConv || !effectiveCursor || loadingOlder || !draftKey) return;
    setLoadingOlder(true);
    try {
      const params = new URLSearchParams({
        c: activeConv.id,
        cursor: effectiveCursor,
      });
      const res = await fetch(`/api/messages?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load older messages.");
      const data = (await res.json()) as DmThreadResult;
      skipNextScrollRef.current = true;
      setOlderMessagesByKey((prev) => ({
        ...prev,
        [draftKey]: [...data.messages, ...(prev[draftKey] ?? [])],
      }));
      setOlderCursorByKey((prev) => ({
        ...prev,
        [draftKey]: data.hasMore ? data.nextCursor : null,
      }));
    } catch {
      toast.error("Could not load older messages.");
    } finally {
      setLoadingOlder(false);
    }
  }

  async function handleSend(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!counterpart) return;
    const trimmed = draftBody.trim();
    if (!trimmed || sending) return;

    const sentRevision = draftRevisionRef.current;
    const targetDraftKey = draftKey;
    setSending(true);
    try {
      const result = await sendMessageAction({
        recipientId: counterpart.id,
        body: trimmed,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (draftRevisionRef.current === sentRevision && targetDraftKey) {
        setDrafts((prev) => ({ ...prev, [targetDraftKey]: "" }));
      }
      await queryClient.invalidateQueries({ queryKey: ["dm"] });
      if (result.conversationId && result.conversationId !== activeConversationId) {
        router.push(`/messages?c=${result.conversationId}`);
      } else {
        router.refresh();
      }
    } catch {
      toast.error("Could not send message.");
    } finally {
      setSending(false);
    }
  }

  async function handleRespond(decision: "accepted" | "declined") {
    if (!activeConv) return;
    setBusyAction(true);
    try {
      const result = await respondDmRequestAction({
        conversationId: activeConv.id,
        decision,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        decision === "accepted"
          ? "Message request accepted."
          : "Message request declined."
      );
      await queryClient.invalidateQueries({ queryKey: ["dm"] });
      router.refresh();
    } catch {
      toast.error("Could not update request.");
    } finally {
      setBusyAction(false);
    }
  }

  async function handleToggleBlock() {
    if (!counterpart) return;
    setBusyAction(true);
    try {
      const result = thread?.isBlockedByViewer
        ? await unblockUserAction({ targetUserId: counterpart.id })
        : await blockUserAction({ targetUserId: counterpart.id });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        thread?.isBlockedByViewer
          ? `${counterpart.name} unblocked.`
          : `${counterpart.name} blocked.`
      );
      await queryClient.invalidateQueries({ queryKey: ["dm"] });
      router.refresh();
    } catch {
      toast.error("Could not update block status.");
    } finally {
      setBusyAction(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-[320px_1fr]">
      <Card
        className={cn(
          "flex flex-col",
          hasActiveThread ? "hidden md:flex" : "flex"
        )}
      >
        <CardHeader className="gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg">
                <h1>Messages</h1>
              </CardTitle>
              <CardDescription>
                {sseConnected ? "Live connected" : "Syncing automatically"}
              </CardDescription>
            </div>

            <Dialog open={newDmOpen} onOpenChange={setNewDmOpen}>
              <DialogTrigger
                render={
                  <Button
                    type="button"
                    size="sm"
                    className="min-h-11 gap-1.5"
                  >
                    <MessageSquarePlus className="size-4" />
                    <span>New</span>
                  </Button>
                }
              />
              <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>New Message</DialogTitle>
                  <DialogDescription>
                    Search for a community member to start a direct
                    conversation.
                  </DialogDescription>
                </DialogHeader>

                <div className="flex gap-2">
                  <Input
                    aria-label="Search members by name"
                    value={memberQuery}
                    onChange={(e) => setMemberQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleMemberSearch();
                      }
                    }}
                    placeholder="Type at least 2 characters..."
                    className="min-h-11 text-base sm:text-sm"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Search members"
                    disabled={searchingMembers}
                    onClick={() => void handleMemberSearch()}
                    className="min-h-11 min-w-11 shrink-0"
                  >
                    <Search className="size-4" />
                  </Button>
                </div>

                <div className="flex flex-col gap-2">
                  {memberResults.map((m) => (
                    <Button
                      key={m.id}
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setNewDmOpen(false);
                        router.push(`/messages?to=${m.id}`);
                      }}
                      className="min-h-11 justify-between"
                    >
                      <span>{m.name}</span>
                      <Badge variant="secondary">{m.role}</Badge>
                    </Button>
                  ))}
                  {memberQuery.trim().length >= 2 &&
                    !searchingMembers &&
                    memberResults.length === 0 && (
                      <p className="py-3 text-center text-sm text-muted-foreground">
                        No matching members found.
                      </p>
                    )}
                </div>
              </DialogContent>
            </Dialog>
          </div>

          <Tabs
            value={listTab}
            onValueChange={(v) => {
              if (v === "inbox" || v === "requests") setListTab(v);
            }}
          >
            <TabsList className="group-data-horizontal/tabs:h-auto w-full p-1">
              <TabsTrigger value="inbox" className="min-h-11 flex-1">
                Inbox
              </TabsTrigger>
              <TabsTrigger
                value="requests"
                className="min-h-11 flex-1 gap-1.5"
              >
                <span>Requests</span>
                {requestConversations.length > 0 && (
                  <Badge>{requestConversations.length}</Badge>
                )}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="inbox" className="mt-3 flex flex-col gap-2">
              {inboxConversations.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No conversations yet. Start a new message!
                </p>
              ) : (
                inboxConversations.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => router.push(`/messages?c=${c.id}`)}
                    className={cn(
                      "flex min-h-11 w-full flex-col gap-1 rounded-lg border p-3 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      activeConv?.id === c.id && "border-primary bg-accent/50"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">
                        {c.counterpart.name}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {c.status === "pending" && (
                          <Badge variant="outline">Pending</Badge>
                        )}
                        {c.unreadCount > 0 && (
                          <Badge variant="default">{c.unreadCount}</Badge>
                        )}
                      </div>
                    </div>
                    {c.lastMessagePreview && (
                      <p className="truncate text-xs text-muted-foreground">
                        {c.lastMessagePreview}
                      </p>
                    )}
                  </button>
                ))
              )}
            </TabsContent>

            <TabsContent value="requests" className="mt-3 flex flex-col gap-2">
              {requestConversations.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No pending message requests.
                </p>
              ) : (
                requestConversations.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => router.push(`/messages?c=${c.id}`)}
                    className={cn(
                      "flex min-h-11 w-full flex-col gap-1 rounded-lg border p-3 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      activeConv?.id === c.id && "border-primary bg-accent/50"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium">
                        {c.counterpart.name}
                      </span>
                      <Badge variant="outline">Request</Badge>
                    </div>
                    {c.lastMessagePreview && (
                      <p className="truncate text-xs text-muted-foreground">
                        {c.lastMessagePreview}
                      </p>
                    )}
                  </button>
                ))
              )}
            </TabsContent>
          </Tabs>
        </CardHeader>
      </Card>

      <Card
        className={cn(
          "flex min-h-[65dvh] flex-col",
          hasActiveThread ? "flex" : "hidden md:flex"
        )}
      >
        {!hasActiveThread || !counterpart ? (
          <CardContent className="flex flex-1 items-center justify-center py-12 text-center text-sm text-muted-foreground">
            Select a conversation or start a new message to begin chatting.
          </CardContent>
        ) : (
          <>
            <CardHeader className="border-b pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Back to conversations"
                    onClick={() => router.push("/messages")}
                    className="min-h-11 min-w-11 md:hidden"
                  >
                    <ArrowLeft className="size-4" />
                  </Button>
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <span>{counterpart.name}</span>
                      {counterpart.role !== "USER" && (
                        <Badge variant="outline">{counterpart.role}</Badge>
                      )}
                      {counterpart.activelyBanned && (
                        <Badge variant="destructive">Suspended</Badge>
                      )}
                    </CardTitle>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busyAction}
                    onClick={() => void handleToggleBlock()}
                    className="min-h-11 gap-1.5"
                  >
                    {thread?.isBlockedByViewer ? (
                      <>
                        <ShieldOff className="size-4" />
                        <span>Unblock</span>
                      </>
                    ) : (
                      <>
                        <Ban className="size-4" />
                        <span>Block</span>
                      </>
                    )}
                  </Button>
                  <ReportDialog
                    targetType="user"
                    targetId={counterpart.id}
                    targetLabel="user"
                  />
                </div>
              </div>
            </CardHeader>

            {isIncomingPendingRequest && (
              <div className="flex flex-col gap-3 border-b bg-muted/40 p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-foreground">
                  {counterpart.name} wants to send you a message.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleRespond("accepted")}
                    className="min-h-11 gap-1.5"
                  >
                    <Check className="size-4" />
                    Accept
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busyAction}
                    onClick={() => void handleRespond("declined")}
                    className="min-h-11 gap-1.5"
                  >
                    <X className="size-4" />
                    Decline
                  </Button>
                </div>
              </div>
            )}

            <CardContent className="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
              <div
                className="flex flex-1 flex-col gap-3"
                aria-live="polite"
              >
                {effectiveCursor && (
                  <div className="flex justify-center">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={loadingOlder}
                      onClick={() => void handleLoadOlder()}
                      className="min-h-11"
                    >
                      {loadingOlder ? "Loading..." : "Load older messages"}
                    </Button>
                  </div>
                )}
                {mergedMessages.length === 0 ? (
                  <p className="my-auto text-center text-sm text-muted-foreground">
                    No messages yet. Say hello to {counterpart.name}.
                  </p>
                ) : (
                  mergedMessages.map((msg) => {
                    const isMine = msg.senderId === currentUserId;
                    return (
                      <div
                        key={msg.id}
                        className={cn(
                          "flex flex-col gap-1",
                          isMine ? "items-end" : "items-start"
                        )}
                      >
                        <div className="flex max-w-[85%] items-end gap-1">
                          <div
                            className={cn(
                              "rounded-2xl px-4 py-2.5 text-sm whitespace-pre-line",
                              isMine
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted text-foreground"
                            )}
                          >
                            {msg.body}
                          </div>
                          {!isMine && (
                            <ReportDialog
                              targetType="message"
                              targetId={msg.id}
                              iconOnly
                            />
                          )}
                        </div>
                        <span className="px-1 text-[11px] text-muted-foreground">
                          {formatShortTime(msg.createdAt)}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {isBlocked ? (
                <div className="rounded-lg border bg-muted p-3 text-center text-sm text-muted-foreground">
                  {thread?.isBlockedByViewer
                    ? "You blocked this user. Unblock them to resume messaging."
                    : "You cannot message this user right now."}
                </div>
              ) : isDeclinedForSender ? (
                <div className="rounded-lg border bg-muted p-3 text-center text-sm text-muted-foreground">
                  This message request was declined.
                </div>
              ) : (
                <form
                  onSubmit={handleSend}
                  className="flex items-end gap-2 border-t pt-3"
                >
                  <Textarea
                    aria-label="Message input"
                    value={draftBody}
                    onChange={(e) => {
                      const val = e.target.value;
                      draftRevisionRef.current += 1;
                      if (draftKey) {
                        setDrafts((prev) => ({ ...prev, [draftKey]: val }));
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                    rows={2}
                    maxLength={4000}
                    placeholder={`Message ${counterpart.name}...`}
                    className="min-h-11 resize-none text-base sm:text-sm"
                  />
                  <Button
                    type="submit"
                    disabled={sending || draftBody.trim().length === 0}
                    aria-label="Send message"
                    className="min-h-11 min-w-11 shrink-0"
                  >
                    <Send className="size-4" />
                  </Button>
                </form>
              )}
            </CardContent>
          </>
        )}
      </Card>
    </div>
  );
}
