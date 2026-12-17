import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, LayoutGrid } from "lucide-react";
import { Reveal } from "@/components/motion/reveal";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeading } from "@/components/ui/section-heading";
import { Skeleton } from "@/components/ui/skeleton";
import { getCategories } from "@/features/catalog/api";
import { formatPrice } from "@/lib/format";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <section id="categories" aria-labelledby="categories-title" className="section-y scroll-mt-20">
      <div className="container-page">
        <SectionHeading id="categories-title" eyebrow="Categories" title="Shop by category" description="Five focused departments, each stocked with products we can deliver across India." />
        {children}
      </div>
    </section>
  );
}

export async function CategoriesSection() {
  const categories = await getCategories();

  return (
    <Shell>
      {categories.length === 0 ? (
        <EmptyState icon={LayoutGrid} title="No categories yet" description="Categories appear here once products are published." />
      ) : (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
          {categories.map((category, index) => (
            <Reveal as="li" key={category.slug} delay={index * 0.05}>
              <Link
                href={`/products?category=${category.slug}`}
                className="group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface p-5 transition-[border-color,box-shadow] duration-300 hover:border-line-strong hover:shadow-card"
              >
                <div className="relative mb-5 aspect-square">
                  <Image src={category.image.url} alt="" fill sizes="(max-width: 768px) 45vw, 18vw" className="object-contain transition-transform duration-500 ease-out-expo group-hover:scale-[1.06]" />
                </div>
                <div className="mt-auto flex items-end justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-semibold">{category.name}</h3>
                    <p className="mt-0.5 text-xs text-muted">
                      {category.startingPrice !== null ? `From ${formatPrice(category.startingPrice)}` : `${category.productCount} products`}
                    </p>
                  </div>
                  <ArrowUpRight className="size-4 shrink-0 text-subtle transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden />
                </div>
              </Link>
            </Reveal>
          ))}
        </ul>
      )}
    </Shell>
  );
}

export function CategoriesSkeleton() {
  return (
    <Shell>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5" aria-busy="true" aria-label="Loading categories">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="aspect-[4/5] rounded-card" />
        ))}
      </div>
    </Shell>
  );
}
