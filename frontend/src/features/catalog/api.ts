import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { serverConfig } from "@/lib/config";
import { MAX_QUERY_LENGTH } from "./query";
import { fixtureCatalogSource } from "./sources/fixtures";
import { httpCatalogSource } from "./sources/http";
import type { CatalogSource } from "./sources/types";
import type { ProductQuery } from "./types";

/**
 * Catalogue reads used by Server Components and route handlers. Callers never know whether
 * data came from FastAPI or development fixtures.
 * Results are cached briefly and tagged so admin writes can invalidate them later.
 */
function source(): CatalogSource {
  return serverConfig.dataSource === "api" ? httpCatalogSource : fixtureCatalogSource;
}

export async function getProducts(query: ProductQuery = {}) {
  "use cache";
  cacheLife("minutes");
  cacheTag("products");
  return source().listProducts(query);
}

export async function getProduct(slug: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("products", `product:${slug}`);
  return source().getProduct(slug);
}

export async function getProductsBySlugs(slugs: string[]) {
  "use cache";
  cacheLife("minutes");
  cacheTag("products");
  return source().getProductsBySlugs(slugs.slice(0, 24));
}

export async function getRelatedProducts(slug: string, limit = 4) {
  "use cache";
  cacheLife("minutes");
  cacheTag("products", `product:${slug}`);
  return source().listRelated(slug, limit);
}

export async function getSearchSuggestions(q: string, limit = 6) {
  "use cache";
  cacheLife("minutes");
  cacheTag("products");
  return source().suggest(q.trim().slice(0, MAX_QUERY_LENGTH), limit);
}

export async function getCategories() {
  "use cache";
  cacheLife("hours");
  cacheTag("categories");
  return source().listCategories();
}

export const getFeaturedProducts = (limit = 4) => getProducts({ featured: true, pageSize: limit });
export const getBestSellers = (limit = 4) => getProducts({ sort: "best_selling", pageSize: limit });
