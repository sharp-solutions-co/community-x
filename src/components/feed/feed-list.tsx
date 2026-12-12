"use client";

import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { Loader2, Search, Sparkles, X } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { useFeedSearch } from "@/components/feed/feed-controls";
import { NewMemberFeedCard } from "@/components/new-members";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  groupNewMembersForFeed,
  mapNewMemberGroupsToPostIndices,
  type NewMemberFeedGroup,
} from "@/lib/new-members-feed";
import { feedSurface } from "@/lib/surface";
import { cn } from "@/lib/utils";
import type { FeedPageResult, NewMemberItem } from "@/modules/feed/queries";
import { PostCard } from "./post-card";

export type FeedFilter = "all" | "job" | "event" | "news" | "matrimonial";

const filterOptions: Array<{ value: FeedFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "job", label: "Jobs" },
  { value: "event", label: "Events" },
  { value: "news", label: "News" },
  { value: "matrimonial", label: "Matrimonial" },
];

const emptyNewMembers: NewMemberItem[] = [];

export function FeedList({
  initialPage,
  initialFilter = "all",
  viewerId,
  viewerIsBanned = false,
  newMembers = emptyNewMembers,
}: {
  initialPage: FeedPageResult;
  initialFilter?: FeedFilter;
  viewerId?: string | null;
  viewerIsBanned?: boolean;
  newMembers?: NewMemberItem[];
}) {
  const [filter, setFilter] = useState<FeedFilter>(initialFilter);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const { searchInput, setSearchInput, effectiveQuery, clearSearch } =
    useFeedSearch();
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

  const posts = useMemo(
    () => query.data?.pages.flatMap((page) => page.items) ?? [],
    [query.data]
  );

  const memberGroups = useMemo(
    () => groupNewMembersForFeed(newMembers),
    [newMembers]
  );

  const memberSlots = useMemo(() => {
    if (filter !== "all" || effectiveQuery !== "") {
      return new Map<number, NewMemberFeedGroup[]>();
    }
    return mapNewMemberGroupsToPostIndices(memberGroups, posts.length);
  }, [filter, effectiveQuery, memberGroups, posts.length]);

  return (
    <div className="flex flex-col gap-0 sm:gap-3">
      <div className="flex items-stretch border-b border-border bg-card sm:rounded-lg sm:border">
        <div
          role="group"
          aria-label="Filter posts by category"
          className="flex min-w-0 flex-1 items-stretch overflow-x-auto overflow-y-hidden px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:px-2"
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

        <div className="flex shrink-0 items-center border-l border-border/70 px-1 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileSearchOpen(true)}
            aria-label="Search posts"
            aria-expanded={mobileSearchOpen}
            className="relative inline-flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Search className="size-4" aria-hidden="true" />
            {effectiveQuery.length >= 2 && (
              <span
                className="absolute right-2.5 top-2.5 size-2 rounded-full bg-primary"
                aria-hidden="true"
              />
            )}
          </button>
        </div>
      </div>

      {effectiveQuery.length >= 2 && (
        <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-1 text-xs text-muted-foreground sm:rounded-lg sm:border lg:hidden">
          <span className="min-w-0 truncate">
            Results for{" "}
            <strong className="font-semibold text-foreground">
              &ldquo;{effectiveQuery}&rdquo;
            </strong>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearSearch}
            className="min-h-11 shrink-0 gap-1 px-2.5 text-xs"
          >
            <X className="size-3.5" aria-hidden="true" />
            <span>Clear</span>
          </Button>
        </div>
      )}

      <Dialog open={mobileSearchOpen} onOpenChange={setMobileSearchOpen}>
        <DialogContent className="flex flex-col gap-4 p-5 sm:max-w-md">
          <DialogHeader className="pr-10">
            <DialogTitle>Search community</DialogTitle>
            <DialogDescription>
              Find posts, jobs, announcements, and neighbors.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setMobileSearchOpen(false);
            }}
            className="flex flex-col gap-3"
          >
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                autoFocus
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search people, jobs, news..."
                aria-label="Search community feed"
                className="h-11 rounded-lg pl-9 pr-11 text-base sm:text-sm"
              />
              {searchInput.length > 0 && (
                <button
                  type="button"
                  onClick={clearSearch}
                  aria-label="Clear search"
                  className="absolute right-0 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              {searchInput.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={clearSearch}
                  className="min-h-11"
                >
                  Reset
                </Button>
              )}
              <Button type="submit" className="min-h-11 px-5">
                Show results
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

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
              {memberSlots.get(idx)?.map((group) => (
                <NewMemberFeedCard
                  key={group.key}
                  group={group}
                  viewerId={viewerId ?? null}
                  isBanned={viewerIsBanned}
                />
              ))}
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
