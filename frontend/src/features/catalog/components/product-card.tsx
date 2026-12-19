import Image from "next/image";
import Link from "next/link";
import { Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Highlight } from "@/components/ui/highlight";
import { Price } from "@/components/ui/price";
import { discountPercent } from "@/lib/format";
import { cn } from "@/lib/cn";
import { stockStatus, type Product } from "../types";
import { AddToCartButton, WishlistButton } from "./product-actions";
import { StockIndicator } from "./stock-indicator";

interface ProductCardProps {
  product: Product;
  preload?: boolean;
  /** Search query to highlight in the name and brand. */
  highlight?: string;
}

export function ProductCard({ product, preload = false, highlight }: ProductCardProps) {
  const image = product.images[0];
  const discount = discountPercent(product.price, product.compareAtPrice);
  const href = `/products/${product.slug}`;
  const soldOut = stockStatus(product.stock) === "out_of_stock";
  // The two leading highlights make a compact spec line, e.g. "16GB RAM, 512GB SSD · Up to 12 hours of battery".
  const keyFacts = product.highlights.slice(0, 2).join(" · ");

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-line bg-surface transition-[box-shadow,border-color,transform] duration-300 ease-out-expo hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift">
      <div className="relative aspect-[4/3] overflow-hidden bg-canvas">
        {image && (
          <Image
            src={image.url}
            alt={image.alt}
            fill
            sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 22vw"
            className={cn(
              "object-contain p-4 transition-[transform,opacity,filter] duration-500 ease-out-expo group-hover:scale-[1.04]",
              soldOut && "opacity-55 grayscale",
            )}
            preload={preload}
          />
        )}
        <div className="absolute inset-x-3 top-3 flex items-start justify-between">
          <div className="flex flex-col items-start gap-1.5">
            {soldOut ? <Badge tone="inverse">Sold out</Badge> : discount && <Badge tone="signal">−{discount}%</Badge>}
          </div>
          <WishlistButton product={product} className="relative z-10" />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-muted">
          <span className="font-semibold tracking-wide text-ink uppercase"><Highlight text={product.brand} query={highlight} /></span>
          <span>{product.category.name}</span>
        </div>

        <h3 className="line-clamp-2 font-display text-[0.9375rem] leading-snug font-semibold transition-colors group-hover:text-signal-hover">
          {/* The ::after stretches this link over the card; action buttons sit above it via z-10. */}
          <Link href={href} className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-signal">
            <Highlight text={product.name} query={highlight} />
          </Link>
        </h3>

        {keyFacts && <p className="line-clamp-1 text-xs text-muted">{keyFacts}</p>}

        {product.rating && product.rating.count > 0 && (
          <p className="flex items-center gap-1 text-xs text-muted">
            <Star className="size-3.5 fill-ink text-ink" aria-hidden />
            <span className="font-medium text-ink">{product.rating.average.toFixed(1)}</span>
            <span>({product.rating.count} reviews)</span>
          </p>
        )}

        <div className="mt-auto flex flex-col gap-2 pt-1">
          <Price price={product.price} compareAtPrice={product.compareAtPrice} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <StockIndicator stock={product.stock} showCount />
            <AddToCartButton product={product} className="relative z-10" />
          </div>
        </div>
      </div>
    </article>
  );
}
