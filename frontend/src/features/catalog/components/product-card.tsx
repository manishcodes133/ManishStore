import Image from "next/image";
import Link from "next/link";
import { Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Highlight } from "@/components/ui/highlight";
import { Price } from "@/components/ui/price";
import { discountPercent } from "@/lib/format";
import type { Product } from "../types";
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

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface transition-[box-shadow,border-color,transform] duration-300 ease-out-expo hover:-translate-y-1 hover:border-line-strong hover:shadow-lift">
      <div className="relative aspect-[5/4] overflow-hidden bg-canvas">
        {image && (
          <Image
            src={image.url}
            alt={image.alt}
            fill
            sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 22vw"
            className="object-contain p-6 transition-transform duration-500 ease-out-expo group-hover:scale-[1.05]"
            preload={preload}
          />
        )}
        <div className="absolute inset-x-3 top-3 flex items-start justify-between">
          <div className="flex flex-col items-start gap-1.5">
            {discount && <Badge tone="signal">−{discount}%</Badge>}
          </div>
          <WishlistButton product={product} className="relative z-10" />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-2 text-xs text-muted">
          <span className="font-medium text-ink"><Highlight text={product.brand} query={highlight} /></span>
          <span>{product.category.name}</span>
        </div>

        <h3 className="font-display text-base leading-snug font-semibold text-balance">
          {/* The ::after stretches this link over the card; action buttons sit above it via z-10. */}
          <Link href={href} className="after:absolute after:inset-0 focus-visible:outline-none">
            <Highlight text={product.name} query={highlight} />
          </Link>
        </h3>

        {product.rating && product.rating.count > 0 && (
          <p className="flex items-center gap-1 text-xs text-muted">
            <Star className="size-3.5 fill-ink text-ink" aria-hidden />
            <span className="font-medium text-ink">{product.rating.average.toFixed(1)}</span>
            <span>({product.rating.count} reviews)</span>
          </p>
        )}

        <div className="mt-auto flex flex-col gap-3 pt-2">
          <Price price={product.price} compareAtPrice={product.compareAtPrice} />
          <div className="flex items-center justify-between gap-3">
            <StockIndicator stock={product.stock} />
            <AddToCartButton product={product} className="relative z-10" />
          </div>
        </div>
      </div>
    </article>
  );
}
