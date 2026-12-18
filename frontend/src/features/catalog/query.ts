/**
 * Catalogue query logic shared by the listing page, the URL, the fixture source and the
 * HTTP source. Pure functions only (no React, no I/O), so the same rules apply everywhere.
 * The FastAPI backend implements the same parameters server-side.
 */
import { searchTerms } from "@/lib/search-text";
import type { FacetOption, Product, ProductFacets, ProductQuery, ProductSort } from "./types";

export const PAGE_SIZE_OPTIONS = [4, 8, 12, 24, 48] as const;
export const DEFAULT_PAGE_SIZE = 12;
export const MAX_QUERY_LENGTH = 100;

export const SORT_OPTIONS: { value: ProductSort; label: string }[] = [
  { value: "featured", label: "Recommended" },
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "name_asc", label: "Name: A to Z" },
];

const SORTS = new Set<ProductSort>([...SORT_OPTIONS.map((o) => o.value), "best_selling"]);

type RawParams = Record<string, string | string[] | undefined> | URLSearchParams;

function all(params: RawParams, key: string): string[] {
  if (params instanceof URLSearchParams) return params.getAll(key);
  const value = params[key];
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

const first = (params: RawParams, key: string) => all(params, key)[0];
const flag = (params: RawParams, key: string) => first(params, key) === "1" || first(params, key) === "true" || undefined;

function positiveInt(value: string | undefined): number | undefined {
  if (!value || !/^\d{1,9}$/.test(value)) return undefined;
  const n = Number(value);
  return n > 0 ? n : undefined;
}

function price(value: string | undefined): number | undefined {
  if (!value || !/^\d{1,9}(\.\d{1,2})?$/.test(value)) return undefined;
  return Number(value);
}

/** Parses untrusted URL parameters into a valid query. Invalid values are dropped, never thrown. */
export function parseProductQuery(params: RawParams): ProductQuery {
  const q = first(params, "q")?.trim().slice(0, MAX_QUERY_LENGTH) || undefined;
  const category = first(params, "category")?.trim().slice(0, 64) || undefined;
  const brands = [...new Set(all(params, "brand").flatMap((b) => b.split(",")).map((b) => b.trim()).filter(Boolean))]
    .slice(0, 20)
    .map((b) => b.slice(0, 64));

  let minPrice = price(first(params, "min_price"));
  let maxPrice = price(first(params, "max_price"));
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) [minPrice, maxPrice] = [maxPrice, minPrice];

  const sortValue = first(params, "sort") as ProductSort | undefined;
  const sizeValue = positiveInt(first(params, "page_size"));

  return {
    q,
    category,
    brands: brands.length ? brands : undefined,
    minPrice,
    maxPrice,
    inStock: flag(params, "in_stock"),
    onSale: flag(params, "on_sale"),
    sort: sortValue && SORTS.has(sortValue) ? sortValue : undefined,
    page: positiveInt(first(params, "page")),
    pageSize: sizeValue && (PAGE_SIZE_OPTIONS as readonly number[]).includes(sizeValue) ? sizeValue : undefined,
  };
}

/** Serialises a query to snake_case parameters, omitting defaults so URLs stay short and canonical. */
export function toSearchParams(query: ProductQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.category) params.set("category", query.category);
  for (const brand of query.brands ?? []) params.append("brand", brand);
  if (query.minPrice !== undefined) params.set("min_price", String(query.minPrice));
  if (query.maxPrice !== undefined) params.set("max_price", String(query.maxPrice));
  if (query.inStock) params.set("in_stock", "1");
  if (query.onSale) params.set("on_sale", "1");
  if (query.featured) params.set("featured", "1");
  if (query.sort && query.sort !== "featured") params.set("sort", query.sort);
  if (query.page && query.page > 1) params.set("page", String(query.page));
  if (query.pageSize && query.pageSize !== DEFAULT_PAGE_SIZE) params.set("page_size", String(query.pageSize));
  return params;
}

export function productsHref(query: ProductQuery): string {
  const qs = toSearchParams(query).toString();
  return qs ? `/products?${qs}` : "/products";
}

/**
 * Returns a new query with `changes` applied. Any filter change resets pagination to page 1,
 * because the old page number may no longer exist.
 */
export function updateQuery(query: ProductQuery, changes: Partial<ProductQuery>): ProductQuery {
  const next = { ...query, ...changes };
  if (!("page" in changes)) delete next.page;
  return next;
}

export function hasActiveFilters(query: ProductQuery): boolean {
  return Boolean(query.q || query.category || query.brands?.length || query.minPrice !== undefined || query.maxPrice !== undefined || query.inStock || query.onSale);
}

export function matchesSearch(product: Product, terms: string[], fields: "all" | "name_brand" = "all"): boolean {
  if (terms.length === 0) return true;
  const haystack = (fields === "all"
    ? `${product.name} ${product.brand} ${product.category.name} ${product.description}`
    : `${product.name} ${product.brand}`
  ).toLowerCase();
  return terms.every((t) => haystack.includes(t));
}

/** Products in the search + category scope (before brand, price and availability filters). */
function inScope(products: Product[], query: ProductQuery): Product[] {
  const terms = searchTerms(query.q);
  return products.filter(
    (p) => (!query.category || p.category.slug === query.category) && (!query.featured || p.isFeatured) && matchesSearch(p, terms),
  );
}

export function applyFilters(products: Product[], query: ProductQuery): Product[] {
  const brands = query.brands?.map((b) => b.toLowerCase());
  return inScope(products, query).filter(
    (p) =>
      (!brands?.length || brands.includes(p.brand.toLowerCase())) &&
      (query.minPrice === undefined || p.price >= query.minPrice) &&
      (query.maxPrice === undefined || p.price <= query.maxPrice) &&
      (!query.inStock || p.stock > 0) &&
      (!query.onSale || isOnSale(p)),
  );
}

export const isOnSale = (p: Pick<Product, "price" | "compareAtPrice">) => p.compareAtPrice !== null && p.compareAtPrice > p.price;

export function applySort(products: Product[], sort: ProductSort = "featured"): Product[] {
  const sorted = [...products];
  switch (sort) {
    case "price_asc":
      return sorted.sort((a, b) => a.price - b.price || a.id - b.id);
    case "price_desc":
      return sorted.sort((a, b) => b.price - a.price || a.id - b.id);
    case "name_asc":
      return sorted.sort((a, b) => a.name.localeCompare(b.name, "en-IN") || a.id - b.id);
    case "newest":
      return sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id);
    case "featured":
    default:
      return sorted.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || a.id - b.id);
  }
}

export function computeFacets(products: Product[], query: ProductQuery): ProductFacets {
  const scope = inScope(products, query);
  const counts = new Map<string, number>();
  for (const p of scope) counts.set(p.brand, (counts.get(p.brand) ?? 0) + 1);
  const brands: FacetOption[] = [...counts]
    .map(([value, count]) => ({ value, label: value, count }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const prices = scope.map((p) => p.price);
  return {
    brands,
    priceRange: prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : null,
    inStockCount: scope.filter((p) => p.stock > 0).length,
    onSaleCount: scope.filter(isOnSale).length,
  };
}

export function paginate<T>(items: T[], page = 1, pageSize = DEFAULT_PAGE_SIZE) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return { items: items.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total, totalPages };
}

/** Page numbers to show, with null for gaps: 1 … 4 5 6 … 12 */
export function pageWindow(current: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set([1, total, current - 1, current, current + 1].filter((p) => p >= 1 && p <= total));
  const sorted = [...pages].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push(null);
    out.push(p);
  });
  return out;
}

export { highlightParts, searchTerms } from "@/lib/search-text";
