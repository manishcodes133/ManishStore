import "server-only";
import { fixtureCategories, fixtureProducts } from "@/data/fixtures/catalog";
import { applyFilters, applySort, computeFacets, DEFAULT_PAGE_SIZE, matchesSearch, paginate, searchTerms } from "../query";
import type { CatalogSource } from "./types";

/**
 * Development-only source. It applies the shared query rules from ../query.ts, which the
 * FastAPI backend mirrors. It has no order history, so "best_selling" honestly returns nothing.
 */
export const fixtureCatalogSource: CatalogSource = {
  async listProducts(query) {
    const pageSize = Math.min(48, Math.max(1, query.pageSize ?? DEFAULT_PAGE_SIZE));
    const page = Math.max(1, query.page ?? 1);
    const filtered = query.sort === "best_selling" ? [] : applySort(applyFilters(fixtureProducts, query), query.sort);
    return { ...paginate(filtered, page, pageSize), facets: computeFacets(fixtureProducts, query) };
  },

  async getProduct(slug) {
    return fixtureProducts.find((p) => p.slug === slug) ?? null;
  },

  async getProductsBySlugs(slugs) {
    return slugs.flatMap((slug) => fixtureProducts.find((p) => p.slug === slug) ?? []);
  },

  async listRelated(slug, limit) {
    const product = fixtureProducts.find((p) => p.slug === slug);
    if (!product) return [];
    const others = fixtureProducts.filter((p) => p.id !== product.id);
    const score = (p: (typeof others)[number]) =>
      (p.category.slug === product.category.slug ? 2 : 0) + (p.brand === product.brand ? 1 : 0);
    // Same category first, then same brand; only genuinely related products are returned.
    return others.filter((p) => score(p) > 0).sort((a, b) => score(b) - score(a) || a.id - b.id).slice(0, limit);
  },

  async suggest(q, limit) {
    const terms = searchTerms(q);
    if (terms.length === 0) return { query: q, products: [], brands: [] };
    const products = applySort(fixtureProducts.filter((p) => matchesSearch(p, terms, "name_brand")), "featured");
    const brandCounts = new Map<string, number>();
    for (const p of fixtureProducts) {
      if (terms.every((t) => p.brand.toLowerCase().includes(t))) brandCounts.set(p.brand, (brandCounts.get(p.brand) ?? 0) + 1);
    }
    return {
      query: q,
      products: products.slice(0, limit).map(({ id, slug, name, brand, price, images, category }) => ({ id, slug, name, brand, price, images, category })),
      brands: [...brandCounts].map(([value, count]) => ({ value, label: value, count })),
    };
  },

  async listCategories() {
    return fixtureCategories;
  },
};
