import { Suspense } from "react";
import { SectionBoundary } from "@/components/ui/section-boundary";
import { Benefits } from "@/features/home/components/benefits";
import { CategoriesSection, CategoriesSkeleton } from "@/features/home/components/categories-section";
import { Hero } from "@/features/home/components/hero";
import { NewsletterSection } from "@/features/home/components/newsletter-section";
import { BestSellers, FeaturedProducts, ProductRailSkeleton } from "@/features/home/components/product-rail-section";
import { PromoBanners } from "@/features/home/components/promo-banners";
import { TestimonialsSection, TestimonialsSkeleton } from "@/features/home/components/testimonials-section";

/**
 * Homepage. Each data-driven section has its own Suspense skeleton and error boundary,
 * so one slow or failing request never blanks the whole page.
 */
export default function HomePage() {
  return (
    <>
      <Hero />

      <SectionBoundary title="Categories">
        <Suspense fallback={<CategoriesSkeleton />}>
          <CategoriesSection />
        </Suspense>
      </SectionBoundary>

      <SectionBoundary title="Featured products">
        <Suspense fallback={<ProductRailSkeleton kind="featured" tinted />}>
          <FeaturedProducts />
        </Suspense>
      </SectionBoundary>

      <SectionBoundary title="Best sellers">
        <Suspense fallback={<ProductRailSkeleton kind="bestSellers" />}>
          <BestSellers />
        </Suspense>
      </SectionBoundary>

      <SectionBoundary title="Promotions">
        <Suspense fallback={null}>
          <PromoBanners />
        </Suspense>
      </SectionBoundary>

      <Benefits />

      <SectionBoundary title="Testimonials">
        <Suspense fallback={<TestimonialsSkeleton />}>
          <TestimonialsSection />
        </Suspense>
      </SectionBoundary>

      <NewsletterSection />
    </>
  );
}
