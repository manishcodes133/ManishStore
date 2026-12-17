"use client";

import { createLocalStore } from "@/lib/local-store";

/**
 * Guest cart kept in the browser. It stores a display snapshot only:
 * prices here are never used for payment. The backend re-prices every line at checkout.
 */
export interface CartLine {
  productId: number;
  slug: string;
  name: string;
  brand: string;
  image: string;
  unitPrice: number;
  maxQuantity: number;
  quantity: number;
}

/** Per-line cap regardless of stock, to limit bulk buying. The backend enforces the same rule. */
export const MAX_PER_LINE = 10;

function isCart(value: unknown): value is CartLine[] {
  return (
    Array.isArray(value) &&
    value.every(
      (l) => l && typeof l === "object" && typeof l.productId === "number" && typeof l.quantity === "number" && l.quantity > 0,
    )
  );
}

const EMPTY: CartLine[] = [];
const store = createLocalStore<CartLine[]>("ms.cart.v1", EMPTY, isCart);

/** Most units of a product one cart line may hold. */
export const lineLimit = (stock: number) => Math.max(0, Math.min(stock, MAX_PER_LINE));

export type AddResult =
  | { status: "added"; added: number; quantity: number }
  | { status: "capped"; added: number; quantity: number; limit: number }
  | { status: "limit_reached"; quantity: number; limit: number }
  | { status: "out_of_stock" };

export const cartActions = {
  /** Adds up to `quantity` units, never exceeding stock or MAX_PER_LINE. Reports what actually happened. */
  add(line: Omit<CartLine, "quantity">, quantity = 1): AddResult {
    const limit = lineLimit(line.maxQuantity);
    if (limit === 0) return { status: "out_of_stock" };

    const current = store.getState().find((l) => l.productId === line.productId)?.quantity ?? 0;
    const target = Math.min(current + Math.max(1, Math.floor(quantity)), limit);
    const added = target - current;
    if (added <= 0) return { status: "limit_reached", quantity: current, limit };

    store.set((lines) =>
      lines.some((l) => l.productId === line.productId)
        ? lines.map((l) => (l.productId === line.productId ? { ...l, ...line, quantity: target } : l))
        : [...lines, { ...line, quantity: target }],
    );
    return added < quantity ? { status: "capped", added, quantity: target, limit } : { status: "added", added, quantity: target };
  },
  setQuantity(productId: number, quantity: number) {
    store.set((lines) =>
      lines.map((l) => (l.productId === productId ? { ...l, quantity: Math.max(1, Math.min(Math.floor(quantity), lineLimit(l.maxQuantity))) } : l)),
    );
  },
  remove(productId: number) {
    store.set((lines) => lines.filter((l) => l.productId !== productId));
  },
  clear() {
    store.set(() => EMPTY);
  },
};

/** Opens the cart drawer from anywhere (the navbar owns the drawer). */
export const CART_OPEN_EVENT = "ms:open-cart";
export function openCart() {
  window.dispatchEvent(new Event(CART_OPEN_EVENT));
}

export const useCartQuantity = (productId: number) =>
  store.useStore((lines) => lines.find((l) => l.productId === productId)?.quantity ?? 0);
export const useCartLines = () => store.useStore((lines) => lines);
export const useCartCount = () => store.useStore((lines) => lines.reduce((sum, l) => sum + l.quantity, 0));
/** Indicative subtotal for display. The authoritative amount comes from the backend. */
export const useCartSubtotal = () => store.useStore((lines) => lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0));
