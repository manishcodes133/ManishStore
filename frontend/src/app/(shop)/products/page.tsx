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
    <div className="container-page py-6 lg:py-8">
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
      <header className="mb-5 max-w-3xl">
        <p className="eyebrow mb-1.5 text-signal-hover">Shop</p>
        <h1 className="font-display text-display-md font-semibold text-balance">{title}</h1>
        <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
      </header>

      <CategoryChips categories={categories} />

      <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside aria-label="Filters" className="hidden lg:block">
          {/* Scrolls on its own, so a long brand list stays reachable while the panel is stuck. */}
          <div className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto px-1 pb-2 [scrollbar-width:thin]">
            {/* Same height and rule as the toolbar beside it. */}
            <h2 className="mb-4 flex h-[3.25rem] items-start border-b border-line pt-2.5 text-sm font-semibold">Filters</h2>
            <FilterPanel facets={result.facets} />
          </div>
        </aside>

        <div>
          <ListingToolbar total={result.total} facets={result.facets} activeFilterCount={activeFilterCount(query)} />
          <ActiveFilters query={query} categories={categories} />

          <PendingRegion>
            {result.items.length > 0 ? (
              <>
                <ProductGrid products={result.items} preloadFirst={4} highlight={query.q} layout="sidebar" />
                <div className="mt-8 flex flex-col items-center gap-3 border-t border-line pt-4 sm:flex-row sm:justify-between">
                  <p className="text-xs text-muted tabular-nums">
                    Showing {(page - 1) * result.pageSize + 1}–{(page - 1) * result.pageSize + result.items.length} of {result.total}
                  </p>
                  <Pagination query={query} page={page} totalPages={result.totalPages} />
                </div>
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
      <div className="mb-5 space-y-2">
        <Skeleton className="h-3 w-12" />
        <Skeleton className="h-9 w-64 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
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
          <ProductGridSkeleton count={8} layout="sidebar" />
        </div>
      </div>
    </div>
  );
}
