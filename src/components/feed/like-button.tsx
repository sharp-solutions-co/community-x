"use client";

import { type InfiniteData, useQueryClient } from "@tanstack/react-query";
import { Heart } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { togglePostLikeAction } from "@/modules/feed/actions";
import type { FeedPageResult } from "@/modules/feed/queries";

export function LikeButton({
  postId,
  initialLiked,
  initialCount,
  disabled = false,
}: {
  postId: string;
  initialLiked: boolean;
  initialCount: number;
  disabled?: boolean;
}) {
  const queryClient = useQueryClient();
  const [prevProps, setPrevProps] = useState({ initialLiked, initialCount });
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [pending, setPending] = useState(false);

  if (
    !pending &&
    (prevProps.initialLiked !== initialLiked ||
      prevProps.initialCount !== initialCount)
  ) {
    setPrevProps({ initialLiked, initialCount });
    setLiked(initialLiked);
    setCount(initialCount);
  }

  async function handleToggle() {
    if (pending || disabled) return;

    const prevLiked = liked;
    const prevCount = count;
    const nextLiked = !prevLiked;
    const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));

    setLiked(nextLiked);
    setCount(nextCount);
    setPending(true);

    try {
      const result = await togglePostLikeAction(postId);
      if (!result.ok) {
        setLiked(prevLiked);
        setCount(prevCount);
        toast.error(result.error);
        return;
      }

      setPrevProps({ initialLiked, initialCount });
      setLiked(result.liked);
      setCount(result.likeCount);

      await queryClient.cancelQueries({ queryKey: ["posts"] });
      queryClient.setQueriesData<InfiniteData<FeedPageResult>>(
        { queryKey: ["posts"] },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              items: page.items.map((item) =>
                item.id === postId
                  ? {
                      ...item,
                      likedByMe: result.liked,
                      likeCount: result.likeCount,
                    }
                  : item
              ),
            })),
          };
        }
      );
    } catch {
      setLiked(prevLiked);
      setCount(prevCount);
      toast.error("Could not update like right now.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      type="button"
      variant={liked ? "secondary" : "ghost"}
      onClick={handleToggle}
      disabled={pending || disabled}
      aria-pressed={liked}
      aria-label={liked ? `Unlike post (${count})` : `Like post (${count})`}
      className="min-h-9 gap-1.5 px-2.5 pointer-coarse:min-h-11"
    >
      <Heart
        data-icon="inline-start"
        className={liked ? "fill-current text-destructive" : undefined}
      />
      <span className="tabular-nums">{count}</span>
    </Button>
  );
}
