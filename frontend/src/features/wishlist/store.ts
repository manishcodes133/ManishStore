"use client";

import { createLocalStore } from "@/lib/local-store";

/** Guest wishlist (product snapshots). Merged into the account wishlist after sign-in in a later phase. */
export interface WishlistItem {
  productId: number;
  slug: string;
  name: string;
  brand: string;
  image: string;
  price: number;
}

function isWishlist(value: unknown): value is WishlistItem[] {
  return Array.isArray(value) && value.every((i) => i && typeof i === "object" && typeof i.productId === "number");
}

const EMPTY: WishlistItem[] = [];
const store = createLocalStore<WishlistItem[]>("ms.wishlist.v1", EMPTY, isWishlist);

export const wishlistActions = {
  /** Returns true when the item is now saved, false when it was removed. */
  toggle(item: WishlistItem): boolean {
    const saved = store.getState().some((i) => i.productId === item.productId);
    store.set((items) => (saved ? items.filter((i) => i.productId !== item.productId) : [...items, item]));
    return !saved;
  },
  remove(productId: number) {
    store.set((items) => items.filter((i) => i.productId !== productId));
  },
};

export const useWishlist = () => store.useStore((items) => items);
export const useIsWishlisted = (productId: number) => store.useStore((items) => items.some((i) => i.productId === productId));
export const useWishlistCount = () => store.useStore((items) => items.length);
