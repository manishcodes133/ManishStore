import { Quote } from "lucide-react";
import { Reveal } from "@/components/motion/reveal";
import { SectionHeading } from "@/components/ui/section-heading";
import { Skeleton } from "@/components/ui/skeleton";
import { getTestimonials } from "@/features/testimonials/api";

function Shell({ children, note }: { children: React.ReactNode; note?: string }) {
  return (
    <section aria-labelledby="testimonials-title" className="section-y">
      <div className="container-page">
        <SectionHeading id="testimonials-title" eyebrow="Customer stories" title="Trusted by people who shop with us" />
        {children}
        {note && <p className="mt-6 text-xs text-subtle">{note}</p>}
      </div>
    </section>
  );
}

export async function TestimonialsSection() {
  const testimonials = await getTestimonials();
  // Hide the section entirely rather than show an empty block of social proof.
  if (testimonials.length === 0) return null;
  const samples = testimonials.some((t) => t.isSample);

  return (
    <Shell note={samples ? "Sample testimonials shown in development. Verified customer reviews replace these once the review service is live." : undefined}>
      <ul className="grid gap-4 md:grid-cols-3">
        {testimonials.slice(0, 3).map((t, index) => (
          <Reveal as="li" key={t.id} delay={index * 0.08} className="flex flex-col rounded-card border border-line bg-surface p-7 lg:p-8">
            <Quote className="size-6 text-signal" aria-hidden />
            <blockquote className="mt-5 flex-1 font-display text-lg leading-snug font-medium text-pretty">“{t.quote}”</blockquote>
            <footer className="mt-8 border-t border-line pt-5 text-sm">
              <p className="font-semibold">{t.author}</p>
              {(t.location || t.productName) && (
                <p className="text-muted">{[t.location, t.productName].filter(Boolean).join(" · ")}</p>
              )}
            </footer>
          </Reveal>
        ))}
      </ul>
    </Shell>
  );
}

export function TestimonialsSkeleton() {
  return (
    <Shell>
      <div className="grid gap-4 md:grid-cols-3" aria-busy="true" aria-label="Loading testimonials">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-64 rounded-card" />
        ))}
      </div>
    </Shell>
  );
}
