import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchX, SlidersHorizontal } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { getCategories, getProducts } from "@/features/catalog/api";
import { ActiveFilters, activeFilterCount } from "@/features/catalog/components/listing/active-filters";
import { CatalogNavigationProvider, PendingRegion } from "@/features/catalog/components/listing/catalog-navigation";
import { CategoryChips } from "@/features/catalog/components/listing/category-chips";
import { FilterPanel } from "@/features/catalog/components/listing/filter-panel";
import { ListingToolbar } from "@/features/catalog/components/listing/listing-toolbar";
import { Pagination } from "@/features/catalog/components/listing/pagination";
import { ProductGrid, ProductGridSkeleton } from "@/features/catalog/components/product-grid";
import { hasActiveFilters, parseProductQuery, productsHref } from "@/features/catalog/query";
import type { ProductSort } from "@/features/catalog/types";

export const metadata: Metadata = {
  title: "Shop all products",
  description: "Browse laptops, phones, audio, wearables, TVs, tablets, cameras, gaming and accessories. Filter by brand, price, availability and deals.",
};

export default function ProductsPage({ searchParams }: PageProps<"/products">) {
  return (
    <div className="container-page py-10 lg:py-14">
      <Suspense fallback={<ListingSkeleton />}>
        <Listing searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Listing({ searchParams }: { searchParams: PageProps<"/products">["searchParams"] }) {
  const query = parseProductQuery(await searchParams);
  const [categories, result] = await Promise.all([getCategories(), getProducts(query)]);
  const category = categories.find((c) => c.slug === query.category);
  const page = result.page;

  const title = query.q ? <>Results for “{query.q}”</> : (category?.name ?? "All products");
  const subtitle = category && !query.q ? category.description : "Every product ships across India with secure checkout.";

  return (
    <CatalogNavigationProvider query={query}>
      <header className="mb-8 max-w-3xl">
        <p className="eyebrow mb-3 text-signal-hover">Shop</p>
        <h1 className="font-display text-display-lg font-semibold text-balance">{title}</h1>
        <p className="mt-3 text-muted">{subtitle}</p>
      </header>

      <CategoryChips categories={categories} />

      <div className="grid gap-10 lg:grid-cols-[240px_minmax(0,1fr)] xl:gap-14">
        <aside aria-label="Filters" className="hidden lg:block">
          <div className="sticky top-24">
            <FilterPanel facets={result.facets} categories={categories} />
          </div>
        </aside>

        <div>
          <ListingToolbar total={result.total} facets={result.facets} categories={categories} activeFilterCount={activeFilterCount(query)} />
          <ActiveFilters query={query} categories={categories} />

          <PendingRegion>
            {result.items.length > 0 ? (
              <>
                <ProductGrid products={result.items} preloadFirst={3} highlight={query.q} layout="sidebar" />
                <Pagination query={query} page={page} totalPages={result.totalPages} />
                <p className="mt-6 text-center text-xs text-subtle">
                  Showing {(page - 1) * result.pageSize + 1}–{(page - 1) * result.pageSize + result.items.length} of {result.total}
                </p>
              </>
            ) : result.total > 0 ? (
              // Page number past the end (e.g. an old link after filters changed).
              <EmptyState
                icon={SearchX}
                title={`Page ${page} doesn't exist`}
                description={`These results only have ${result.totalPages} ${result.totalPages === 1 ? "page" : "pages"}.`}
                action={<ButtonLink href={productsHref({ ...query, page: 1 })} variant="secondary" size="sm">Go to the first page</ButtonLink>}
              />
            ) : (
              <NoResults q={query.q} filtered={hasActiveFilters({ ...query, q: undefined })} sort={query.sort} pageSize={query.pageSize} />
            )}
          </PendingRegion>
        </div>
      </div>
    </CatalogNavigationProvider>
  );
}

function NoResults({ q, filtered, sort, pageSize }: { q?: string; filtered: boolean; sort?: ProductSort; pageSize?: number }) {
  if (filtered) {
    return (
      <EmptyState
        icon={SlidersHorizontal}
        title="No products match these filters"
        description="Try removing a filter or widening the price range."
        action={
          <ButtonLink href={productsHref({ q, sort, pageSize })} variant="secondary" size="sm">
            Clear filters
          </ButtonLink>
        }
      />
    );
  }
  return (
    <EmptyState
      icon={SearchX}
      title={q ? `No results for “${q}”` : "No products yet"}
      description={q ? "Check the spelling, try fewer words, or search by brand." : "Products will appear here once they're published."}
      action={<ButtonLink href="/products" variant="secondary" size="sm">Browse all products</ButtonLink>}
    />
  );
}

function ListingSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading products">
      <div className="mb-10 space-y-3">
        <Skeleton className="h-3 w-12" />
        <Skeleton className="h-12 w-72 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-10 lg:grid-cols-[240px_minmax(0,1fr)] xl:gap-14">
        <div className="hidden space-y-4 lg:block">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-6 w-full" />
          ))}
        </div>
        <div>
          <div className="mb-5 flex justify-between">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-10 w-64 rounded-pill" />
          </div>
          <ProductGridSkeleton count={6} layout="sidebar" />
        </div>
      </div>
    </div>
  );
}
