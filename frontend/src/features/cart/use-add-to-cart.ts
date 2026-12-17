"use client";

import { useCallback } from "react";
import { useToast } from "@/components/providers/toast-provider";
import type { Product } from "@/features/catalog/types";
import { cartActions, type AddResult } from "./store";

export type CartProduct = Pick<Product, "id" | "slug" | "name" | "brand" | "price" | "stock" | "images">;

/** Adds a product to the cart and shows the matching notification. Single source for cart toasts. */
export function useAddToCart() {
  const toast = useToast();

  return useCallback(
    (product: CartProduct, quantity = 1): AddResult => {
      const result = cartActions.add(
        {
          productId: product.id,
          slug: product.slug,
          name: product.name,
          brand: product.brand,
          image: product.images[0]?.url ?? "",
          unitPrice: product.price,
          maxQuantity: product.stock,
        },
        quantity,
      );

      switch (result.status) {
        case "added":
          toast({ tone: "success", title: result.added > 1 ? `Added ${result.added} to cart` : "Added to cart", description: product.name });
          break;
        case "capped":
          toast({ tone: "info", title: `Added ${result.added} to cart`, description: `You can have at most ${result.limit} of this item in your cart.` });
          break;
        case "limit_reached":
          toast({ tone: "error", title: "Cart limit reached", description: `You already have the maximum of ${result.limit} in your cart.` });
          break;
        case "out_of_stock":
          toast({ tone: "error", title: "Out of stock", description: `${product.name} is currently unavailable.` });
          break;
      }
      return result;
    },
    [toast],
  );
}
