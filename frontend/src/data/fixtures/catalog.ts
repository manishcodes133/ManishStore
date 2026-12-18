/**
 * DEVELOPMENT SEED DATA — not used when CATALOG_SOURCE=api.
 *
 * catalog.json is written by tools/catalog/build_catalog.py and is byte-for-byte the same file the
 * API seeds MySQL from (backend/app/db/seed_data/catalog.json), so both catalogue sources agree.
 * MS-*-0001..0006 are the corrected legacy products; every other product and brand is fictional
 * demo data with illustrated (not photographed) images. Edit the generator, not this data.
 */
import type { Category, Product, ProductImage } from "@/features/catalog/types";
import seed from "./catalog.json";

interface SeedImage {
  url: string;
  alt: string;
  width: number;
  height: number;
}

interface SeedProduct {
  slug: string;
  sku: string;
  name: string;
  brand: string;
  category: string;
  price: string;
  compare_at_price?: string;
  stock: number;
  featured: boolean;
  description: string;
  highlights: string[];
  specifications: string[][];
  images: SeedImage[];
}

interface SeedCategory {
  slug: string;
  name: string;
  description: string;
  image: SeedImage;
  position: number;
}

const data = seed as { categories: SeedCategory[]; products: SeedProduct[] };
const categoryName = new Map(data.categories.map((c) => [c.slug, c.name]));
const image = ({ url, alt, width, height }: SeedImage): ProductImage => ({ url, alt, width, height });

const LEGACY_COUNT = 6;
const DAY = 86_400_000;
const LAUNCH = Date.UTC(2025, 0, 1);

export const fixtureProducts: Product[] = data.products.map((p, index) => ({
  id: index + 1,
  slug: p.slug,
  sku: p.sku,
  name: p.name,
  brand: p.brand,
  category: { slug: p.category, name: categoryName.get(p.category) ?? p.category },
  price: Number(p.price),
  compareAtPrice: p.compare_at_price ? Number(p.compare_at_price) : null,
  currency: "INR",
  stock: p.stock,
  description: p.description,
  highlights: p.highlights,
  specifications: p.specifications.map(([label, value]) => ({ label, value })),
  images: p.images.map(image),
  rating: null,
  isFeatured: p.featured,
  // Legacy products keep their original date; generated ones get distinct dates so "newest" is stable.
  createdAt: index < LEGACY_COUNT ? "2024-05-01T00:00:00Z" : new Date(LAUNCH + index * DAY).toISOString(),
}));

export const fixtureCategories: Category[] = [...data.categories]
  .sort((a, b) => a.position - b.position)
  .map((c) => {
    const products = fixtureProducts.filter((p) => p.category.slug === c.slug);
    return {
      slug: c.slug,
      name: c.name,
      description: c.description,
      image: image(c.image),
      productCount: products.length,
      startingPrice: products.length ? Math.min(...products.map((p) => p.price)) : null,
    };
  });
