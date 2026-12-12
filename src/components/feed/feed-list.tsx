"use client";

import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { Loader2, Sparkles } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { useFeedSearch } from "@/components/feed/feed-controls";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { feedSurface } from "@/lib/surface";
import { cn } from "@/lib/utils";
import type { FeedPageResult } from "@/modules/feed/queries";
import { PostCard } from "./post-card";

export type FeedFilter = "all" | "job" | "event" | "news" | "matrimonial";

const filterOptions: Array<{ value: FeedFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "job", label: "Jobs" },
  { value: "event", label: "Events" },
  { value: "news", label: "News" },
  { value: "matrimonial", label: "Matrimonial" },
];

export function FeedList({
  initialPage,
  initialFilter = "all",
  viewerId,
  mobileAfterPostSlot,
}: {
  initialPage: FeedPageResult;
  initialFilter?: FeedFilter;
  viewerId?: string | null;
  mobileAfterPostSlot?: React.ReactNode;
}) {
  const [filter, setFilter] = useState<FeedFilter>(initialFilter);
  const { effectiveQuery, clearSearch } = useFeedSearch();
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const query = useInfiniteQuery<FeedPageResult>({
    queryKey: ["posts", filter, effectiveQuery, viewerId ?? "anon"],
    initialPageParam: null as string | null,
    placeholderData: keepPreviousData,
    initialData:
      filter === initialFilter && effectiveQuery === ""
        ? { pages: [initialPage], pageParams: [null] }
        : undefined,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams({ filter });
      if (effectiveQuery.length >= 2) {
        params.set("q", effectiveQuery);
      }
      if (typeof pageParam === "string" && pageParam.length > 0) {
        params.set("cursor", pageParam);
      }
      const res = await fetch(`/api/posts?${params.toString()}`);
      if (!res.ok) {
        throw new Error("Failed to load community feed.");
      }
      return res.json() as Promise<FeedPageResult>;
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const {
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
  } = query;

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries[0]?.isIntersecting &&
          hasNextPage &&
          !isFetching &&
          !isFetchingNextPage &&
          !isFetchNextPageError
        ) {
          void fetchNextPage();
        }
      },
      { rootMargin: "300px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
  ]);

  const posts = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div className="flex flex-col gap-0 sm:gap-3">
      <div
        role="group"
        aria-label="Filter posts by category"
        className="flex items-stretch overflow-x-auto overflow-y-hidden border-b border-border bg-card px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:rounded-lg sm:border sm:px-2"
      >
        {filterOptions.map((option) => {
          const active = filter === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(option.value)}
              className={cn(
                "inline-flex min-h-11 flex-1 shrink-0 items-center justify-center border-b-2 px-3 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-initial sm:px-4 sm:text-sm",
                active
                  ? "border-primary font-semibold text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {query.isPending ? (
        <div className="flex flex-col gap-0 sm:gap-3">
          <div className={cn(feedSurface, "flex flex-col gap-3 border-t-0 p-4 sm:border-t")}>
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-20 w-full rounded-md" />
          </div>
          <div className={cn(feedSurface, "flex flex-col gap-3 border-t-0 p-4 sm:border-t")}>
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-24 w-full rounded-md" />
          </div>
        </div>
      ) : query.isError ? (
        <div
          className={cn(
            feedSurface,
            "flex flex-col items-center gap-3 border-t-0 p-6 text-center sm:border-t"
          )}
        >
          <p className="text-sm text-muted-foreground">
            Could not load this feed right now.
          </p>
          <Button
            variant="outline"
            onClick={() => void query.refetch()}
            className="min-h-11 rounded-md"
          >
            Try again
          </Button>
        </div>
      ) : posts.length === 0 ? (
        <>
          <div className={cn(feedSurface, "border-t-0 p-6 sm:border-t")}>
            <EmptyState
              icon={<Sparkles />}
              title={
                effectiveQuery.length >= 2
                  ? "No matching posts"
                  : "No posts here yet"
              }
              description={
                effectiveQuery.length >= 2
                  ? "Try a different keyword or clear the search filter."
                  : "Posts published by community members will appear here."
              }
              action={
                effectiveQuery.length >= 2 ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={clearSearch}
                    className="min-h-11 rounded-md"
                  >
                    Clear search
                  </Button>
                ) : undefined
              }
            />
          </div>
          {mobileAfterPostSlot}
        </>
      ) : (
        <div className="flex flex-col gap-0 sm:gap-3 [&>article]:border-t-0 sm:[&>article]:border-t">
          {posts.map((post, idx) => (
            <Fragment key={post.id}>
              <PostCard
                post={post}
                compact
                currentUserId={viewerId}
              />
              {idx === 0 && mobileAfterPostSlot}
            </Fragment>
          ))}
        </div>
      )}

      <div ref={sentinelRef} className="h-2" aria-hidden="true" />

      {query.isFetchingNextPage && (
        <div
          aria-live="polite"
          className="flex items-center justify-center gap-2 py-4 text-sm text-muted-foreground"
        >
          <Loader2
            className="size-4 animate-spin motion-reduce:animate-none"
            aria-hidden="true"
          />
          <span>Loading more community updates...</span>
        </div>
      )}

      {query.isFetchNextPageError && (
        <div className="flex justify-center py-2">
          <Button
            variant="outline"
            onClick={() => void query.fetchNextPage()}
            className="min-h-11 rounded-md"
          >
            Retry loading more
          </Button>
        </div>
      )}

      {!query.isPending && !query.hasNextPage && posts.length > 0 && (
        <p className="py-4 text-center text-xs text-muted-foreground">
          You&apos;re all caught up.
        </p>
      )}
    </div>
  );
}
