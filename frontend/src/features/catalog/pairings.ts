import "server-only";
import { getProducts } from "./api";
import type { Product } from "./types";

/**
 * Editorial "pairs well with" rules: for a product's category, the searches (category + words)
 * whose top in-stock result complements it. They are curated suggestions, not purchase history,
 * and the UI labels them that way.
 */
const PAIRINGS: Record<string, [category: string, q: string][]> = {
  computers: [["accessories", "usb-c hub"], ["accessories", "mouse"]],
  mobiles: [["accessories", "charger"], ["audio", "earbuds"]],
  audio: [["accessories", "power bank"], ["accessories", "cable"]],
  wearables: [["accessories", "charger"], ["audio", "earbuds"]],
  "tv-video": [["audio", "soundbar"], ["gaming", "console"]],
  tablets: [["accessories", "keyboard"], ["audio", "earbuds"]],
  cameras: [["accessories", "portable ssd"], ["accessories", "power bank"]],
  gaming: [["gaming", "controller"], ["gaming", "headset"]],
  accessories: [["accessories", "charger"], ["accessories", "cable"]],
};

export async function getPairings(product: Product, limit = 2): Promise<Product[]> {
  const rules = PAIRINGS[product.category.slug] ?? [];
  const results = await Promise.all(
    rules.map(([category, q]) => getProducts({ category, q, inStock: true, pageSize: 3 }).then((r) => r.items)),
  );
  const picked = new Map<number, Product>();
  for (const items of results) {
    const match = items.find((p) => p.id !== product.id && !picked.has(p.id));
    if (match) picked.set(match.id, match);
  }
  return [...picked.values()].slice(0, limit);
}
