"use client";

import { useEffect, useState } from "react";

import type { FoodListItem, SearchResult } from "@/server/services/foods";

const cache = new Map<string, SearchResult>();
const DEBOUNCE_MS = 200;

export interface FoodSearch {
  /** Results for the current query; the previous ones stay while the next request runs. */
  items: FoodListItem[];
  status: "idle" | "loading" | "error" | "done";
  retry: () => void;
}

/** Debounced food search shared by the log screen and the text entry review. */
export function useFoodSearch(query: string): FoodSearch {
  const q = query.trim();
  const [last, setLast] = useState<SearchResult | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!q || cache.has(q)) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/foods/search?q=${encodeURIComponent(q)}`, { signal: abort.signal });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as SearchResult;
        cache.set(q, data);
        setLast(data);
        setFailed(null);
      } catch {
        if (!abort.signal.aborted) setFailed(q);
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [q, attempt]);

  const hit = q ? cache.get(q) : undefined;
  const status = !q ? "idle" : hit ? "done" : failed === q ? "error" : "loading";
  return {
    items: (hit ?? (q ? last : null))?.items ?? [],
    status,
    retry: () => {
      setFailed(null);
      setAttempt((n) => n + 1);
    },
  };
}
