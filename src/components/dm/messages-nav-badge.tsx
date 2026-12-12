"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

class AuthStoppedError extends Error {}

async function fetchUnreadDmCount(): Promise<{ unreadCount: number }> {
  const res = await fetch("/api/messages?unreadOnly=1", {
    cache: "no-store",
  });
  if (res.status === 401 || res.status === 403) {
    throw new AuthStoppedError("Session unauthorized");
  }
  if (!res.ok) throw new Error("Failed to fetch unread count.");
  const data = (await res.json()) as { unreadCount?: number };
  return { unreadCount: data.unreadCount ?? 0 };
}

export function DmUnreadSync({
  userId,
  initialCount,
}: {
  userId: string;
  initialCount: number;
}) {
  const pathname = usePathname();
  const isOnMessagesPage = pathname === "/messages";
  const queryClient = useQueryClient();
  const [sseConnected, setSseConnected] = useState(false);

  useEffect(() => {
    queryClient.setQueryData(["dm", "unread-count", userId], {
      unreadCount: initialCount,
    });
  }, [queryClient, userId, initialCount]);

  useQuery<{ unreadCount: number }>({
    queryKey: ["dm", "unread-count", userId],
    initialData: { unreadCount: initialCount },
    queryFn: fetchUnreadDmCount,
    retry: (_failureCount, error) => !(error instanceof AuthStoppedError),
    refetchInterval: (query) => {
      if (isOnMessagesPage) return false;
      if (query.state.error instanceof AuthStoppedError) return false;
      return sseConnected ? 30_000 : 20_000;
    },
    refetchOnWindowFocus: !isOnMessagesPage,
  });

  useEffect(() => {
    if (isOnMessagesPage) {
      return;
    }

    let cancelled = false;
    const source = new EventSource("/api/messages/stream");

    const onOpen = () => {
      if (cancelled) return;
      setSseConnected(true);
      void queryClient.invalidateQueries({
        queryKey: ["dm", "unread-count", userId],
      });
    };

    const onError = async () => {
      if (cancelled) return;
      setSseConnected(false);
      try {
        const res = await fetch("/api/messages?unreadOnly=1", {
          cache: "no-store",
        });
        if (res.status === 401 || res.status === 403) {
          source.close();
          queryClient.setQueryData(["dm", "unread-count", userId], {
            unreadCount: 0,
          });
        }
      } catch {
        setSseConnected(false);
      }
    };

    const onDm = () => {
      if (cancelled) return;
      void queryClient.invalidateQueries({
        queryKey: ["dm", "unread-count", userId],
      });
    };

    source.addEventListener("open", onOpen);
    source.addEventListener("error", onError);
    source.addEventListener("dm", onDm);

    return () => {
      cancelled = true;
      setSseConnected(false);
      source.removeEventListener("open", onOpen);
      source.removeEventListener("error", onError);
      source.removeEventListener("dm", onDm);
      source.close();
    };
  }, [queryClient, isOnMessagesPage, userId]);

  return null;
}

export function useUnreadDmCount(userId: string, initialCount: number): number {
  const query = useQuery<{ unreadCount: number }>({
    queryKey: ["dm", "unread-count", userId],
    initialData: { unreadCount: initialCount },
    queryFn: fetchUnreadDmCount,
    enabled: false,
  });

  return query.data?.unreadCount ?? initialCount;
}

export function MessagesNavBadge({
  userId,
  initialCount,
}: {
  userId: string;
  initialCount: number;
}) {
  const pathname = usePathname();
  const isActive = pathname === "/messages";
  const count = useUnreadDmCount(userId, initialCount);

  return (
    <Link
      href="/messages"
      aria-current={isActive ? "page" : undefined}
      className={cn(
        buttonVariants({ variant: "ghost" }),
        "h-10 gap-1.5 rounded-full px-4 pointer-coarse:h-11",
        isActive
          ? "bg-accent font-semibold text-accent-foreground hover:bg-accent"
          : "text-muted-foreground hover:text-foreground"
      )}
    >
      <MessageCircle className="size-4" />
      <span>Messages</span>
      {count > 0 && (
        <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold leading-5 text-primary-foreground tabular-nums">
          {count}
        </span>
      )}
    </Link>
  );
}
