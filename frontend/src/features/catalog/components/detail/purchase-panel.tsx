"use client";

import { ShoppingBag, Zap } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { lineLimit, openCart, useCartQuantity } from "@/features/cart/store";
import { useAddToCart, type CartProduct } from "@/features/cart/use-add-to-cart";
import { ShareButton, WishlistButton } from "../product-actions";

/** Quantity, Add to cart, Buy now, wishlist and share for the product page. */
export function PurchasePanel({ product }: { product: CartProduct }) {
  const addToCart = useAddToCart();
  const inCart = useCartQuantity(product.id);
  const limit = lineLimit(product.stock);
  const addable = Math.max(0, limit - inCart);
  const [quantity, setQuantity] = useState(1);
  const qty = Math.min(quantity, Math.max(1, addable));

  const soldOut = product.stock <= 0;
  const maxed = !soldOut && addable === 0;

  function add() {
    const result = addToCart(product, qty);
    if (result.status === "added" || result.status === "capped") setQuantity(1);
    return result;
  }

  function buyNow() {
    // Checkout is built in Phase 5; until then Buy now adds the item and opens the cart.
    if (!maxed) add();
    openCart();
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
        <Button size="lg" className="flex-1" onClick={add} disabled={soldOut || maxed}>
          <ShoppingBag className="size-4" aria-hidden />
          {soldOut ? "Out of stock" : maxed ? "Maximum in cart" : "Add to cart"}
        </Button>
        <Button size="lg" variant="signal" className="flex-1" onClick={buyNow} disabled={soldOut}>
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
