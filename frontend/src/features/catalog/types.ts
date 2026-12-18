/** Catalog contracts. These mirror the FastAPI response schemas planned for Phase 4. */

export interface ProductImage {
  url: string;
  alt: string;
  width: number;
  height: number;
}

export interface ProductSpecification {
  label: string;
  value: string;
}

export interface CategorySummary {
  slug: string;
  name: string;
}

export interface Product {
  id: number;
  slug: string;
  sku: string;
  name: string;
  brand: string;
  category: CategorySummary;
  /** Selling price in INR. */
  price: number;
  /** Original price in INR; null when the product is not marked down. */
  compareAtPrice: number | null;
  currency: "INR";
  stock: number;
  description: string;
  /** Facts stated by the source data only. Empty when none are known. */
  highlights: string[];
  /** Label/value pairs taken from the source data only. Empty when unpublished. */
  specifications: ProductSpecification[];
  images: ProductImage[];
  /** Null until real customer reviews exist. */
  rating: { average: number; count: number } | null;
  isFeatured: boolean;
  createdAt: string;
}

export interface Category extends CategorySummary {
  description: string;
  image: ProductImage;
  productCount: number;
  /** Lowest active price in the category, used for honest "from ₹X" copy. */
  startingPrice: number | null;
}

/** Sort keys accepted by the listing URL and by the API (`sort=` query parameter). */
export type ProductSort = "featured" | "newest" | "price_asc" | "price_desc" | "name_asc" | "best_selling";

/**
 * Normalised listing query. Field names are camelCase here; the URL and the API use the
 * snake_case names produced by `toSearchParams` in ./query.ts.
 */
export interface ProductQuery {
  q?: string;
  category?: string;
  brands?: string[];
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  /** Only products marked down from a compare-at price. */
  onSale?: boolean;
  featured?: boolean;
  sort?: ProductSort;
  page?: number;
  pageSize?: number;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface FacetOption {
  value: string;
  label: string;
  count: number;
}

/**
 * Filter options for the current search/category scope. Counts ignore the brand, price and
 * availability filters, so choosing one option never hides the others.
 */
export interface ProductFacets {
  brands: FacetOption[];
  priceRange: { min: number; max: number } | null;
  inStockCount: number;
  onSaleCount: number;
}

export type ProductListResponse = Paginated<Product> & { facets: ProductFacets };

export interface SearchSuggestions {
  query: string;
  products: Pick<Product, "id" | "slug" | "name" | "brand" | "price" | "images" | "category">[];
  brands: FacetOption[];
}

export type StockStatus = "in_stock" | "low_stock" | "out_of_stock";

export const LOW_STOCK_THRESHOLD = 10;

export function stockStatus(stock: number): StockStatus {
  if (stock <= 0) return "out_of_stock";
  if (stock <= LOW_STOCK_THRESHOLD) return "low_stock";
  return "in_stock";
}
