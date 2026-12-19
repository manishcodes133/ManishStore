"use client";

import { cn } from "@/lib/cn";
import { updateQuery } from "../../query";
import type { Category } from "../../types";
import { useCatalogNavigation } from "./catalog-navigation";

/**
 * One-tap category switcher above the grid. It is the quickest route on mobile, where the filter
 * panel sits behind a button. Counts are each category's full catalogue size, not the filtered count.
 */
export function CategoryChips({ categories }: { categories: Category[] }) {
  const { query, navigate } = useCatalogNavigation();
  const total = categories.reduce((sum, c) => sum + c.productCount, 0);
  const options = [{ slug: undefined, name: "All", productCount: total }, ...categories.filter((c) => c.productCount > 0)];

  return (
    <nav aria-label="Categories" className="-mx-5 mb-6 sm:mx-0">
      <ul className="flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
        {options.map((c) => {
          const active = query.category === c.slug;
          return (
            <li key={c.slug ?? "all"} className="shrink-0">
              <button
                type="button"
                aria-pressed={active}
                onClick={() => navigate(updateQuery(query, { category: c.slug }))}
                className={cn(
                  "inline-flex items-center gap-2 rounded-pill border px-3.5 py-1.5 text-sm font-medium transition-colors",
                  active ? "border-contrast bg-contrast text-on-contrast" : "border-line bg-surface text-ink hover:border-line-strong hover:bg-sunken",
                )}
              >
                {c.name}
                <span className={cn("text-xs tabular-nums", active ? "text-on-contrast/70" : "text-subtle")}>{c.productCount}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
