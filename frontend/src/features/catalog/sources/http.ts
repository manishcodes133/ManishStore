import "server-only";
import { serverApi } from "@/lib/api/server";
import { isApiError } from "@/lib/api/errors";
import { toSearchParams } from "../query";
import type { CatalogSource } from "./types";
import type { Category, Product, ProductListResponse, SearchSuggestions } from "../types";

/** Reads the catalogue from FastAPI (/api/v1). Endpoints are implemented in Phase 4. */
export const httpCatalogSource: CatalogSource = {
  listProducts(query) {
    return serverApi<ProductListResponse>("/products", { query: toSearchParams(query) });
  },
  async getProduct(slug) {
    try {
      return await serverApi<Product>(`/products/${encodeURIComponent(slug)}`);
    } catch (error) {
      if (isApiError(error) && error.status === 404) return null;
      throw error;
    }
  },
  async getProductsBySlugs(slugs) {
    if (slugs.length === 0) return [];
    const query = new URLSearchParams(slugs.map((s) => ["slug", s]));
    query.set("page_size", String(Math.min(48, slugs.length)));
    const { items } = await serverApi<ProductListResponse>("/products", { query });
    return slugs.flatMap((slug) => items.find((p) => p.slug === slug) ?? []);
  },
  listRelated(slug, limit) {
    return serverApi<Product[]>(`/products/${encodeURIComponent(slug)}/related`, { query: { limit } });
  },
  suggest(q, limit) {
    return serverApi<SearchSuggestions>("/search/suggestions", { query: { q, limit } });
  },
  listCategories() {
    return serverApi<Category[]>("/categories");
  },
};
