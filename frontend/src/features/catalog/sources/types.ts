import type { Category, Product, ProductListResponse, ProductQuery, SearchSuggestions } from "../types";

/**
 * Anything that can serve the catalogue: the FastAPI backend, or seed fixtures in development.
 * Planned FastAPI endpoints are noted on each method.
 */
export interface CatalogSource {
  /** GET /products?{toSearchParams(query)} */
  listProducts(query: ProductQuery): Promise<ProductListResponse>;
  /** GET /products/{slug} (404 → null) */
  getProduct(slug: string): Promise<Product | null>;
  /** GET /products?slug=a&slug=b (order of `slugs` preserved, unknown slugs skipped) */
  getProductsBySlugs(slugs: string[]): Promise<Product[]>;
  /** GET /products/{slug}/related?limit= */
  listRelated(slug: string, limit: number): Promise<Product[]>;
  /** GET /search/suggestions?q=&limit= */
  suggest(q: string, limit: number): Promise<SearchSuggestions>;
  /** GET /categories */
  listCategories(): Promise<Category[]>;
}
