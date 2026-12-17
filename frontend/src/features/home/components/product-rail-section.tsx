import { ArrowRight, TrendingUp } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/section-heading";
import { getBestSellers, getFeaturedProducts } from "@/features/catalog/api";
import { ProductGrid, ProductGridSkeleton } from "@/features/catalog/components/product-grid";
import { EmptyState } from "@/components/ui/empty-state";

const viewAll = (
  <ButtonLink href="/products" variant="secondary">
    View all products <ArrowRight className="size-4" aria-hidden />
  </ButtonLink>
);

const sections = {
  featured: {
    id: "featured-title",
    eyebrow: "Featured",
    title: "Picked for everyday performance",
    description: "Hand-selected products across our core categories.",
  },
  bestSellers: {
    id: "best-sellers-title",
    eyebrow: "Best sellers",
    title: "What customers buy most",
    description: "Ranked by completed orders, updated as people shop.",
  },
} as const;

type Kind = keyof typeof sections;

function Shell({ kind, children, tinted }: { kind: Kind; children: React.ReactNode; tinted?: boolean }) {
  const s = sections[kind];
  return (
    <section aria-labelledby={s.id} className={tinted ? "section-y bg-surface" : "section-y"}>
      <div className="container-page">
        <SectionHeading id={s.id} eyebrow={s.eyebrow} title={s.title} description={s.description} action={viewAll} />
        {children}
      </div>
    </section>
  );
}

export async function FeaturedProducts() {
  const { items } = await getFeaturedProducts(4);
  return (
    <Shell kind="featured" tinted>
      <ProductGrid products={items} empty={{ title: "No featured products yet", description: "Featured picks will appear here soon." }} />
    </Shell>
  );
}

export async function BestSellers() {
  const { items } = await getBestSellers(4);
  return (
    <Shell kind="bestSellers">
      {items.length === 0 ? (
        <EmptyState
          icon={TrendingUp}
          title="Best sellers are on their way"
          description="This list is ranked from real orders, so it fills in once customers start checking out."
          action={<ButtonLink href="/products" variant="secondary" size="sm">Browse all products</ButtonLink>}
        />
      ) : (
        <ProductGrid products={items} />
      )}
    </Shell>
  );
}

export function ProductRailSkeleton({ kind, tinted }: { kind: Kind; tinted?: boolean }) {
  return (
    <Shell kind={kind} tinted={tinted}>
      <ProductGridSkeleton count={4} />
    </Shell>
  );
}
