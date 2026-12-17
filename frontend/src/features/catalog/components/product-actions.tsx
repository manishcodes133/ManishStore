"use client";

import { Heart, Share2, ShoppingBag } from "lucide-react";
import { useToast } from "@/components/providers/toast-provider";
import { Button, IconButton } from "@/components/ui/button";
import { useAddToCart, type CartProduct } from "@/features/cart/use-add-to-cart";
import { useIsWishlisted, wishlistActions } from "@/features/wishlist/store";
import { cn } from "@/lib/cn";

export function AddToCartButton({ product, className, size = "sm" }: { product: CartProduct; className?: string; size?: "sm" | "md" | "lg" }) {
  const addToCart = useAddToCart();
  const soldOut = product.stock <= 0;

  return (
    <Button variant="primary" size={size} className={className} disabled={soldOut} onClick={() => addToCart(product, 1)}>
      <ShoppingBag className="size-4" aria-hidden />
      {soldOut ? "Sold out" : "Add to cart"}
    </Button>
  );
}

export function WishlistButton({ product, className }: { product: CartProduct; className?: string }) {
  const toast = useToast();
  const saved = useIsWishlisted(product.id);

  return (
    <IconButton
      label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
      aria-pressed={saved}
      className={cn("bg-surface/90 shadow-card backdrop-blur hover:bg-surface", className)}
      onClick={() => {
        const nowSaved = wishlistActions.toggle({
          productId: product.id,
          slug: product.slug,
          name: product.name,
          brand: product.brand,
          image: product.images[0]?.url ?? "",
          price: product.price,
        });
        toast({ tone: "info", title: nowSaved ? "Saved to wishlist" : "Removed from wishlist", description: product.name });
      }}
    >
      <Heart className={cn("size-[18px] transition-colors", saved ? "fill-signal text-signal" : "text-ink")} aria-hidden />
    </IconButton>
  );
}

/** Uses the native share sheet where available, otherwise copies the product link. */
export function ShareButton({ name, path, className }: { name: string; path: string; className?: string }) {
  const toast = useToast();

  async function share() {
    const url = new URL(path, window.location.origin).toString();
    if (navigator.share) {
      try {
        await navigator.share({ title: name, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return; // user closed the sheet
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast({ tone: "success", title: "Link copied", description: "Share it anywhere." });
    } catch {
      toast({ tone: "error", title: "Couldn't copy the link", description: url });
    }
  }

  return (
    <IconButton label={`Share ${name}`} className={className} onClick={share}>
      <Share2 className="size-[18px]" aria-hidden />
    </IconButton>
  );
}
