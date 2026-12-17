/**
 * DEVELOPMENT SEED DATA — not used when CATALOG_SOURCE=api.
 *
 * Source: legacy/api/products.json (the original six products), corrected:
 *  - Prices converted from USD to INR at ₹85/USD, rounded down to the rupee.
 *  - Speakers and Television carried copy-pasted descriptions from other products;
 *    those were removed rather than replaced with invented specifications.
 *  - Highlights and specifications only restate facts already present in the original descriptions.
 *  - No compare-at prices, ratings or sales figures exist in the source, so none are set.
 * The same records will seed MySQL in Phase 4.
 */
import type { Category, Product, ProductImage } from "@/features/catalog/types";

const productImage = (file: string, alt: string): ProductImage => ({
  url: `/images/products/${file}`,
  alt,
  width: 940,
  height: 788,
});

export const fixtureProducts: Product[] = [
  {
    id: 1,
    slug: "examplebrand-14-inch-laptop-core-i5",
    sku: "MS-CMP-0001",
    name: "14-inch Laptop, Core i5",
    brand: "ExampleBrand",
    category: { slug: "computers", name: "Laptops" },
    price: 84999,
    compareAtPrice: null,
    currency: "INR",
    stock: 50,
    description:
      "Powerful laptop with a quad-core i5 processor, 8GB RAM, 256GB SSD, and a 14-inch FHD display.",
    highlights: ["Quad-core i5 processor", "8GB RAM", "256GB SSD", "14-inch FHD display"],
    specifications: [
      { label: "Processor", value: "Quad-core i5" },
      { label: "Memory", value: "8GB RAM" },
      { label: "Storage", value: "256GB SSD" },
      { label: "Display", value: "14-inch FHD" },
    ],
    images: [productImage("lapi.png", "14-inch laptop, open, front view")],
    rating: null,
    isFeatured: true,
    createdAt: "2024-05-01T00:00:00Z",
  },
  {
    id: 2,
    slug: "techgadget-6-2-inch-smartphone-128gb",
    sku: "MS-MOB-0002",
    name: "6.2-inch Smartphone, 128GB",
    brand: "TechGadget",
    category: { slug: "mobiles", name: "Mobiles" },
    price: 42499,
    compareAtPrice: null,
    currency: "INR",
    stock: 100,
    description:
      "Feature-rich smartphone with a 6.2-inch screen, 12MP dual camera, 128GB storage, and a 4000mAh battery.",
    highlights: ["6.2-inch screen", "12MP dual camera", "128GB storage", "4000mAh battery"],
    specifications: [
      { label: "Screen", value: "6.2-inch" },
      { label: "Camera", value: "12MP dual" },
      { label: "Storage", value: "128GB" },
      { label: "Battery", value: "4000mAh" },
    ],
    images: [productImage("iphone.png", "Smartphone, front and back view")],
    rating: null,
    isFeatured: true,
    createdAt: "2024-05-01T00:00:00Z",
  },
  {
    id: 3,
    slug: "soundbeats-wireless-over-ear-headphones",
    sku: "MS-AUD-0003",
    name: "Wireless Over-Ear Headphones",
    brand: "SoundBeats",
    category: { slug: "audio", name: "Audio" },
    price: 12749,
    compareAtPrice: null,
    currency: "INR",
    stock: 30,
    description:
      "High-quality wireless headphones with over-ear design, 20 hours of battery life, and a sleek black color.",
    highlights: ["Over-ear design", "20 hours of battery life", "Black"],
    specifications: [
      { label: "Connectivity", value: "Wireless" },
      { label: "Design", value: "Over-ear" },
      { label: "Battery life", value: "20 hours" },
      { label: "Colour", value: "Black" },
    ],
    images: [productImage("headphone.png", "Black wireless over-ear headphones")],
    rating: null,
    isFeatured: true,
    createdAt: "2024-05-01T00:00:00Z",
  },
  {
    id: 4,
    slug: "fittech-smartwatch-1-3-inch-amoled",
    sku: "MS-WER-0004",
    name: "Smartwatch, 1.3-inch AMOLED",
    brand: "FitTech",
    category: { slug: "wearables", name: "Wearables" },
    price: 16999,
    compareAtPrice: null,
    currency: "INR",
    stock: 20,
    description:
      "Smartwatch with a 1.3-inch AMOLED display, water-resistant design, fitness tracking features, and a stylish silver color.",
    highlights: ["1.3-inch AMOLED display", "Water-resistant design", "Fitness tracking", "Silver"],
    specifications: [
      { label: "Display", value: "1.3-inch AMOLED" },
      { label: "Water resistance", value: "Water-resistant" },
      { label: "Features", value: "Fitness tracking" },
      { label: "Colour", value: "Silver" },
    ],
    images: [productImage("watch.png", "Silver smartwatch")],
    rating: null,
    isFeatured: true,
    createdAt: "2024-05-01T00:00:00Z",
  },
  {
    id: 5,
    slug: "soundbeats-speakers",
    sku: "MS-AUD-0005",
    name: "Speakers",
    brand: "SoundBeats",
    category: { slug: "audio", name: "Audio" },
    price: 12749,
    compareAtPrice: null,
    currency: "INR",
    stock: 30,
    description: "Speakers from SoundBeats. Detailed specifications have not been published yet.",
    highlights: [],
    specifications: [],
    images: [productImage("speakers.png", "SoundBeats speakers")],
    rating: null,
    isFeatured: false,
    createdAt: "2024-05-01T00:00:00Z",
  },
  {
    id: 6,
    slug: "samsung-television",
    sku: "MS-TV-0006",
    name: "Television",
    brand: "Samsung",
    category: { slug: "tv-video", name: "TV & Video" },
    price: 16999,
    compareAtPrice: null,
    currency: "INR",
    stock: 20,
    description: "Television from Samsung. Detailed specifications have not been published yet.",
    highlights: [],
    specifications: [],
    images: [productImage("tv.png", "Television with remote control")],
    rating: null,
    isFeatured: false,
    createdAt: "2024-05-01T00:00:00Z",
  },
];

const categoryMeta: Record<string, { description: string; image: ProductImage }> = {
  computers: { description: "Laptops for work, study and everything in between.", image: productImage("lapi.png", "Laptop") },
  mobiles: { description: "Smartphones with the storage and battery to keep up.", image: productImage("iphone.png", "Smartphone") },
  audio: { description: "Headphones and speakers for every room and commute.", image: productImage("headphone.png", "Headphones") },
  wearables: { description: "Smartwatches that track your day.", image: productImage("watch.png", "Smartwatch") },
  "tv-video": { description: "Televisions for the living room.", image: productImage("tv.png", "Television") },
};

export const fixtureCategories: Category[] = Object.entries(categoryMeta).map(([slug, meta]) => {
  const products = fixtureProducts.filter((p) => p.category.slug === slug);
  return {
    slug,
    name: products[0]?.category.name ?? slug,
    description: meta.description,
    image: meta.image,
    productCount: products.length,
    startingPrice: products.length ? Math.min(...products.map((p) => p.price)) : null,
  };
});
