import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Reveal } from "@/components/motion/reveal";
import { getCategories } from "@/features/catalog/api";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/cn";

/** Editorial banners. Prices are read from the catalog so the copy is always accurate. */
const banners = [
  { category: "computers", kicker: "Work & study", title: "Laptops built for the long day", image: "/images/promo/laptop.png", width: 572, height: 388, tone: "dark", wide: true },
  { category: "audio", kicker: "Sound", title: "Wireless audio", image: "/images/promo/headphoneEcom.png", width: 415, height: 415, tone: "signal", wide: false },
  { category: "mobiles", kicker: "Stay connected", title: "Smartphones", image: "/images/promo/mobiles.png", width: 462, height: 462, tone: "light", wide: false },
] as const;

const toneClass = {
  dark: "bg-inverse text-white",
  signal: "bg-signal text-white",
  light: "bg-sunken text-ink",
} as const;

export async function PromoBanners() {
  const categories = await getCategories();
  const fromPrice = (slug: string) => categories.find((c) => c.slug === slug)?.startingPrice ?? null;

  return (
    <section aria-label="Promotions" className="pb-18 lg:pb-28">
      <div className="container-page grid gap-4 lg:grid-cols-4">
        {banners.map((banner, index) => {
          const price = fromPrice(banner.category);
          return (
            <Reveal key={banner.category} delay={index * 0.08} className={cn(banner.wide ? "lg:col-span-2" : "lg:col-span-1")}>
              <Link
                href={`/products?category=${banner.category}`}
                className={cn("group relative flex h-full min-h-[300px] flex-col justify-between overflow-hidden rounded-card p-7 lg:min-h-[380px]", toneClass[banner.tone])}
              >
                <div className="relative z-10 max-w-[16rem]">
                  <p className="eyebrow opacity-70">{banner.kicker}</p>
                  <h3 className="mt-3 font-display text-display-md font-semibold text-balance">{banner.title}</h3>
                  {price !== null && <p className="mt-2 text-sm opacity-75">From {formatPrice(price)}</p>}
                </div>
                <span className="relative z-10 inline-flex items-center gap-2 text-sm font-medium">
                  Shop now
                  <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
                </span>
                <Image
                  src={banner.image}
                  alt=""
                  width={banner.width}
                  height={banner.height}
                  sizes="(max-width: 1024px) 60vw, 25vw"
                  className={cn(
                    "pointer-events-none absolute right-0 bottom-0 h-auto object-contain transition-transform duration-700 ease-out-expo group-hover:scale-[1.04]",
                    banner.wide ? "w-[62%] max-w-[420px]" : "w-[58%] max-w-[240px]",
                  )}
                />
              </Link>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
