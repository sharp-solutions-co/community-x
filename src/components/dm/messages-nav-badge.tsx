"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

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

  useQuery<{ unreadCount: number }>({
    queryKey: ["dm", "unread-count", userId],
    initialData: { unreadCount: initialCount },
    queryFn: async () => {
      const res = await fetch("/api/messages?unreadOnly=1", {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to fetch unread count.");
      const data = (await res.json()) as { unreadCount?: number };
      return { unreadCount: data.unreadCount ?? 0 };
    },
    refetchInterval: isOnMessagesPage ? false : sseConnected ? 30_000 : 20_000,
    refetchOnWindowFocus: !isOnMessagesPage,
  });

  useEffect(() => {
    if (isOnMessagesPage) {
      return;
    }

    const source = new EventSource("/api/messages/stream");

    const onOpen = () => setSseConnected(true);
    const onError = () => setSseConnected(false);
    const onDm = () => {
      void queryClient.invalidateQueries({
        queryKey: ["dm", "unread-count", userId],
      });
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
  }, [queryClient, isOnMessagesPage, userId]);

  return null;
}

export function useUnreadDmCount(userId: string, initialCount: number): number {
  const query = useQuery<{ unreadCount: number }>({
    queryKey: ["dm", "unread-count", userId],
    initialData: { unreadCount: initialCount },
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
        buttonVariants({ variant: isActive ? "secondary" : "ghost" }),
        "min-h-11 gap-1.5 rounded-full px-3.5",
        isActive && "font-semibold"
      )}
    >
      <MessageCircle className="size-4" />
      <span>Messages</span>
      {count > 0 && <Badge variant="default">{count}</Badge>}
    </Link>
  );
}
