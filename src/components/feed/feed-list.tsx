"use client";

import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { Search, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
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
}: {
  initialPage: FeedPageResult;
  initialFilter?: FeedFilter;
  viewerId?: string | null;
}) {
  const [filter, setFilter] = useState<FeedFilter>(initialFilter);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const effectiveQuery = debouncedQuery.length >= 2 ? debouncedQuery : "";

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
    <div className="flex flex-col">
      <div className="sticky top-14 z-30 -mx-4 flex flex-col gap-2 border-b border-border/75 bg-background/95 px-4 pt-2 backdrop-blur-sm md:top-16">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search posts, jobs, places, or names..."
            aria-label="Search posts"
            className="h-11 rounded-full border-0 bg-muted pl-10 pr-10 text-base sm:text-sm"
          />
          {searchInput.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setDebouncedQuery("");
              }}
              aria-label="Clear search"
              className="absolute right-0 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Filter posts by category"
          className="flex items-center gap-1 overflow-x-auto"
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
                  "relative inline-flex min-h-11 shrink-0 items-center px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "font-semibold text-foreground after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {query.isPending ? (
        <div className="flex flex-col divide-y divide-border/70">
          <div className="flex gap-3 py-5">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-12 w-full" />
            </div>
          </div>
          <div className="flex gap-3 py-5">
            <Skeleton className="size-10 shrink-0 rounded-full" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-12 w-full" />
            </div>
          </div>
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
          icon={<Search />}
          title={
            debouncedQuery.length >= 2
              ? `No posts match "${debouncedQuery}"`
              : "No posts in this category yet"
          }
          description={
            debouncedQuery.length >= 2
              ? "Try a different keyword or switch back to All."
              : "Check back soon or share the first update with the community."
          }
          action={
            debouncedQuery.length >= 2 ? (
              <Button
                variant="outline"
                onClick={() => {
                  setSearchInput("");
                  setDebouncedQuery("");
                }}
              >
                Clear search
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="divide-y divide-border/70">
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
        <div className="flex flex-col items-center gap-2 border-t py-4 text-center">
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
        <div className="flex gap-3 border-t py-5">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-44" />
            <Skeleton className="h-5 w-2/3" />
          </div>
        </div>
      )}

      <div ref={sentinelRef} className="h-1" aria-hidden="true" />
    </div>
  );
}
