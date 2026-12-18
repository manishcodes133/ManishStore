"use client";

import Image from "next/image";
import Link from "next/link";
import { Check, ImageOff, Package, Pencil, Plus, X } from "lucide-react";
import { Suspense, useState } from "react";
import { useToast } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { isApiError } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/format";
import { adminApi, type AdminProductSummary, type ProductListQuery } from "./api";
import { Pager, PageHeader, Panel, SearchBox, SelectField, SkeletonRows, Switch, TableScroll, rowClasses, tableClasses, tdClasses, thClasses, useListParams } from "./ui";
import { useAdminQuery } from "./use-admin-query";

const STATUSES = ["all", "active", "archived"] as const;
const STOCKS = ["all", "low", "out"] as const;
const SORTS = [
  ["updated", "Recently updated"],
  ["name", "Name A–Z"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
  ["stock", "Stock: lowest first"],
] as const;

const oneOf = <T extends string>(allowed: readonly T[], value: string, fallback: T): T => (allowed.includes(value as T) ? (value as T) : fallback);

export function ProductsView() {
  return (
    <>
      <PageHeader
        title="Products"
        description="Everything in the catalogue, including archived products that customers can't see."
        actions={
          <ButtonLink href="/admin/products/new" size="sm">
            <Plus className="size-4" aria-hidden /> Add product
          </ButtonLink>
        }
      />
      <Suspense fallback={<SkeletonRows />}>
        <ProductsTable />
      </Suspense>
    </>
  );
}

function ProductsTable() {
  const toast = useToast();
  const { values, page, set, key } = useListParams(["q", "category", "status", "stock", "sort"] as const);
  const categories = useAdminQuery(() => adminApi.categories(), "categories");

  const query: ProductListQuery = {
    q: values.q || undefined,
    category: values.category || undefined,
    status: oneOf(STATUSES, values.status, "all"),
    stock: oneOf(STOCKS, values.stock, "all"),
    sort: oneOf(SORTS.map(([v]) => v), values.sort, "updated"),
    page,
  };
  const { data, loading, refreshing, error, reload, setData } = useAdminQuery(() => adminApi.products(query), key);
  const filtered = Boolean(values.q || values.category || values.status || values.stock);

  function replaceRow(row: AdminProductSummary) {
    setData((cur) => cur && { ...cur, items: cur.items.map((p) => (p.id === row.id ? row : p)) });
  }

  async function patch(product: AdminProductSummary, body: Parameters<typeof adminApi.patchProduct>[1], message: string) {
    try {
      replaceRow(await adminApi.patchProduct(product.id, body));
      toast({ tone: "success", title: message, description: product.name });
      return true;
    } catch (e) {
      toast({ tone: "error", title: "Couldn't save the change", description: isApiError(e) ? e.message : "Please try again." });
      return false;
    }
  }

  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-3 p-4">
        <SearchBox value={values.q} onChange={(q) => set({ q })} placeholder="Search name, SKU or brand" label="Search products" />
        <SelectField label="Category" value={values.category} onChange={(e) => set({ category: e.target.value })} className="w-44">
          <option value="">All categories</option>
          {categories.data?.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </SelectField>
        <SelectField label="Visibility" value={query.status} onChange={(e) => set({ status: e.target.value === "all" ? undefined : e.target.value })} className="w-40">
          <option value="all">All products</option>
          <option value="active">Visible in store</option>
          <option value="archived">Archived</option>
        </SelectField>
        <SelectField label="Stock" value={query.stock} onChange={(e) => set({ stock: e.target.value === "all" ? undefined : e.target.value })} className="w-40">
          <option value="all">Any stock</option>
          <option value="low">Low stock</option>
          <option value="out">Out of stock</option>
        </SelectField>
        <SelectField label="Sort by" value={query.sort} onChange={(e) => set({ sort: e.target.value === "updated" ? undefined : e.target.value })} className="w-48">
          {SORTS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
      </div>

      {loading && <SkeletonRows />}
      {error && !data && <ErrorState className="m-5" title="Products couldn't load" message={error} onRetry={reload} />}
      {data && data.items.length === 0 && (
        <EmptyState
          icon={Package}
          title={filtered ? "No products match these filters" : "No products yet"}
          description={filtered ? "Try a different search or clear a filter." : "Add your first product to start selling."}
          className="m-5"
          action={
            filtered ? (
              <ButtonLink href="/admin/products" variant="secondary" size="sm">
                Clear filters
              </ButtonLink>
            ) : (
              <ButtonLink href="/admin/products/new" size="sm">
                Add product
              </ButtonLink>
            )
          }
        />
      )}
      {data && data.items.length > 0 && (
        <>
          <TableScroll busy={refreshing}>
            <table className={tableClasses}>
              <caption className="sr-only">Products</caption>
              <thead>
                <tr>
                  <th scope="col" className={thClasses}>Product</th>
                  <th scope="col" className={thClasses}>Price</th>
                  <th scope="col" className={thClasses}>Stock</th>
                  <th scope="col" className={thClasses}>Visible</th>
                  <th scope="col" className={thClasses}>Featured</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((p) => (
                  <tr key={p.id} className={cn(rowClasses, !p.isActive && "bg-sunken/40")}>
                    <td className={tdClasses}>
                      <Link href={`/admin/products/${p.id}`} className="flex items-center gap-3 hover:underline">
                        <Thumb src={p.image} />
                        <span className="min-w-0">
                          <span className="block max-w-72 truncate font-medium">{p.name}</span>
                          <span className="block text-xs text-muted">
                            {p.sku} · {p.brand} · {p.category.name}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className={cn(tdClasses, "tabular-nums")}>
                      {formatPrice(p.price)}
                      {p.compareAtPrice && <span className="ml-2 text-xs text-subtle line-through">{formatPrice(p.compareAtPrice)}</span>}
                    </td>
                    <td className={tdClasses}>
                      <StockCell product={p} onSave={(quantity) => patch(p, { quantity }, "Stock updated")} />
                    </td>
                    <td className={tdClasses}>
                      <Switch checked={p.isActive} label={p.isActive ? `Archive ${p.name}` : `Show ${p.name} in the store`} onChange={(isActive) => patch(p, { isActive }, isActive ? "Product is visible" : "Product archived")} />
                    </td>
                    <td className={tdClasses}>
                      <Switch checked={p.isFeatured} label={p.isFeatured ? `Unfeature ${p.name}` : `Feature ${p.name}`} onChange={(isFeatured) => patch(p, { isFeatured }, isFeatured ? "Product featured" : "Product unfeatured")} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
          <Pager page={data.page} totalPages={data.totalPages} total={data.total} pageSize={data.pageSize} onPage={(p) => set({ page: p })} />
        </>
      )}
    </Panel>
  );
}

function Thumb({ src }: { src: string | null }) {
  return (
    <span className="relative inline-flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-canvas">
      {src ? <Image src={src} alt="" fill sizes="44px" className="object-contain p-1" /> : <ImageOff className="size-4 text-subtle" aria-hidden />}
    </span>
  );
}

/** Shows what can be sold now; the pencil edits the units on hand. */
function StockCell({ product, onSave }: { product: AdminProductSummary; onSave: (quantity: number) => Promise<boolean> }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { available, reserved, quantity } = product;

  async function save() {
    const value = Number(draft);
    if (draft === null || draft.trim() === "" || !Number.isInteger(value) || value < 0) return;
    setSaving(true);
    const ok = value === quantity || (await onSave(value));
    setSaving(false);
    if (ok) setDraft(null);
  }

  if (draft !== null) {
    const value = Number(draft);
    const invalid = draft.trim() === "" || !Number.isInteger(value) || value < 0 || value > 1_000_000;
    return (
      <form
        className="flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        onKeyDown={(e) => e.key === "Escape" && setDraft(null)}
      >
        <input
          autoFocus
          inputMode="numeric"
          aria-label={`Units on hand for ${product.name}`}
          aria-invalid={invalid || undefined}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="h-9 w-20 rounded-lg border border-line-strong bg-surface px-2 text-sm tabular-nums outline-none focus:border-ink aria-invalid:border-danger"
        />
        <button type="submit" disabled={invalid || saving} aria-label="Save stock" className="inline-flex size-8 items-center justify-center rounded-pill hover:bg-sunken disabled:opacity-40">
          <Check className="size-4" aria-hidden />
        </button>
        <button type="button" onClick={() => setDraft(null)} aria-label="Cancel" className="inline-flex size-8 items-center justify-center rounded-pill hover:bg-sunken">
          <X className="size-4" aria-hidden />
        </button>
      </form>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <div>
        {available === 0 ? <Badge tone="danger">Out of stock</Badge> : available <= 10 ? <Badge tone="warning">{available} left</Badge> : <span className="tabular-nums">{available}</span>}
        {reserved > 0 && <p className="mt-0.5 text-xs text-muted">{reserved} held by unpaid orders</p>}
      </div>
      <button type="button" onClick={() => setDraft(String(quantity))} aria-label={`Edit stock for ${product.name} (${quantity} on hand)`} title="Edit units on hand" className="inline-flex size-8 items-center justify-center rounded-pill text-muted hover:bg-sunken hover:text-ink">
        <Pencil className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
