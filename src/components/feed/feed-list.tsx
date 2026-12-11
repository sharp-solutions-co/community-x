"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { Briefcase, Calendar, Heart, LayoutGrid, Newspaper } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { FeedPageResult } from "@/modules/feed/queries";
import type { FeedFilter } from "@/modules/feed/schemas";
import { PostCard } from "./post-card";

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
}: {
  initialPage: FeedPageResult;
  initialFilter?: FeedFilter;
  viewerId: string | null;
}) {
  const [filter, setFilter] = useState<FeedFilter>(initialFilter);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const query = useInfiniteQuery<FeedPageResult>({
    queryKey: ["posts", viewerId, filter],
    initialPageParam: null as string | null,
    initialData:
      filter === initialFilter
        ? { pages: [initialPage], pageParams: [null] }
        : undefined,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams({ filter });
      if (typeof pageParam === "string" && pageParam.length > 0) {
        params.set("cursor", pageParam);
      }
      const res = await fetch(`/api/posts?${params.toString()}`);
      if (!res.ok) {
        throw new Error("Failed to load posts.");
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
    if (!node || !hasNextPage || isFetchNextPageError) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries[0]?.isIntersecting &&
          hasNextPage &&
          !isFetching &&
          !isFetchingNextPage &&
          !isFetchNextPageError
        ) {
          void fetchNextPage({ cancelRefetch: false });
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
    <div className="flex flex-col gap-4">
      <Tabs
        value={filter}
        onValueChange={(value) => setFilter(value as FeedFilter)}
      >
        <TabsList className="group-data-horizontal/tabs:h-auto w-full justify-start gap-1 overflow-x-auto rounded-xl border bg-card p-1 shadow-2xs">
          {filterOptions.map((option) => {
            const Icon =
              option.value === "job"
                ? Briefcase
                : option.value === "event"
                  ? Calendar
                  : option.value === "news"
                    ? Newspaper
                    : option.value === "matrimonial"
                      ? Heart
                      : LayoutGrid;
            return (
              <TabsTrigger
                key={option.value}
                value={option.value}
                className="min-h-10 shrink-0 gap-1.5 rounded-lg px-3"
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {option.label}
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>

      {query.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-44 w-full rounded-xl" />
        </div>
      ) : query.isError && posts.length === 0 ? (
        <div className="rounded-xl border p-6 text-center">
          <p className="text-sm text-destructive">
            Could not load the community feed right now.
          </p>
          <Button
            variant="outline"
            onClick={() => void query.refetch()}
            className="mt-3 min-h-11"
          >
            Try again
          </Button>
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-xl border p-8 text-center">
          <p className="text-sm text-muted-foreground">
            No posts in this category yet.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4" aria-live="polite">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              compact
              currentUserId={viewerId}
            />
          ))}
        </div>
      )}

      <div
        ref={sentinelRef}
        className="flex flex-col items-center justify-center gap-3 pt-2"
      >
        {(isFetchNextPageError || (query.isError && posts.length > 0)) && (
          <p role="alert" className="text-sm text-destructive">
            Could not load more posts.
          </p>
        )}
        {hasNextPage && (
          <Button
            variant="outline"
            disabled={isFetching || isFetchingNextPage}
            onClick={() => void fetchNextPage({ cancelRefetch: false })}
            className="min-h-11 w-full sm:w-auto"
          >
            {isFetchingNextPage
              ? "Loading more..."
              : isFetchNextPageError
                ? "Retry loading more"
                : "Load more posts"}
          </Button>
        )}
      </div>
    </div>
  );
}
