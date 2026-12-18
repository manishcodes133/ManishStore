import Link from "next/link";
import { X } from "lucide-react";
import { formatPrice } from "@/lib/format";
import { productsHref, updateQuery } from "../../query";
import type { Category, ProductQuery } from "../../types";

/** Removable chips for every applied filter. Plain links, so they work before JavaScript loads. */
export function ActiveFilters({ query, categories }: { query: ProductQuery; categories: Category[] }) {
  const chips: { label: string; href: string }[] = [];

  if (query.q) chips.push({ label: `“${query.q}”`, href: productsHref(updateQuery(query, { q: undefined })) });
  if (query.category) {
    const name = categories.find((c) => c.slug === query.category)?.name ?? query.category;
    chips.push({ label: name, href: productsHref(updateQuery(query, { category: undefined })) });
  }
  for (const brand of query.brands ?? []) {
    const rest = query.brands!.filter((b) => b !== brand);
    chips.push({ label: brand, href: productsHref(updateQuery(query, { brands: rest.length ? rest : undefined })) });
  }
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const label =
      query.minPrice !== undefined && query.maxPrice !== undefined
        ? `${formatPrice(query.minPrice)} – ${formatPrice(query.maxPrice)}`
        : query.minPrice !== undefined
          ? `From ${formatPrice(query.minPrice)}`
          : `Up to ${formatPrice(query.maxPrice!)}`;
    chips.push({ label, href: productsHref(updateQuery(query, { minPrice: undefined, maxPrice: undefined })) });
  }
  if (query.inStock) chips.push({ label: "In stock", href: productsHref(updateQuery(query, { inStock: undefined })) });
  if (query.onSale) chips.push({ label: "On sale", href: productsHref(updateQuery(query, { onSale: undefined })) });

  if (chips.length === 0) return null;

  // "Clear all" keeps presentation choices (sort, page size) and drops every filter.
  const clearHref = productsHref({ sort: query.sort, pageSize: query.pageSize });

  return (
    <div className="mb-6 flex flex-wrap items-center gap-2" role="group" aria-label="Active filters">
      {chips.map((chip) => (
        <Link
          key={chip.label}
          href={chip.href}
          scroll={false}
          aria-label={`Remove filter: ${chip.label}`}
          className="group inline-flex h-8 items-center gap-1.5 rounded-pill bg-contrast pr-2 pl-3.5 text-xs font-medium text-on-contrast transition-colors hover:bg-contrast-hover"
        >
          {chip.label}
          <X className="size-3.5 opacity-60 group-hover:opacity-100" aria-hidden />
        </Link>
      ))}
      <Link href={clearHref} scroll={false} className="ml-1 text-xs font-medium text-muted underline-offset-4 hover:text-ink hover:underline">
        Clear all
      </Link>
    </div>
  );
}

export function activeFilterCount(query: ProductQuery): number {
  return (
    (query.category ? 1 : 0) +
    (query.brands?.length ?? 0) +
    (query.minPrice !== undefined || query.maxPrice !== undefined ? 1 : 0) +
    (query.inStock ? 1 : 0) +
    (query.onSale ? 1 : 0)
  );
}
