"use client";

import { useSyncExternalStore } from "react";
import { onUserChange } from "@/features/auth/session";
import { storeApi } from "@/lib/api/store-api";
import { isApiError } from "@/lib/api/errors";

/**
 * The cart lives on the server (per account, or per guest via an httpOnly cookie). This store mirrors
 * the last response; every price and limit in it comes from the backend, which re-prices at checkout.
 */
export interface CartLine {
  productId: number;
  slug: string;
  name: string;
  brand: string;
  image: string | null;
  unitPrice: number;
  compareAtPrice: number | null;
  quantity: number;
  lineTotal: number;
  /** Most units this line may hold right now (stock, capped per line). 0 means it can't be bought. */
  maxQuantity: number;
  /** The line can't be bought as it is: reduce or remove it before checkout. */
  hasIssue: boolean;
}

export interface Cart {
  items: CartLine[];
  itemCount: number;
  subtotal: number;
  currency: string;
  maxQuantityPerLine: number;
}

/** Per-line cap regardless of stock, to limit bulk buying. The backend enforces the same rule. */
export const MAX_PER_LINE = 10;

/** Most units of a product one cart line may hold. */
export const lineLimit = (stock: number) => Math.max(0, Math.min(stock, MAX_PER_LINE));

export type AddResult =
  | { status: "added"; added: number; quantity: number }
  | { status: "capped"; added: number; quantity: number; limit: number }
  | { status: "limit_reached"; quantity: number; limit: number }
  | { status: "out_of_stock" }
  | { status: "error"; message: string };

type Status = "idle" | "loading" | "ready" | "error";

interface State {
  status: Status;
  cart: Cart;
}

const EMPTY: Cart = { items: [], itemCount: 0, subtotal: 0, currency: "INR", maxQuantityPerLine: MAX_PER_LINE };
let state: State = { status: "idle", cart: EMPTY };
const listeners = new Set<() => void>();

function setState(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

// Mutations run one after another, so quick taps on + and − arrive in order.
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

async function apply(request: Promise<Cart>): Promise<Cart> {
  const cart = await request;
  setState({ status: "ready", cart });
  return cart;
}

/** Guest carts from before carts moved to the server (Phase 2–4) lived in localStorage under this key. */
const LEGACY_KEY = "ms.cart.v1";

async function importLegacyCart() {
  let lines: { productId?: unknown; quantity?: unknown }[] = [];
  try {
    lines = JSON.parse(window.localStorage.getItem(LEGACY_KEY) ?? "[]");
    window.localStorage.removeItem(LEGACY_KEY);
  } catch {
    return;
  }
  for (const line of Array.isArray(lines) ? lines : []) {
    if (typeof line?.productId === "number" && typeof line.quantity === "number" && line.quantity > 0) {
      await storeApi<Cart>("/cart/items", { method: "POST", body: { productId: line.productId, quantity: line.quantity } }).catch(() => undefined);
    }
  }
}

export const cartActions = {
  /** Loads the cart from the server. Safe to call repeatedly. */
  load() {
    return enqueue(async () => {
      if (state.status === "idle") setState({ status: "loading" });
      try {
        await importLegacyCart();
        return await apply(storeApi<Cart>("/cart"));
      } catch {
        setState({ status: "error" });
        return state.cart;
      }
    });
  },

  /** Adds up to `quantity` units; the server caps at stock and MAX_PER_LINE. Reports what actually happened. */
  add(productId: number, quantity = 1): Promise<AddResult> {
    return enqueue(async () => {
      const before = state.cart.items.find((l) => l.productId === productId)?.quantity ?? 0;
      try {
        const cart = await apply(storeApi<Cart>("/cart/items", { method: "POST", body: { productId, quantity } }));
        const line = cart.items.find((l) => l.productId === productId);
        const after = line?.quantity ?? 0;
        const added = after - before;
        const limit = line?.maxQuantity ?? 0;
        if (added <= 0) return { status: "limit_reached", quantity: after, limit } as const;
        if (added < quantity) return { status: "capped", added, quantity: after, limit } as const;
        return { status: "added", added, quantity: after } as const;
      } catch (error) {
        if (isApiError(error) && (error.code === "out_of_stock" || error.code === "product_not_found")) return { status: "out_of_stock" } as const;
        return { status: "error", message: isApiError(error) ? error.message : "Couldn't update your cart." } as const;
      }
    });
  },

  setQuantity(productId: number, quantity: number) {
    return enqueue(() => apply(storeApi<Cart>(`/cart/items/${productId}`, { method: "PUT", body: { quantity } })));
  },

  remove(productId: number) {
    return enqueue(() => apply(storeApi<Cart>(`/cart/items/${productId}`, { method: "DELETE" })));
  },

  /** After checkout the server has already emptied the cart; this just shows it. */
  reset() {
    setState({ status: "ready", cart: EMPTY });
  },
};

// A sign-in merges the guest cart into the account on the server; a sign-out switches back to the guest cart.
onUserChange(() => {
  if (state.status !== "idle") void cartActions.load();
});

/** Opens the cart drawer from anywhere (the navbar owns the drawer). */
export const CART_OPEN_EVENT = "ms:open-cart";
export function openCart() {
  window.dispatchEvent(new Event(CART_OPEN_EVENT));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const SERVER: State = { status: "idle", cart: EMPTY };

function useCartState<S>(selector: (s: State) => S): S {
  return useSyncExternalStore(subscribe, () => selector(state), () => selector(SERVER));
}

export const useCart = () => useCartState((s) => s.cart);
export const useCartStatus = () => useCartState((s) => s.status);
export const useCartLines = () => useCartState((s) => s.cart.items);
export const useCartCount = () => useCartState((s) => s.cart.itemCount);
/** Subtotal at current prices, from the server. Discounts and delivery are added at checkout. */
export const useCartSubtotal = () => useCartState((s) => s.cart.subtotal);
export const useCartQuantity = (productId: number) =>
  useCartState((s) => s.cart.items.find((l) => l.productId === productId)?.quantity ?? 0);
