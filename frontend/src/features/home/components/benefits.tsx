import { Headphones, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import { Reveal } from "@/components/motion/reveal";
import { SectionHeading } from "@/components/ui/section-heading";
import { formatPrice } from "@/lib/format";
import { site } from "@/lib/site";

const benefits = [
  { icon: Truck, title: "Free delivery", body: `On every order over ${formatPrice(site.freeDeliveryThreshold)}, delivered across India.` },
  { icon: RotateCcw, title: "30-day returns", body: "Changed your mind? Return eligible products within 30 days." },
  { icon: ShieldCheck, title: "Secure payments", body: "Payments are processed by Cashfree and verified on our servers before an order is confirmed." },
  { icon: Headphones, title: "Real support", body: "Questions about a product or order? Our team replies by email." },
];

export function Benefits() {
  return (
    <section aria-labelledby="benefits-title" className="section-y border-y border-line bg-surface">
      <div className="container-page">
        <SectionHeading id="benefits-title" eyebrow="Why ManishStore" title="Shopping that respects your time" align="center" />
        <ul className="grid gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {benefits.map(({ icon: Icon, title, body }, index) => (
            <li key={title} className="bg-surface p-7 lg:p-8">
              {/* Animate the content, not the cell, so the grid lines never show through. */}
              <Reveal delay={index * 0.06}>
                <span className="mb-6 inline-flex size-11 items-center justify-center rounded-pill bg-canvas text-ink">
                  <Icon className="size-5" aria-hidden />
                </span>
                <h3 className="font-display text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{body}</p>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
