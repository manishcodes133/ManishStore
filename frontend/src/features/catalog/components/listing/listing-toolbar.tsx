"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { useCallback, useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { useDismissable } from "@/lib/use-dismissable";
import { PAGE_SIZE_OPTIONS, DEFAULT_PAGE_SIZE, SORT_OPTIONS, updateQuery } from "../../query";
import type { Category, ProductFacets, ProductSort } from "../../types";
import { useCatalogNavigation } from "./catalog-navigation";
import { FilterPanel } from "./filter-panel";

function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 cursor-pointer appearance-none rounded-pill border border-line-strong bg-surface pr-9 pl-4 text-sm font-medium outline-none transition-colors hover:border-ink focus-visible:border-ink"
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 size-4 text-subtle" aria-hidden />
    </label>
  );
}

function PageSizeSelect() {
  const { query, navigate } = useCatalogNavigation();
  return (
    <Select label="Products per page" value={String(query.pageSize ?? DEFAULT_PAGE_SIZE)} onChange={(v) => navigate(updateQuery(query, { pageSize: Number(v) }))}>
      {PAGE_SIZE_OPTIONS.map((n) => (
        <option key={n} value={n}>{n} per page</option>
      ))}
    </Select>
  );
}

interface ListingToolbarProps {
  total: number;
  facets: ProductFacets;
  categories: Category[];
  activeFilterCount: number;
}

export function ListingToolbar({ total, facets, categories, activeFilterCount }: ListingToolbarProps) {
  const { query, navigate, pending } = useCatalogNavigation();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useDismissable(open, close);

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted" aria-live="polite">
          <span className="font-semibold text-ink tabular-nums">{total}</span> {total === 1 ? "product" : "products"}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" className="h-10 lg:hidden" onClick={() => setOpen(true)} aria-haspopup="dialog">
            <SlidersHorizontal className="size-4" aria-hidden />
            Filters
            {activeFilterCount > 0 && <span className="rounded-pill bg-contrast px-1.5 text-xs text-on-contrast tabular-nums">{activeFilterCount}</span>}
          </Button>
          <Select label="Sort by" value={query.sort ?? "featured"} onChange={(v) => navigate(updateQuery(query, { sort: v as ProductSort }))}>
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
          {/* On phones, page size lives in the filter sheet to keep this row to one line. */}
          <div className="hidden sm:block">
            <PageSizeSelect />
          </div>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
            <motion.div className="absolute inset-0 bg-scrim" onClick={close} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 38 }}
              className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col rounded-t-[1.5rem] bg-surface"
            >
              <div className="flex items-center justify-between border-b border-line px-5 py-4">
                <h2 className="font-display text-lg font-semibold">Filters</h2>
                <IconButton label="Close filters" onClick={close}>
                  <X className="size-5" aria-hidden />
                </IconButton>
              </div>
              <div className="flex-1 overflow-y-auto px-5 py-6">
                <FilterPanel facets={facets} categories={categories} />
                <div className="flex items-center justify-between gap-4 border-t border-line pt-6 sm:hidden">
                  <span className="text-sm font-semibold">Products per page</span>
                  <PageSizeSelect />
                </div>
              </div>
              <div className="border-t border-line p-4">
                <Button className="w-full" size="lg" onClick={close} disabled={pending}>
                  {pending ? "Updating…" : `Show ${total} ${total === 1 ? "product" : "products"}`}
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
