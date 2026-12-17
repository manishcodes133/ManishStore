"use client";

import { createLocalStore } from "@/lib/local-store";

/** Recent search terms kept on this device only. */
const MAX = 6;
const isTerms = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === "string");
const EMPTY: string[] = [];
const store = createLocalStore<string[]>("ms.search-history.v1", EMPTY, isTerms);

export const searchHistory = {
  add(term: string) {
    const clean = term.trim().slice(0, 100);
    if (!clean) return;
    store.set((terms) => [clean, ...terms.filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, MAX));
  },
  remove(term: string) {
    store.set((terms) => terms.filter((t) => t !== term));
  },
  clear() {
    store.set(() => EMPTY);
  },
};

export const useSearchHistory = () => store.useStore((terms) => terms);
