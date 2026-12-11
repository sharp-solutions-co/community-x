"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import {
  Briefcase,
  Calendar,
  Heart,
  LayoutGrid,
  Newspaper,
  Sparkles,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
}: {
  initialPage: FeedPageResult;
  initialFilter?: FeedFilter;
  viewerId?: string | null;
}) {
  const [filter, setFilter] = useState<FeedFilter>(initialFilter);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const query = useInfiniteQuery<FeedPageResult>({
    queryKey: ["posts", filter, viewerId ?? "anon"],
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
    <div className="flex flex-col gap-5">
      <div className="sticky top-14 z-30 -mx-4 bg-background/85 px-4 py-2 backdrop-blur-md md:top-16">
        <Tabs
          value={filter}
          onValueChange={(value) => setFilter(value as FeedFilter)}
        >
          <TabsList className="group-data-horizontal/tabs:h-auto w-full justify-start gap-1.5 overflow-x-auto bg-transparent p-0 [mask-image:linear-gradient(to_right,black_92%,transparent)]">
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
                  className="min-h-11 shrink-0 gap-1.5 rounded-full border border-border/70 bg-card px-4 text-sm shadow-2xs data-active:border-foreground data-active:bg-foreground data-active:text-background"
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  {option.label}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>
      </div>

      {query.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-52 w-full rounded-2xl" />
          <Skeleton className="h-52 w-full rounded-2xl" />
        </div>
      ) : query.isError && posts.length === 0 ? (
        <EmptyState
          icon={<Sparkles />}
          title="Could not load the community feed"
          description="Something went wrong while fetching recent posts."
          action={
            <Button variant="outline" onClick={() => void query.refetch()}>
              Try again
            </Button>
          }
        />
      ) : posts.length === 0 ? (
        <EmptyState
          icon={<Sparkles />}
          title="No posts in this category yet"
          description="Check back soon or share the first update with the community."
        />
      ) : (
        <div className="flex flex-col gap-4">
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

      {query.isFetchNextPageError && (
        <div className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-4 text-center">
          <p className="text-sm text-destructive">
            Failed to load older posts.
          </p>
          <Button
            variant="outline"
            onClick={() => void query.fetchNextPage()}
          >
            Retry
          </Button>
        </div>
      )}

      {query.isFetchingNextPage && (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-44 w-full rounded-2xl" />
        </div>
      )}

      <div ref={sentinelRef} className="h-1" aria-hidden="true" />
    </div>
  );
}
