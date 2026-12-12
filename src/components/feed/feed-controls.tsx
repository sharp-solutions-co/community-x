"use client";

import { Search, X } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";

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
