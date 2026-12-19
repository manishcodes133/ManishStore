import { PackageSearch } from "lucide-react";
import type { ReactNode } from "react";
import { Reveal } from "@/components/motion/reveal";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { Product } from "../types";
import { ProductCard } from "./product-card";

const layouts = {
  /** Full-width rows (homepage, related products). */
  full: "grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
  /** Beside the listing filter sidebar. */
  sidebar: "grid grid-cols-[repeat(auto-fill,minmax(min(100%,15.5rem),1fr))] gap-4",
} as const;
type Layout = keyof typeof layouts;

interface ProductGridProps {
  products: Product[];
  empty?: { title: string; description?: ReactNode; action?: ReactNode };
  preloadFirst?: number;
  highlight?: string;
  layout?: Layout;
}

export function ProductGrid({ products, empty, preloadFirst = 0, highlight, layout = "full" }: ProductGridProps) {
  if (products.length === 0) {
    return (
      <EmptyState
        icon={PackageSearch}
        title={empty?.title ?? "No products found"}
        description={empty?.description}
        action={empty?.action}
      />
    );
  }
  return (
    <ul className={layouts[layout]}>
      {products.map((product, index) => (
        <Reveal as="li" key={product.id} delay={Math.min(index, 3) * 0.06}>
          <ProductCard product={product} preload={index < preloadFirst} highlight={highlight} />
        </Reveal>
      ))}
    </ul>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface">
      <Skeleton className="aspect-[4/3] rounded-none" />
      <div className="space-y-3 p-4">
        <Skeleton className="h-3 w-1/3" />
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-6 w-1/3" />
        <div className="flex items-center justify-between pt-1">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-9 w-28 rounded-pill" />
        </div>
      </div>
    </div>
  );
}

export function ProductGridSkeleton({ count = 4, layout = "full" }: { count?: number; layout?: Layout }) {
  return (
    <div className={layouts[layout]} aria-busy="true" aria-label="Loading products">
      {Array.from({ length: count }, (_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  );
}
