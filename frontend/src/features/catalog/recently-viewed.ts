"use client";

import { createLocalStore } from "@/lib/local-store";

/** Slugs of recently viewed products, newest first. Product data is always fetched fresh. */
const MAX = 12;
const isSlugList = (v: unknown): v is string[] => Array.isArray(v) && v.every((s) => typeof s === "string");
const EMPTY: string[] = [];
const store = createLocalStore<string[]>("ms.recently-viewed.v1", EMPTY, isSlugList);

export const recentlyViewed = {
  record(slug: string) {
    store.set((slugs) => [slug, ...slugs.filter((s) => s !== slug)].slice(0, MAX));
  },
  clear() {
    store.set(() => EMPTY);
  },
};

export const useRecentlyViewed = () => store.useStore((slugs) => slugs);
