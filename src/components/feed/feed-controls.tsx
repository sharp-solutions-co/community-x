"use client";

import {
  Baby,
  Briefcase,
  Calendar,
  Heart,
  Newspaper,
  Search,
  X,
} from "lucide-react";
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useComposer } from "@/components/composer-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/user-avatar";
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

  return (
    <FeedSearchContext.Provider
      value={{ searchInput, setSearchInput, effectiveQuery, clearSearch }}
    >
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
        placeholder="Search posts, jobs, members"
        className="h-11 rounded-md border-border bg-card pl-9 pr-11 text-base sm:text-sm"
      />
      {searchInput.length > 0 && (
        <button
          type="button"
          onClick={clearSearch}
          aria-label="Clear search"
          className="absolute right-0 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
}: {
  user: { id: string; name: string; image: string | null } | null;
  canPublishOfficial: boolean;
  isBanned: boolean;
}) {
  const { openComposer } = useComposer();

  if (!user) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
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
      <div className="rounded-xl border border-destructive/30 bg-card px-4 py-3 text-sm text-muted-foreground">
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
      type: "job",
      label: "Job",
      icon: <Briefcase className="size-4" aria-hidden="true" />,
    },
    {
      type: "matrimonial",
      label: "Matrimonial",
      icon: <Heart className="size-4" aria-hidden="true" />,
    },
    ...(canPublishOfficial
      ? [
          {
            type: "news" as const,
            label: "News",
            icon: <Newspaper className="size-4" aria-hidden="true" />,
          },
          {
            type: "event" as const,
            label: "Event",
            icon: <Calendar className="size-4" aria-hidden="true" />,
          },
          {
            type: "newborn" as const,
            label: "Life event",
            icon: <Baby className="size-4" aria-hidden="true" />,
          },
        ]
      : []),
  ];

  return (
    <section
      aria-label="Create a post"
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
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
          onClick={() => openComposer("job")}
          className="flex min-h-11 flex-1 items-center rounded-full border border-border bg-muted px-4 text-left text-sm text-muted-foreground transition-colors hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          What&apos;s happening in your community?
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
        <div className="flex flex-wrap items-center gap-1">
          {quickTypes.map((item) => (
            <button
              key={item.type}
              type="button"
              onClick={() => openComposer(item.type)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <Button
          type="button"
          onClick={() => openComposer("job")}
          className="min-h-11 shrink-0 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
        >
          Publish
        </Button>
      </div>
    </section>
  );
}
