"use client";

import { ShoppingBag, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { lineLimit, useCartQuantity } from "@/features/cart/store";
import { useAddToCart, type CartProduct } from "@/features/cart/use-add-to-cart";
import { ShareButton, WishlistButton } from "../product-actions";

/** Quantity, Add to cart, Buy now, wishlist and share for the product page. */
export function PurchasePanel({ product }: { product: CartProduct }) {
  const router = useRouter();
  const addToCart = useAddToCart();
  const [busy, setBusy] = useState(false);
  const inCart = useCartQuantity(product.id);
  const limit = lineLimit(product.stock);
  const addable = Math.max(0, limit - inCart);
  const [quantity, setQuantity] = useState(1);
  const qty = Math.min(quantity, Math.max(1, addable));

  const soldOut = product.stock <= 0;
  const maxed = !soldOut && addable === 0;

  async function add() {
    setBusy(true);
    try {
      const result = await addToCart(product, qty);
      if (result.status === "added" || result.status === "capped") setQuantity(1);
      return result;
    } finally {
      setBusy(false);
    }
  }

  async function buyNow() {
    const result = maxed ? null : await add();
    if (!result || result.status === "added" || result.status === "capped" || result.status === "limit_reached") router.push("/checkout");
  }

  return (
    <div className="space-y-4">
      {!soldOut && (
        <div className="flex flex-wrap items-center gap-4">
          <QuantityStepper value={qty} max={Math.max(1, addable)} onChange={setQuantity} size="md" />
          <p className="text-xs text-muted">
            {inCart > 0 ? `${inCart} already in your cart · ` : ""}
            {maxed ? "Cart limit reached for this item" : `Up to ${addable} more`}
          </p>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button size="lg" className="flex-1" onClick={add} disabled={soldOut || maxed || busy} aria-busy={busy}>
          <ShoppingBag className="size-4" aria-hidden />
          {soldOut ? "Out of stock" : maxed ? "Maximum in cart" : "Add to cart"}
        </Button>
        <Button size="lg" variant="signal" className="flex-1" onClick={buyNow} disabled={soldOut || busy}>
          <Zap className="size-4" aria-hidden />
          Buy now
        </Button>
      </div>

      <div className="flex items-center gap-2">
        <WishlistButton product={product} className="border border-line shadow-none" />
        <ShareButton name={product.name} path={`/products/${product.slug}`} className="border border-line" />
        <span className="text-xs text-muted">Save or share</span>
      </div>
    </div>
  );
}
