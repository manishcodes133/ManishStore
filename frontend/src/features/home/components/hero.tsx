import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { HeroIntro } from "./hero-intro";

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden bg-inverse text-white">
      {/* Soft glow behind the product collage; a single restrained accent. */}
      <div aria-hidden className="pointer-events-none absolute -right-40 bottom-[-30%] size-[720px] rounded-full bg-signal/20 blur-[140px]" />

      <div className="container-page relative grid items-center gap-12 pt-16 pb-12 lg:grid-cols-12 lg:gap-8 lg:pt-24 lg:pb-20">
        <HeroIntro className="lg:col-span-6">
          <p className="eyebrow mb-6 inline-flex items-center gap-2 text-white/60">
            <span className="size-1.5 rounded-pill bg-signal" aria-hidden />
            Laptops · Mobiles · Audio · Wearables · TV
          </p>
          <h1 id="hero-title" className="font-display text-display-xl font-semibold text-balance">
            Technology, <span className="text-white/45">thoughtfully</span> chosen.
          </h1>
          <p className="mt-6 max-w-lg text-base leading-relaxed text-white/65 md:text-lg">
            A focused catalogue of everyday electronics with honest specs, prices in rupees and secure checkout.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <ButtonLink href="/products" variant="signal" size="lg">
              Shop the collection <ArrowRight className="size-4" aria-hidden />
            </ButtonLink>
            <ButtonLink href="#categories" variant="ghost" size="lg" className="text-white hover:bg-white/10">
              Browse categories
            </ButtonLink>
          </div>
        </HeroIntro>

        <HeroIntro delay={0.15} className="relative lg:col-span-6">
          <Image
            src="/images/promo/heroImage.png"
            alt="A collection of electronics including speakers, a laptop, headphones, a television and home appliances"
            width={3181}
            height={1591}
            sizes="(max-width: 1024px) 100vw, 50vw"
            loading="eager"
            fetchPriority="high"
            className="h-auto w-full drop-shadow-[0_30px_60px_rgba(0,0,0,0.45)]"
          />
        </HeroIntro>
      </div>
    </section>
  );
}
