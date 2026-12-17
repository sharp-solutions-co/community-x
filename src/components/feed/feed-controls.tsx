"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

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
