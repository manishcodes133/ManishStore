import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Check, ChevronRight, RotateCcw, ShieldCheck, Star, Truck } from "lucide-react";
import { Reveal } from "@/components/motion/reveal";
import { Price } from "@/components/ui/price";
import { SectionHeading } from "@/components/ui/section-heading";
import { getFeaturedProducts, getProduct, getProducts, getRelatedProducts } from "@/features/catalog/api";
import { ProductGallery } from "@/features/catalog/components/detail/product-gallery";
import { PairsWellWith } from "@/features/catalog/components/detail/pairs-well-with";
import { PurchasePanel } from "@/features/catalog/components/detail/purchase-panel";
import { StickyBuyBar } from "@/features/catalog/components/detail/sticky-buy-bar";
import { getPairings } from "@/features/catalog/pairings";
import { RecentlyViewed, RecordView } from "@/features/catalog/components/detail/recently-viewed";
import { ProductGrid, ProductGridSkeleton } from "@/features/catalog/components/product-grid";
import { StockIndicator } from "@/features/catalog/components/stock-indicator";
import type { Product } from "@/features/catalog/types";
import { publicConfig } from "@/lib/config";
import { formatPrice } from "@/lib/format";
import { site } from "@/lib/site";

export async function generateStaticParams() {
  // Page through the whole catalogue (the API caps a page at 48 items).
  const first = await getProducts({ pageSize: 48 });
  const rest = await Promise.all(
    Array.from({ length: first.totalPages - 1 }, (_, i) => getProducts({ pageSize: 48, page: i + 2 })),
  );
  return [first, ...rest].flatMap((r) => r.items.map((p) => ({ slug: p.slug })));
}

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  if (!product) return { title: "Product not found" };
  return {
    title: product.name,
    description: product.description,
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: { title: product.name, description: product.description, images: product.images.slice(0, 1).map((i) => i.url) },
  };
}

export default async function ProductPage({ params }: PageProps<"/products/[slug]">) {
  const product = await getProduct((await params).slug);
  if (!product) notFound();

  return (
    // Extra bottom padding on small screens keeps the footer clear of the sticky buy bar.
    <div className="container-page pt-8 pb-28 lg:py-12">
      <ProductJsonLd product={product} />
      <RecordView slug={product.slug} />

      <nav aria-label="Breadcrumb" className="mb-8">
        <ol className="flex items-center gap-1.5 overflow-hidden text-sm text-muted">
          <li><Link href="/products" className="hover:text-ink">Shop</Link></li>
          <li aria-hidden><ChevronRight className="size-3.5" /></li>
          <li className="shrink-0"><Link href={`/products?category=${product.category.slug}`} className="hover:text-ink">{product.category.name}</Link></li>
          <li aria-hidden><ChevronRight className="size-3.5" /></li>
          <li className="truncate text-ink" aria-current="page">{product.name}</li>
        </ol>
      </nav>

      <div className="grid gap-10 lg:grid-cols-12 lg:gap-14">
        <div className="lg:col-span-7">
          <ProductGallery images={product.images} name={product.name} />
        </div>

        <div className="lg:col-span-5">
          <p className="text-sm text-muted">
            <Link href={`/products?brand=${encodeURIComponent(product.brand)}`} className="font-medium text-ink hover:underline">{product.brand}</Link>
            {" · "}
            <Link href={`/products?category=${product.category.slug}`} className="hover:text-ink hover:underline">{product.category.name}</Link>
          </p>
          <h1 className="mt-3 font-display text-display-md font-semibold text-balance">{product.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-subtle">
            {product.rating && product.rating.count > 0 && (
              <span className="flex items-center gap-1 text-muted">
                <Star className="size-3.5 fill-ink text-ink" aria-hidden />
                <span className="font-medium text-ink">{product.rating.average.toFixed(1)}</span>
                <span>({product.rating.count} reviews)</span>
              </span>
            )}
            <span>SKU {product.sku}</span>
          </div>

          <Price price={product.price} compareAtPrice={product.compareAtPrice} size="lg" showSavings className="mt-6" />
          <StockIndicator stock={product.stock} showCount className="mt-3 text-sm" />

          {product.highlights.length > 0 && (
            <ul className="mt-6 space-y-2.5" aria-label="Highlights">
              {product.highlights.map((h) => (
                <li key={h} className="flex items-center gap-2.5 text-sm">
                  <Check className="size-4 shrink-0 text-success" aria-hidden /> {h}
                </li>
              ))}
            </ul>
          )}

          <div id="purchase-panel" className="mt-8 border-t border-line pt-8">
            <PurchasePanel product={product} />
          </div>
          {product.stock > 0 && <StickyBuyBar product={product} targetId="purchase-panel" />}

          <ul className="mt-8 grid gap-3 rounded-card bg-surface p-5 text-sm sm:grid-cols-1">
            <li className="flex gap-3"><Truck className="mt-0.5 size-4 shrink-0" aria-hidden /> Free delivery on orders over {formatPrice(site.freeDeliveryThreshold)}</li>
            <li className="flex gap-3"><RotateCcw className="mt-0.5 size-4 shrink-0" aria-hidden /> 30-day returns on eligible products</li>
            <li className="flex gap-3"><ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> Payment verified on our servers before your order is confirmed</li>
          </ul>
        </div>
      </div>

      {product.stock > 0 && (
        <Suspense fallback={null}>
          <Pairings product={product} />
        </Suspense>
      )}

      <div className="mt-16 grid gap-10 border-t border-line pt-16 lg:mt-24 lg:grid-cols-12 lg:gap-14 lg:pt-20">
        <section aria-labelledby="description-title" className="lg:col-span-7">
          <h2 id="description-title" className="font-display text-2xl font-semibold tracking-tight">Description</h2>
          <p className="mt-4 max-w-2xl leading-relaxed text-muted">{product.description}</p>

          <h2 id="delivery-title" className="mt-12 font-display text-2xl font-semibold tracking-tight">Delivery &amp; returns</h2>
          <dl className="mt-4 max-w-2xl divide-y divide-line text-sm">
            {[
              ["Delivery", `Delivered across India. Free on orders over ${formatPrice(site.freeDeliveryThreshold)}; any delivery charge for smaller orders is shown at checkout before you pay.`],
              ["Delivery time", "An estimated delivery date is shown at checkout once you enter your address."],
              ["Returns", "Eligible products can be returned within 30 days of delivery."],
              ["Support", `Questions about this product? Email ${site.supportEmail} with SKU ${product.sku}.`],
            ].map(([term, detail]) => (
              <div key={term} className="grid gap-1 py-4 sm:grid-cols-[140px_1fr] sm:gap-6">
                <dt className="font-medium">{term}</dt>
                <dd className="text-muted">{detail}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="specs-title" className="lg:col-span-5">
          <h2 id="specs-title" className="font-display text-2xl font-semibold tracking-tight">Specifications</h2>
          <dl className="mt-4 overflow-hidden rounded-card border border-line bg-surface text-sm">
            {[
              { label: "Brand", value: product.brand },
              { label: "Category", value: product.category.name },
              { label: "SKU", value: product.sku },
              ...product.specifications,
            ].map((spec, i) => (
              <div key={spec.label} className={`grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 px-5 py-3.5 ${i % 2 ? "bg-canvas/60" : ""}`}>
                <dt className="text-muted">{spec.label}</dt>
                <dd className="font-medium">{spec.value}</dd>
              </div>
            ))}
          </dl>
          {product.specifications.length === 0 && (
            <p className="mt-4 text-sm text-subtle">The manufacturer hasn&apos;t published detailed specifications for this product yet.</p>
          )}
        </section>
      </div>

      <Suspense fallback={<RelatedSkeleton />}>
        <RelatedProducts slug={product.slug} />
      </Suspense>

      <div className="mt-16 lg:mt-24">
        <RecentlyViewed excludeSlug={product.slug} />
      </div>
    </div>
  );
}

async function Pairings({ product }: { product: Product }) {
  const addons = await getPairings(product);
  if (addons.length === 0) return null;
  return (
    <section aria-labelledby="pairings-title" className="mt-16 lg:mt-20">
      <SectionHeading id="pairings-title" eyebrow="Complete the setup" title="Pairs well with" />
      <PairsWellWith product={product} addons={addons} />
    </section>
  );
}

async function RelatedProducts({ slug }: { slug: string }) {
  const related = await getRelatedProducts(slug, 4);
  // No genuinely related products → fall back to featured picks, and say so in the heading.
  const items = related.length > 0 ? related : (await getFeaturedProducts(5)).items.filter((p) => p.slug !== slug).slice(0, 4);
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="related-title" className="mt-16 border-t border-line pt-16 lg:mt-24 lg:pt-20">
      <Reveal>
        <SectionHeading
          id="related-title"
          eyebrow={related.length > 0 ? "Related" : "Featured"}
          title={related.length > 0 ? "You may also like" : "More to explore"}
        />
      </Reveal>
      <ProductGrid products={items} />
    </section>
  );
}

function RelatedSkeleton() {
  return (
    <div className="mt-16 border-t border-line pt-16 lg:mt-24 lg:pt-20">
      <ProductGridSkeleton count={4} />
    </div>
  );
}

/** schema.org Product data for search engines, built only from real product fields. */
function ProductJsonLd({ product }: { product: Product }) {
  const data = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    description: product.description,
    brand: { "@type": "Brand", name: product.brand },
    category: product.category.name,
    image: product.images.map((i) => new URL(i.url, publicConfig.siteUrl).toString()),
    offers: {
      "@type": "Offer",
      url: new URL(`/products/${product.slug}`, publicConfig.siteUrl).toString(),
      priceCurrency: product.currency,
      price: product.price.toFixed(2),
      availability: product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    },
  };
  // JSON.stringify output is escaped for "<" so the payload can't close the script tag.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}
