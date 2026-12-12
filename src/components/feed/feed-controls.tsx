"use client";

import {
  Baby,
  Briefcase,
  Calendar,
  Heart,
  ImagePlus,
  Newspaper,
  Search,
  X,
} from "lucide-react";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useComposer } from "@/components/composer-provider";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/user-avatar";
import { feedSurface } from "@/lib/surface";
import { cn } from "@/lib/utils";
import type { PostType } from "@/modules/feed/schemas";

type FeedSearchContextValue = {
  searchInput: string;
  setSearchInput: (value: string) => void;
  effectiveQuery: string;
  clearSearch: () => void;
};

const FeedSearchContext = createContext<FeedSearchContextValue>({
  searchInput: "",
  setSearchInput: () => {},
  effectiveQuery: "",
  clearSearch: () => {},
});

export function FeedSearchProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const clearSearch = useCallback(() => {
    setSearchInput("");
    setDebouncedQuery("");
  }, []);

  const effectiveQuery = debouncedQuery.length >= 2 ? debouncedQuery : "";

  const value = useMemo(
    () => ({ searchInput, setSearchInput, effectiveQuery, clearSearch }),
    [searchInput, effectiveQuery, clearSearch]
  );

  return (
    <FeedSearchContext.Provider value={value}>
      {children}
    </FeedSearchContext.Provider>
  );
}

export function useFeedSearch() {
  return useContext(FeedSearchContext);
}

export function FeedSearchInput({ id = "feed-search" }: { id?: string }) {
  const { searchInput, setSearchInput, clearSearch } = useFeedSearch();

  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">
        Search posts, jobs, or members
      </label>
      <Search
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        id={id}
        type="search"
        value={searchInput}
        onChange={(e) => setSearchInput(e.target.value)}
        placeholder="Search people, jobs, news..."
        className="h-11 scroll-mt-20 rounded-full border-border bg-card pl-9 pr-11 text-base sm:text-sm"
      />
      {searchInput.length > 0 && (
        <button
          type="button"
          onClick={clearSearch}
          aria-label="Clear search"
          className="absolute right-0 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function FeedComposerCard({
  user,
  canPublishOfficial,
  isBanned,
  className,
}: {
  user: { id: string; name: string; image: string | null } | null;
  canPublishOfficial: boolean;
  isBanned: boolean;
  className?: string;
}) {
  const { openComposer } = useComposer();

  if (!user) {
    return (
      <div
        className={cn(
          feedSurface,
          "flex items-center justify-between gap-3 px-4 py-3 text-sm text-muted-foreground",
          className
        )}
      >
        <span>Sign in to post, comment, and message neighbors.</span>
        <Link
          href="/login"
          className={cn(
            buttonVariants({ variant: "default" }),
            "min-h-11 shrink-0 rounded-md px-4"
          )}
        >
          Sign in
        </Link>
      </div>
    );
  }

  if (isBanned) {
    return (
      <div
        className={cn(
          feedSurface,
          "border-destructive/30 px-4 py-3 text-sm text-muted-foreground",
          className
        )}
      >
        Your account is currently suspended from posting or messaging.
      </div>
    );
  }

  const quickTypes: Array<{
    type: PostType;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      type: "general",
      label: "Photo",
      icon: <ImagePlus className="size-4 text-primary" aria-hidden="true" />,
    },
    {
      type: "job",
      label: "Job",
      icon: <Briefcase className="size-4 text-primary" aria-hidden="true" />,
    },
    {
      type: "matrimonial",
      label: "Matrimonial",
      icon: <Heart className="size-4 text-primary" aria-hidden="true" />,
    },
    ...(canPublishOfficial
      ? [
          {
            type: "news" as const,
            label: "News",
            icon: <Newspaper className="size-4 text-primary" aria-hidden="true" />,
          },
          {
            type: "event" as const,
            label: "Event",
            icon: <Calendar className="size-4 text-primary" aria-hidden="true" />,
          },
          {
            type: "newborn" as const,
            label: "Life event",
            icon: <Baby className="size-4 text-primary" aria-hidden="true" />,
          },
        ]
      : []),
  ];

  return (
    <section
      aria-label="Start a post"
      className={cn(feedSurface, "flex flex-col gap-2.5 p-4", className)}
    >
      <div className="flex items-center gap-3">
        <UserAvatar
          userId={user.id}
          name={user.name}
          image={user.image}
          size="md"
        />
        <button
          type="button"
          onClick={() => openComposer("general")}
          className="flex min-h-11 flex-1 items-center rounded-full border border-border bg-background px-4 text-left text-sm text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Start a post, job, or family update...
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1 border-t border-border pt-2">
        {quickTypes.map((item) => (
          <button
            key={item.type}
            type="button"
            onClick={() => openComposer(item.type)}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
