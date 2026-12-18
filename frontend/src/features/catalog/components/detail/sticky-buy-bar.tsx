"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { CartProduct } from "@/features/cart/use-add-to-cart";
import { AddToCartButton } from "../product-actions";

/**
 * Small-screen bar with the price and Add to cart. It slides in once the main purchase panel
 * (the element with `targetId`) has scrolled above the viewport, and hides again when you scroll back up.
 */
export function StickyBuyBar({ product, targetId }: { product: CartProduct; targetId: string }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const target = document.getElementById(targetId);
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(!entry.isIntersecting && entry.boundingClientRect.bottom < 0));
    observer.observe(target);
    return () => observer.disconnect();
  }, [targetId]);

  const image = product.images[0];

  return (
    <div
      aria-hidden={!visible}
      inert={!visible}
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] shadow-lift backdrop-blur transition-transform duration-300 ease-out-expo lg:hidden",
        visible ? "translate-y-0" : "translate-y-full",
      )}
    >
      <div className="container-page flex items-center gap-3 py-3">
        {image && (
          <div className="relative size-11 shrink-0 overflow-hidden rounded-lg bg-canvas">
            <Image src={image.url} alt="" fill sizes="44px" className="object-contain p-1" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{product.name}</p>
          <p className="font-display text-sm font-semibold">{formatPrice(product.price)}</p>
        </div>
        <AddToCartButton product={product} size="md" />
      </div>
    </div>
  );
}
