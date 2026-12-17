const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/** Formats a rupee amount, e.g. 84999 → "₹84,999". Display only; totals are computed server-side. */
export function formatPrice(amount: number): string {
  return inr.format(amount);
}

/** Whole-number discount percentage, or null when there is no genuine markdown. */
export function discountPercent(price: number, compareAtPrice: number | null): number | null {
  if (!compareAtPrice || compareAtPrice <= price) return null;
  return Math.round(((compareAtPrice - price) / compareAtPrice) * 100);
}
