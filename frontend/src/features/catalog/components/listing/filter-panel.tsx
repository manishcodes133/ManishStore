"use client";

import { Check } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/format";
import { updateQuery } from "../../query";
import type { Category, ProductFacets } from "../../types";
import { useCatalogNavigation } from "./catalog-navigation";

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="border-b border-line py-6 first:pt-0 last:border-b-0">
      <h3 id={id} className="mb-4 text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function CheckRow({ checked, onChange, label, count, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; count?: number; disabled?: boolean }) {
  return (
    <label className={cn("group flex cursor-pointer items-center gap-3 py-1.5 text-sm", disabled && "cursor-not-allowed opacity-50")}>
      <input type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden
        className="inline-flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border border-line-strong bg-surface transition-colors group-hover:border-ink peer-checked:border-ink peer-checked:bg-contrast peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-signal"
      >
        <Check className={cn("size-3 text-on-contrast", !checked && "invisible")} strokeWidth={3} />
      </span>
      <span className="flex-1">{label}</span>
      {count !== undefined && <span className="text-xs text-subtle tabular-nums">{count}</span>}
    </label>
  );
}

function PriceFilter() {
  const { query, navigate } = useCatalogNavigation();
  const [min, setMin] = useState(query.minPrice?.toString() ?? "");
  const [max, setMax] = useState(query.maxPrice?.toString() ?? "");
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  function submit(event: FormEvent) {
    event.preventDefault();
    const parse = (v: string) => (v.trim() === "" ? undefined : Number(v));
    const minPrice = parse(min);
    const maxPrice = parse(max);
    if ([minPrice, maxPrice].some((v) => v !== undefined && (!Number.isFinite(v) || v < 0))) {
      setError("Enter prices as positive numbers.");
      return;
    }
    if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
      setError("Minimum price can't be higher than maximum.");
      return;
    }
    setError(null);
    navigate(updateQuery(query, { minPrice, maxPrice }));
  }

  const input = "h-10 w-full rounded-xl border border-line-strong bg-surface pr-3 pl-7 text-sm tabular-nums outline-none transition-colors focus:border-ink aria-invalid:border-danger";

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <div className="flex items-center gap-2">
        {([["Minimum price", min, setMin, "Min"], ["Maximum price", max, setMax, "Max"]] as const).map(([label, value, set, placeholder], i) => (
          <div key={label} className="contents">
            {i === 1 && <span className="text-subtle" aria-hidden>–</span>}
            <label className="relative flex-1">
              <span className="sr-only">{label} in rupees</span>
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-subtle" aria-hidden>₹</span>
              <input
                inputMode="numeric"
                value={value}
                onChange={(e) => set(e.target.value.replace(/[^\d]/g, "").slice(0, 9))}
                placeholder={placeholder}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? errorId : undefined}
                className={input}
              />
            </label>
          </div>
        ))}
      </div>
      {error && <p id={errorId} role="alert" className="text-xs text-danger">{error}</p>}
      <Button type="submit" variant="secondary" size="sm" className="w-full">Apply price</Button>
    </form>
  );
}

interface FilterPanelProps {
  facets: ProductFacets;
  categories: Category[];
}

export function FilterPanel({ facets, categories }: FilterPanelProps) {
  const { query, navigate } = useCatalogNavigation();
  const selectedBrands = new Set((query.brands ?? []).map((b) => b.toLowerCase()));

  function toggleBrand(brand: string, on: boolean) {
    const next = on ? [...(query.brands ?? []), brand] : (query.brands ?? []).filter((b) => b.toLowerCase() !== brand.toLowerCase());
    navigate(updateQuery(query, { brands: next.length ? next : undefined }));
  }

  return (
    <div>
      <FilterGroup title="Category">
        <ul className="space-y-0.5">
          {[{ slug: undefined, name: "All categories" }, ...categories].map((c) => {
            const active = query.category === c.slug;
            return (
              <li key={c.slug ?? "all"}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => navigate(updateQuery(query, { category: c.slug }))}
                  className={cn(
                    "w-full rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors",
                    active ? "bg-contrast font-medium text-on-contrast" : "text-muted hover:bg-sunken hover:text-ink",
                  )}
                >
                  {c.name}
                </button>
              </li>
            );
          })}
        </ul>
      </FilterGroup>

      <FilterGroup title="Brand">
        {facets.brands.length === 0 ? (
          <p className="text-sm text-subtle">No brands in this selection.</p>
        ) : (
          facets.brands.map((b) => (
            <CheckRow key={b.value} label={b.label} count={b.count} checked={selectedBrands.has(b.value.toLowerCase())} onChange={(on) => toggleBrand(b.value, on)} />
          ))
        )}
      </FilterGroup>

      <FilterGroup title="Price">
        {facets.priceRange && (
          <p className="mb-3 text-xs text-subtle">
            Range in this selection: {formatPrice(facets.priceRange.min)} – {formatPrice(facets.priceRange.max)}
          </p>
        )}
        {/* Remount when the URL's price changes, so the inputs always reflect the applied filter. */}
        <PriceFilter key={`${query.minPrice ?? ""}-${query.maxPrice ?? ""}`} />
      </FilterGroup>

      <FilterGroup title="Availability">
        <CheckRow label="In stock only" count={facets.inStockCount} checked={Boolean(query.inStock)} onChange={(on) => navigate(updateQuery(query, { inStock: on || undefined }))} />
        <CheckRow label="On sale" count={facets.onSaleCount} checked={Boolean(query.onSale)} onChange={(on) => navigate(updateQuery(query, { onSale: on || undefined }))} />
      </FilterGroup>
    </div>
  );
}
