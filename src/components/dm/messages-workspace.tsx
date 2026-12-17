"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Ban,
  Check,
  Loader2,
  MessageCircle,
  MessageSquarePlus,
  Search,
  Send,
  ShieldOff,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/empty-state";
import { LinkifiedText } from "@/components/feed/linkified-text";
import { ReportDialog } from "@/components/moderation/report-dialog";
import { UserAvatar } from "@/components/user-avatar";
import { formatRelativeTime, formatRoleLabel } from "@/lib/post-theme";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  DmBlockedUserItem,
  DmConversationItem,
  DmMemberSearchItem,
  DmThreadResult,
} from "@/modules/dm/queries";

const emptySubscribe = () => () => {};

function formatTimeOnly(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeStyle: "short",
    timeZone,
  }).format(new Date(iso));
}

function getDayKey(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).format(new Date(iso));
}

function formatDayLabel(iso: string, mounted: boolean): string {
  const date = new Date(iso);
  if (!mounted) {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).format(date);
  }
  const todayKey = getDayKey(new Date().toISOString());
  const yesterdayKey = getDayKey(new Date(Date.now() - 86_400_000).toISOString());
  const key = getDayKey(iso);
  if (key === todayKey) return "Today";
  if (key === yesterdayKey) return "Yesterday";
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function MessagesWorkspace({
  currentUserId,
  initialConversations,
  initialBlockedUsers,
  initialUnreadCount,
  initialThread,
  activeConversationId,
  activeRecipientId,
}: {
  currentUserId: string;
  initialConversations: DmConversationItem[];
  initialBlockedUsers: DmBlockedUserItem[];
  initialUnreadCount: number;
  initialThread: DmThreadResult | null;
  activeConversationId: string | null;
  activeRecipientId: string | null;
}) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const timeZone = mounted ? undefined : "UTC";
  const router = useRouter();
  const queryClient = useQueryClient();
  const [sseConnected, setSseConnected] = useState(false);
  const [listTab, setListTab] = useState<"inbox" | "requests" | "blocked">(
    "inbox"
  );
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [olderMessagesByKey, setOlderMessagesByKey] = useState<
    Record<string, DmThreadResult["messages"]>
  >({});
  const [olderCursorByKey, setOlderCursorByKey] = useState<
    Record<string, string | null | undefined>
  >({});
  const [gapStateByKey, setGapStateByKey] = useState<
    Record<string, { cursor: string; stopAtSeq: number } | null | undefined>
  >({});
  const [prevBaseByKey, setPrevBaseByKey] = useState<
    Record<string, DmThreadResult["messages"]>
  >({});
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [inboxSearch, setInboxSearch] = useState("");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [newDmOpen, setNewDmOpen] = useState(false);
  const [memberQuery, setMemberQuery] = useState("");
  const [memberResults, setMemberResults] = useState<DmMemberSearchItem[]>([]);
  const [searchingMembers, setSearchingMembers] = useState(false);
  const [isPageVisible, setIsPageVisible] = useState(true);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const draftRevisionsRef = useRef<Record<string, number>>({});
  const skipNextScrollRef = useRef(false);
  const markingReadRef = useRef<string | null>(null);
  const olderLoadGenRef = useRef(0);

  const hasThreadTarget = Boolean(activeConversationId || activeRecipientId);
  const urlDraftKey = activeConversationId
    ? `c:${activeConversationId}`
    : activeRecipientId
      ? `to:${activeRecipientId}`
      : "";
  const [prevUrlDraftKey, setPrevUrlDraftKey] = useState(urlDraftKey);
  if (prevUrlDraftKey !== urlDraftKey) {
    setPrevUrlDraftKey(urlDraftKey);
    setLoadingOlder(false);
    setConfirmBlock(false);
  }
  const currentUrlDraftKeyRef = useRef(urlDraftKey);

  useEffect(() => {
    currentUrlDraftKeyRef.current = urlDraftKey;
    olderLoadGenRef.current += 1;
  }, [urlDraftKey]);

  const listQuery = useQuery<{
    conversations: DmConversationItem[];
    blockedUsers: DmBlockedUserItem[];
    unreadCount: number;
  }>({
    queryKey: ["dm", "conversations", currentUserId],
    initialData: {
      conversations: initialConversations,
      blockedUsers: initialBlockedUsers,
      unreadCount: initialUnreadCount,
    },
    queryFn: async () => {
      const res = await fetch("/api/messages", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load conversations.");
      return (await res.json()) as {
        conversations: DmConversationItem[];
        blockedUsers: DmBlockedUserItem[];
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
    initialData: hasThreadTarget ? initialThread : undefined,
    staleTime: 0,
    queryFn: async () => {
      const params = new URLSearchParams();
      if (activeConversationId) params.set("c", activeConversationId);
      if (activeRecipientId) params.set("to", activeRecipientId);
      const res = await fetch(`/api/messages?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Failed to load conversation.");
      return (await res.json()) as DmThreadResult;
    },
    refetchInterval: sseConnected ? 30_000 : 15_000,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    const syncVisibility = () => {
      setIsPageVisible(document.visibilityState === "visible");
    };
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, []);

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
  const counterpart =
    activeConv?.counterpart ?? thread?.draftCounterpart ?? null;
  const threadStateKey = activeConv?.id
    ? `${currentUserId}:c:${activeConv.id}`
    : urlDraftKey
      ? `${currentUserId}:${urlDraftKey}`
      : null;
  const draftKey = counterpart?.id
    ? `${currentUserId}:u:${counterpart.id}`
    : urlDraftKey
      ? `${currentUserId}:${urlDraftKey}`
      : null;
  const draftBody = draftKey ? (drafts[draftKey] ?? "") : "";

  const currentBase = thread?.messages;
  if (
    threadStateKey &&
    currentBase &&
    prevBaseByKey[threadStateKey] !== currentBase
  ) {
    const prevBase = prevBaseByKey[threadStateKey] ?? [];
    setPrevBaseByKey((prev) => ({ ...prev, [threadStateKey]: currentBase }));
    if (
      (threadStateKey in olderMessagesByKey ||
        threadStateKey in olderCursorByKey ||
        threadStateKey in gapStateByKey) &&
      prevBase.length > 0 &&
      currentBase.length > 0
    ) {
      const firstNewSeq = currentBase[0].seq;
      const lastPrevSeq = prevBase[prevBase.length - 1].seq;
      const displaced = prevBase.filter((m) => m.seq < firstNewSeq);
      if (displaced.length > 0) {
        setOlderMessagesByKey((prev) => {
          const existing = prev[threadStateKey] ?? [];
          const seen = new Set(existing.map((m) => m.id));
          const merged = [
            ...existing,
            ...displaced.filter((m) => !seen.has(m.id)),
          ].sort((a, b) => a.seq - b.seq);
          return { ...prev, [threadStateKey]: merged };
        });
      }
      if (firstNewSeq > lastPrevSeq + 1 && thread?.hasMore && thread.nextCursor) {
        const nextGapCursor = thread.nextCursor;
        setGapStateByKey((prev) => {
          const existingGap = prev[threadStateKey];
          return {
            ...prev,
            [threadStateKey]: {
              cursor: nextGapCursor,
              stopAtSeq: existingGap?.stopAtSeq ?? lastPrevSeq,
            },
          };
        });
      }
    }
  }

  const olderMessages = threadStateKey
    ? (olderMessagesByKey[threadStateKey] ?? [])
    : [];
  const mergedMessages = (() => {
    const base = thread?.messages ?? [];
    if (olderMessages.length === 0) return base;
    const seen = new Set(olderMessages.map((m) => m.id));
    return [...olderMessages, ...base.filter((m) => !seen.has(m.id))];
  })();
  const activeGap = threadStateKey
    ? (gapStateByKey[threadStateKey] ?? null)
    : null;
  const effectiveCursor =
    activeGap?.cursor ??
    (threadStateKey && threadStateKey in olderCursorByKey
      ? olderCursorByKey[threadStateKey]
      : (thread?.nextCursor ?? null));

  const listUnreadCount = listQuery.data?.unreadCount;
  useEffect(() => {
    if (typeof listUnreadCount === "number") {
      queryClient.setQueryData(["dm", "unread-count", currentUserId], {
        unreadCount: listUnreadCount,
      });
    }
  }, [listUnreadCount, currentUserId, queryClient]);

  const loadedIncomingCount = mergedMessages.filter(
    (m) => m.senderId !== currentUserId
  ).length;
  const canAutoMarkRead =
    !activeGap &&
    (!effectiveCursor ||
      (activeConv !== null && loadedIncomingCount >= activeConv.unreadCount));

  useEffect(() => {
    const lastMsg = thread?.messages.at(-1);
    if (
      !isPageVisible ||
      !activeConv ||
      activeConv.unreadCount === 0 ||
      !lastMsg ||
      !canAutoMarkRead
    ) {
      return;
    }
    const readKey = `${activeConv.id}:${lastMsg.id}`;
    if (markingReadRef.current === readKey) return;
    if (
      activeConv.status === "accepted" ||
      activeConv.requestedById !== currentUserId
    ) {
      markingReadRef.current = readKey;
      void markConversationReadAction({
        conversationId: activeConv.id,
        lastReadMessageId: lastMsg.id,
      })
        .then((res) => {
          if (res.ok) {
            void queryClient.invalidateQueries({ queryKey: ["dm"] });
          }
        })
        .finally(() => {
          if (markingReadRef.current === readKey) {
            markingReadRef.current = null;
          }
        });
    }
  }, [
    activeConv,
    thread?.messages,
    currentUserId,
    queryClient,
    isPageVisible,
    canAutoMarkRead,
  ]);

  const latestMessageId = mergedMessages.at(-1)?.id ?? null;
  useEffect(() => {
    if (skipNextScrollRef.current) {
      skipNextScrollRef.current = false;
      return;
    }
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [threadStateKey, latestMessageId]);

  const conversations = listQuery.data?.conversations ?? [];
  const blockedUsers = listQuery.data?.blockedUsers ?? [];
  const inboxConversations = conversations.filter(
    (c) =>
      c.status === "accepted" ||
      (c.status === "pending" && c.requestedById === currentUserId)
  );
  const requestConversations = conversations.filter(
    (c) => c.status === "pending" && c.requestedById !== currentUserId
  );

  const hasActiveThread = Boolean(
    hasThreadTarget && (counterpart || threadQuery.isError)
  );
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

  useEffect(() => {
    if (!newDmOpen) return;
    const q = memberQuery.trim();
    if (q.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchingMembers(true);
      try {
        const res = await fetch(
          `/api/messages/members?q=${encodeURIComponent(q)}`
        );
        if (!res.ok) throw new Error("Search failed.");
        const data = (await res.json()) as { members: DmMemberSearchItem[] };
        if (!cancelled) {
          setMemberResults(data.members);
        }
      } catch {
        if (!cancelled) {
          toast.error("Could not search community members.");
        }
      } finally {
        if (!cancelled) {
          setSearchingMembers(false);
        }
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [memberQuery, newDmOpen]);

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
    if (!activeConv || !effectiveCursor || loadingOlder || !threadStateKey)
      return;
    const targetKey = threadStateKey;
    const loadGen = ++olderLoadGenRef.current;
    const snapshotBase = thread?.messages ?? [];
    const usedGap = activeGap;
    const cursorToFetch = effectiveCursor;
    setLoadingOlder(true);
    try {
      const params = new URLSearchParams({
        c: activeConv.id,
        cursor: cursorToFetch,
      });
      const res = await fetch(`/api/messages?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to load older messages.");
      const data = (await res.json()) as DmThreadResult;
      if (olderLoadGenRef.current !== loadGen) return;
      skipNextScrollRef.current = true;
      setOlderMessagesByKey((prev) => {
        const existing = prev[targetKey] ?? [];
        const mergedMap = new Map<string, DmThreadResult["messages"][number]>();
        for (const msg of data.messages) mergedMap.set(msg.id, msg);
        for (const msg of snapshotBase) mergedMap.set(msg.id, msg);
        for (const msg of existing) mergedMap.set(msg.id, msg);
        const combined = Array.from(mergedMap.values()).sort(
          (a, b) => a.seq - b.seq
        );
        return { ...prev, [targetKey]: combined };
      });
      if (usedGap) {
        const earliestFetchedSeq = data.messages[0]?.seq ?? null;
        const gapClosed =
          !data.hasMore ||
          data.messages.length === 0 ||
          (earliestFetchedSeq !== null &&
            earliestFetchedSeq <= usedGap.stopAtSeq + 1);
        if (gapClosed) {
          setGapStateByKey((prev) => {
            const currentGap = prev[targetKey];
            if (
              !currentGap ||
              currentGap.cursor !== usedGap.cursor ||
              currentGap.stopAtSeq !== usedGap.stopAtSeq
            ) {
              return prev;
            }
            return {
              ...prev,
              [targetKey]: null,
            };
          });
          setOlderCursorByKey((prev) => {
            const existingOlder = prev[targetKey];
            if (
              existingOlder !== undefined &&
              existingOlder !== null &&
              (!data.hasMore ||
                (data.nextCursor !== null &&
                  Number(data.nextCursor) < Number(existingOlder)))
            ) {
              return {
                ...prev,
                [targetKey]: data.hasMore ? data.nextCursor : null,
              };
            }
            return prev;
          });
        } else if (data.nextCursor) {
          const nextCursor = data.nextCursor;
          setGapStateByKey((prev) => {
            const currentGap = prev[targetKey];
            if (
              !currentGap ||
              currentGap.cursor !== usedGap.cursor ||
              currentGap.stopAtSeq !== usedGap.stopAtSeq
            ) {
              return prev;
            }
            return {
              ...prev,
              [targetKey]: { cursor: nextCursor, stopAtSeq: usedGap.stopAtSeq },
            };
          });
        }
      } else {
        setOlderCursorByKey((prev) => ({
          ...prev,
          [targetKey]: data.hasMore ? data.nextCursor : null,
        }));
      }
    } catch {
      toast.error("Could not load older messages.");
    } finally {
      if (olderLoadGenRef.current === loadGen) {
        setLoadingOlder(false);
      }
    }
  }

  async function handleSend(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!counterpart) return;
    const trimmed = draftBody.trim();
    if (!trimmed || sending) return;

    const targetDraftKey = draftKey;
    const sentUrlKey = urlDraftKey;
    const sentRevision = targetDraftKey
      ? (draftRevisionsRef.current[targetDraftKey] ?? 0)
      : 0;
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
      if (targetDraftKey) {
        const currentRev = draftRevisionsRef.current[targetDraftKey] ?? 0;
        if (currentRev === sentRevision) {
          setDrafts((prev) => {
            const next = { ...prev };
            delete next[targetDraftKey];
            return next;
          });
        }
      }

      await queryClient.invalidateQueries({ queryKey: ["dm"] });
      if (currentUrlDraftKeyRef.current === sentUrlKey) {
        if (
          result.conversationId &&
          result.conversationId !== activeConversationId
        ) {
          router.push(`/messages?c=${result.conversationId}`);
        } else {
          router.refresh();
        }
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

  async function handleSetUserBlocked(
    targetUserId: string,
    targetName: string,
    shouldBlock: boolean
  ) {
    setBusyAction(true);
    try {
      const result = shouldBlock
        ? await blockUserAction({ targetUserId })
        : await unblockUserAction({ targetUserId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        shouldBlock ? `${targetName} blocked.` : `${targetName} unblocked.`
      );
      await queryClient.invalidateQueries({ queryKey: ["dm"] });
      router.refresh();
    } catch {
      toast.error("Could not update block status.");
    } finally {
      setBusyAction(false);
    }
  }

  async function handleToggleBlock() {
    if (!counterpart) return;
    await handleSetUserBlocked(
      counterpart.id,
      counterpart.name,
      !thread?.isBlockedByViewer
    );
  }

  return (
    <div className="grid h-[calc(100dvh-4rem-env(safe-area-inset-bottom))] grid-cols-1 gap-0 md:h-[calc(100dvh-6.5rem)] md:grid-cols-[320px_1fr] md:gap-4">
      <Card
        className={cn(
          "flex min-h-0 flex-col gap-0 rounded-none border-0 py-0 md:rounded-2xl md:border",
          hasActiveThread ? "hidden md:flex" : "flex"
        )}
      >
        <CardHeader className="gap-1.5 border-b border-border/60 px-3.5 !pt-2 !pb-2 md:gap-2.5 md:px-6 md:!pt-4 md:!pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base md:text-lg">
              <h1>Messages</h1>
            </CardTitle>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMobileSearchOpen((prev) => !prev)}
                aria-expanded={mobileSearchOpen || inboxSearch.length > 0}
                aria-label="Search conversations"
                className="relative inline-flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
              >
                <Search className="size-4" aria-hidden="true" />
                {inboxSearch.trim().length > 0 && (
                  <span
                    className="absolute right-2.5 top-2.5 size-2 rounded-full bg-primary"
                    aria-hidden="true"
                  />
                )}
              </button>

              <Dialog
                open={newDmOpen}
                onOpenChange={(open) => {
                  setNewDmOpen(open);
                  if (!open) {
                    setMemberQuery("");
                    setMemberResults([]);
                    setSearchingMembers(false);
                  }
                }}
              >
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
                <DialogContent className="flex max-h-[85dvh] flex-col gap-4 p-5 sm:max-w-md">
                  <DialogHeader className="pr-10">
                    <DialogTitle>New message</DialogTitle>
                    <DialogDescription>
                      Find a community member to start a direct chat.
                    </DialogDescription>
                  </DialogHeader>

                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      autoFocus
                      aria-label="Search members by name"
                      value={memberQuery}
                      onChange={(e) => {
                        const next = e.target.value;
                        setMemberQuery(next);
                        if (next.trim().length < 2) {
                          setMemberResults([]);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleMemberSearch();
                        }
                      }}
                      placeholder="Search members by name..."
                      className="h-11 rounded-lg pl-9 pr-11 text-base sm:text-sm"
                    />
                    {memberQuery.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setMemberQuery("");
                          setMemberResults([]);
                        }}
                        aria-label="Clear member search"
                        className="absolute right-0 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
                      >
                        <X className="size-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex max-h-64 min-h-40 flex-col gap-1 overflow-y-auto rounded-xl border border-border/75 bg-muted/20 p-1.5">
                    {memberQuery.trim().length < 2 ? (
                      <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-4 py-6 text-center">
                        <Search
                          className="size-5 text-muted-foreground/70"
                          aria-hidden="true"
                        />
                        <p className="text-sm text-muted-foreground">
                          Type at least 2 letters to search members.
                        </p>
                      </div>
                    ) : searchingMembers ? (
                      <div className="flex flex-1 items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                        <Loader2
                          className="size-4 animate-spin motion-reduce:animate-none"
                          aria-hidden="true"
                        />
                        <span>Searching members...</span>
                      </div>
                    ) : memberResults.length === 0 ? (
                      <div className="flex flex-1 items-center justify-center px-4 py-8 text-center">
                        <p className="text-sm text-muted-foreground">
                          No matching members found.
                        </p>
                      </div>
                    ) : (
                      memberResults.map((m) => (
                        <Button
                          key={m.id}
                          type="button"
                          variant="ghost"
                          onClick={() => {
                            setNewDmOpen(false);
                            setMemberQuery("");
                            setMemberResults([]);
                            router.push(
                              `/messages?to=${encodeURIComponent(m.id)}`
                            );
                          }}
                          className="min-h-12 w-full justify-between gap-2 px-3"
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <UserAvatar
                              userId={m.id}
                              name={m.name}
                              image={m.image}
                              size="sm"
                            />
                            <span className="truncate font-medium">
                              {m.name}
                            </span>
                          </span>
                          {m.role !== "USER" && (
                            <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                              {formatRoleLabel(m.role)}
                            </span>
                          )}
                        </Button>
                      ))
                    )}
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </div>

          <div
            className={cn(
              "relative",
              mobileSearchOpen || inboxSearch.length > 0 ? "block" : "hidden md:block"
            )}
          >
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={inboxSearch}
              onChange={(e) => setInboxSearch(e.target.value)}
              placeholder="Search conversations..."
              aria-label="Search conversations"
              className="h-10 rounded-full border-0 bg-muted pl-9 pr-11 text-base md:h-11 md:text-sm"
            />
            {(inboxSearch.length > 0 || mobileSearchOpen) && (
              <button
                type="button"
                onClick={() => {
                  setInboxSearch("");
                  setMobileSearchOpen(false);
                }}
                aria-label="Clear and close search"
                className="absolute right-0 top-1/2 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground md:size-11"
              >
                <X className="size-4" />
              </button>
            )}
          </div>

          <Tabs
            value={listTab}
            onValueChange={(v) => {
              if (v === "inbox" || v === "requests" || v === "blocked") {
                setListTab(v);
              }
            }}
            className="flex min-h-0 flex-1 flex-col"
          >
            <TabsList className="w-full overflow-x-auto overflow-y-hidden p-0.5 md:p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <TabsTrigger value="inbox" className="min-h-10 flex-1 md:min-h-11">
                Inbox
              </TabsTrigger>
              <TabsTrigger
                value="requests"
                className="min-h-10 flex-1 gap-1.5 md:min-h-11"
              >
                <span>Requests</span>
                {requestConversations.length > 0 && (
                  <Badge>{requestConversations.length}</Badge>
                )}
              </TabsTrigger>
              <TabsTrigger
                value="blocked"
                className="min-h-10 flex-1 gap-1.5 md:min-h-11"
              >
                <span>Blocked</span>
                {blockedUsers.length > 0 && (
                  <Badge variant="secondary">{blockedUsers.length}</Badge>
                )}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>

        <CardContent className="flex-1 overflow-y-auto px-0 py-0 md:p-2">
          {(() => {
            const q = inboxSearch.trim().toLowerCase();
            const matches = (name: string, preview?: string | null) =>
              !q ||
              name.toLowerCase().includes(q) ||
              (preview ? preview.toLowerCase().includes(q) : false);
            const filteredInbox = inboxConversations.filter((c) =>
              matches(c.counterpart.name, c.lastMessagePreview)
            );
            const filteredRequests = requestConversations.filter((c) =>
              matches(c.counterpart.name, c.lastMessagePreview)
            );
            const filteredBlocked = blockedUsers.filter((b) => matches(b.name));

            if (listTab === "inbox") {
              return (
                <div className="flex flex-col divide-y divide-border/50 md:gap-1 md:divide-y-0">
                  {filteredInbox.length === 0 ? (
                    <div className="px-4 py-4 md:px-0 md:py-0">
                      <EmptyState
                        icon={<MessageCircle />}
                        title={q ? "No matching conversations" : "No conversations yet"}
                        description={
                          q
                            ? "Try a different name or clear the search."
                            : "Start a private conversation with anyone in the community."
                        }
                      />
                    </div>
                  ) : (
                    filteredInbox.map((c) => {
                      const isSelected = activeConv?.id === c.id;
                      const isUnread = c.unreadCount > 0;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => router.push(`/messages?c=${c.id}`)}
                          className={cn(
                            "flex min-h-14 w-full items-center gap-3 rounded-none px-4 py-3 text-left transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:rounded-xl md:px-3 md:py-2.5",
                            isSelected && "bg-accent text-accent-foreground"
                          )}
                        >
                          <UserAvatar
                            userId={c.counterpart.id}
                            name={c.counterpart.name}
                            image={c.counterpart.image}
                            size="md"
                          />
                          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={cn(
                                  "truncate text-sm",
                                  isUnread ? "font-bold text-foreground" : "font-semibold"
                                )}
                              >
                                {c.counterpart.name}
                              </span>
                              <div className="flex shrink-0 items-center gap-1.5">
                                {c.status === "pending" && (
                                  <span className="text-[11px] font-medium text-muted-foreground">
                                    Pending
                                  </span>
                                )}
                                {c.lastMessageAt && (
                                  <span className="text-[11px] text-muted-foreground">
                                    {formatRelativeTime(c.lastMessageAt, mounted)}
                                  </span>
                                )}
                                {isUnread && (
                                  <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold leading-5 text-primary-foreground tabular-nums">
                                    {c.unreadCount}
                                  </span>
                                )}
                              </div>
                            </div>
                            {c.lastMessagePreview && (
                              <p
                                className={cn(
                                  "truncate text-xs",
                                  isUnread
                                    ? "font-medium text-foreground/85"
                                    : "text-muted-foreground"
                                )}
                              >
                                {c.lastMessageSenderId === currentUserId ? "You: " : ""}
                                {c.lastMessagePreview}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              );
            }

            if (listTab === "requests") {
              return (
                <div className="flex flex-col divide-y divide-border/50 md:gap-1 md:divide-y-0">
                  {filteredRequests.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      {q
                        ? "No matching requests."
                        : "No pending message requests."}
                    </p>
                  ) : (
                    filteredRequests.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => router.push(`/messages?c=${c.id}`)}
                        className={cn(
                          "flex min-h-14 w-full items-center gap-3 rounded-none px-4 py-3 text-left transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:rounded-xl md:px-3 md:py-2.5",
                          activeConv?.id === c.id && "bg-accent text-accent-foreground"
                        )}
                      >
                        <UserAvatar
                          userId={c.counterpart.id}
                          name={c.counterpart.name}
                          image={c.counterpart.image}
                          size="md"
                        />
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span className="truncate text-sm font-semibold">
                            {c.counterpart.name}
                          </span>
                          {c.lastMessagePreview && (
                            <p className="truncate text-xs text-muted-foreground">
                              {c.lastMessagePreview}
                            </p>
                          )}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              );
            }

            return (
              <div className="divide-y divide-border/60">
                {filteredBlocked.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    {q
                      ? "No matching blocked users."
                      : "No blocked users."}
                  </p>
                ) : (
                  filteredBlocked.map((b) => (
                    <div
                      key={b.id}
                      className="flex min-h-14 items-center justify-between gap-2 px-4 py-2.5 md:px-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <UserAvatar
                          userId={b.id}
                          name={b.name}
                          image={b.image}
                          size="sm"
                        />
                        <p className="truncate text-sm font-medium">{b.name}</p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busyAction}
                        onClick={() =>
                          void handleSetUserBlocked(b.id, b.name, false)
                        }
                        className="min-h-11 shrink-0 gap-1.5"
                      >
                        <ShieldOff className="size-4" />
                        <span>Unblock</span>
                      </Button>
                    </div>
                  ))
                )}
              </div>
            );
          })()}
        </CardContent>
      </Card>

      <Card
        className={cn(
          "flex min-h-0 flex-col gap-0 rounded-none border-0 py-0 md:rounded-2xl md:border",
          hasActiveThread ? "flex" : "hidden md:flex"
        )}
      >
        {!hasActiveThread ? (
          <CardContent className="flex flex-1 items-center justify-center p-6">
            <EmptyState
              icon={<MessageCircle />}
              title="Your messages"
              description="Select a conversation or start a new private chat with a community member."
              action={
                <Button
                  type="button"
                  onClick={() => setNewDmOpen(true)}
                  className="gap-1.5"
                >
                  <MessageSquarePlus className="size-4" />
                  <span>New message</span>
                </Button>
              }
              className="w-full max-w-sm border-none bg-transparent"
            />
          </CardContent>
        ) : threadQuery.isError && !counterpart ? (
          <CardContent className="flex flex-1 flex-col items-center justify-center gap-3 py-12 text-center">
            <p className="text-sm text-destructive">
              Could not load this conversation right now.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => void threadQuery.refetch()}
                className="min-h-11"
              >
                Retry
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => router.push("/messages")}
                className="min-h-11"
              >
                <ArrowLeft className="size-4" />
                Back to conversations
              </Button>
            </div>
          </CardContent>
        ) : !counterpart ? (
          <CardContent className="flex flex-1 items-center justify-center py-12 text-center text-sm text-muted-foreground">
            Select a conversation or start a new message to begin chatting.
          </CardContent>
        ) : (
          <>
            <CardHeader className="shrink-0 border-b border-border/60 pt-3.5 pb-3">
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
                  <Link
                    href={`/users/${counterpart.id}`}
                    className="group flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <UserAvatar
                      userId={counterpart.id}
                      name={counterpart.name}
                      image={counterpart.image}
                      size="sm"
                    />
                    <CardTitle className="flex items-center gap-2 text-base">
                      <span className="group-hover:underline">
                        {counterpart.name}
                      </span>
                      {counterpart.role !== "USER" && (
                        <Badge variant="outline">
                          {formatRoleLabel(counterpart.role)}
                        </Badge>
                      )}
                      {counterpart.activelyBanned && (
                        <Badge variant="destructive">Suspended</Badge>
                      )}
                    </CardTitle>
                  </Link>
                </div>

                <div className="flex items-center gap-1">
                  {thread?.isBlockedByViewer ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busyAction}
                      onClick={() => void handleToggleBlock()}
                      className="min-h-11 gap-1.5"
                    >
                      <ShieldOff className="size-4" />
                      <span>Unblock</span>
                    </Button>
                  ) : confirmBlock ? (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={busyAction}
                        onClick={() => {
                          setConfirmBlock(false);
                          void handleToggleBlock();
                        }}
                        className="min-h-11"
                      >
                        Confirm block
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busyAction}
                        onClick={() => setConfirmBlock(false)}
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
                      disabled={busyAction}
                      onClick={() => setConfirmBlock(true)}
                      className="min-h-11 gap-1.5"
                    >
                      <Ban className="size-4" />
                      <span>Block</span>
                    </Button>
                  )}
                  <ReportDialog
                    targetType="user"
                    targetId={counterpart.id}
                    targetLabel="user"
                    iconOnly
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

            <CardContent className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
              {threadQuery.isError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
                >
                  <span>Could not refresh messages.</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void threadQuery.refetch()}
                    className="min-h-11"
                  >
                    Retry
                  </Button>
                </div>
              )}
              <div className="flex flex-1 flex-col gap-3">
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
                  mergedMessages.map((msg, idx) => {
                    const isMine = msg.senderId === currentUserId;
                    const prevMsg = idx > 0 ? mergedMessages[idx - 1] : null;
                    const nextMsg =
                      idx < mergedMessages.length - 1
                        ? mergedMessages[idx + 1]
                        : null;
                    const currentDay = getDayKey(msg.createdAt, timeZone);
                    const prevDay = prevMsg
                      ? getDayKey(prevMsg.createdAt, timeZone)
                      : null;
                    const showDayDivider = currentDay !== prevDay;
                    const isFirstInGroup =
                      showDayDivider || prevMsg?.senderId !== msg.senderId;
                    const nextDay = nextMsg
                      ? getDayKey(nextMsg.createdAt, timeZone)
                      : null;
                    const isLastInGroup =
                      nextDay !== currentDay || nextMsg?.senderId !== msg.senderId;

                    return (
                      <div key={msg.id} className="flex flex-col gap-2">
                        {showDayDivider && (
                          <div className="my-1 flex items-center gap-3">
                            <div className="h-px flex-1 bg-border/70" />
                            <span className="text-[11px] font-medium text-muted-foreground">
                              {formatDayLabel(msg.createdAt, mounted)}
                            </span>
                            <div className="h-px flex-1 bg-border/70" />
                          </div>
                        )}
                        <div
                          className={cn(
                            "group/msg flex flex-col gap-1",
                            isMine ? "items-end" : "items-start",
                            !isFirstInGroup && "-mt-2"
                          )}
                        >
                          <div className="flex max-w-[85%] items-end gap-2">
                            {!isMine && (
                              <div className="w-7 shrink-0">
                                {isLastInGroup && (
                                  <UserAvatar
                                    userId={counterpart.id}
                                    name={counterpart.name}
                                    image={counterpart.image}
                                    size="xs"
                                  />
                                )}
                              </div>
                            )}
                            <div
                              className={cn(
                                "min-w-0 rounded-2xl px-4 py-2 text-sm whitespace-pre-line [overflow-wrap:anywhere]",
                                isMine
                                  ? "rounded-br-sm bg-primary text-primary-foreground shadow-xs"
                                  : "rounded-bl-sm bg-muted text-foreground"
                              )}
                            >
                              <LinkifiedText text={msg.body} />
                            </div>
                            {!isMine && (
                              <div className="opacity-0 transition-opacity focus-within:opacity-100 group-hover/msg:opacity-100">
                                <ReportDialog
                                  targetType="message"
                                  targetId={msg.id}
                                  iconOnly
                                />
                              </div>
                            )}
                          </div>
                          {isLastInGroup && (
                            <span
                              className={cn(
                                "px-1 text-[11px] text-muted-foreground",
                                !isMine && "pl-9"
                              )}
                            >
                              {formatTimeOnly(msg.createdAt, timeZone)}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>
            </CardContent>

            <div className="shrink-0 border-t border-border/60 bg-card p-3">
              {isBlocked ? (
                <div className="rounded-xl bg-muted p-3 text-center text-sm text-muted-foreground">
                  {thread?.isBlockedByViewer
                    ? "You blocked this user. Unblock them to resume messaging."
                    : "You cannot message this user right now."}
                </div>
              ) : counterpart.activelyBanned ? (
                <div className="rounded-xl bg-muted p-3 text-center text-sm text-muted-foreground">
                  This account is currently suspended.
                </div>
              ) : isDeclinedForSender ? (
                <div className="rounded-xl bg-muted p-3 text-center text-sm text-muted-foreground">
                  This message request was declined.
                </div>
              ) : (
                <form
                  onSubmit={handleSend}
                  className="flex items-end gap-2"
                >
                  <Textarea
                    aria-label="Message input"
                    value={draftBody}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (draftKey) {
                        draftRevisionsRef.current[draftKey] =
                          (draftRevisionsRef.current[draftKey] ?? 0) + 1;
                        setDrafts((prev) => ({ ...prev, [draftKey]: val }));
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        if (e.nativeEvent.isComposing || e.keyCode === 229) {
                          return;
                        }
                        void handleSend();
                      }
                    }}
                    rows={1}
                    maxLength={4000}
                    placeholder={`Message ${counterpart.name}...`}
                    className="field-sizing-content max-h-36 min-h-11 resize-none rounded-2xl border-0 bg-muted px-4 py-2.5 text-base sm:text-sm"
                  />
                  <Button
                    type="submit"
                    disabled={sending || draftBody.trim().length === 0}
                    aria-label="Send message"
                    className="size-11 shrink-0 rounded-full p-0"
                  >
                    <Send className="size-4" />
                  </Button>
                </form>
              )}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
