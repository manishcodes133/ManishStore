"use client";

import Image from "next/image";
import Link from "next/link";
import { Heart, X } from "lucide-react";
import { ButtonLink, IconButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { formatPrice } from "@/lib/format";
import { useWishlist, wishlistActions } from "./store";

export function WishlistView() {
  const items = useWishlist();

  if (items.length === 0) {
    return (
      <EmptyState
        icon={Heart}
        title="Nothing saved yet"
        description="Tap the heart on any product to keep it here for later."
        action={<ButtonLink href="/products">Explore products</ButtonLink>}
      />
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => (
        <li key={item.productId} className="group relative overflow-hidden rounded-card border border-line bg-surface">
          <div className="relative aspect-[5/4] bg-canvas">
            {item.image && <Image src={item.image} alt="" fill sizes="(max-width: 640px) 90vw, 22vw" className="object-contain p-6" />}
          </div>
          <IconButton label={`Remove ${item.name} from wishlist`} className="absolute top-3 right-3 z-10 bg-surface shadow-card" onClick={() => wishlistActions.remove(item.productId)}>
            <X className="size-4" aria-hidden />
          </IconButton>
          <div className="p-5">
            <p className="text-xs text-muted">{item.brand}</p>
            <h2 className="mt-1 font-display font-semibold">
              <Link href={`/products/${item.slug}`} className="after:absolute after:inset-0">{item.name}</Link>
            </h2>
            <p className="mt-3 font-display text-lg font-semibold">{formatPrice(item.price)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
