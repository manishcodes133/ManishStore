"use client";

import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ShoppingBag, Trash2, X } from "lucide-react";
import { useCallback } from "react";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { formatPrice } from "@/lib/format";
import { site } from "@/lib/site";
import { useDismissable } from "@/lib/use-dismissable";
import { cartActions, lineLimit, useCartLines, useCartSubtotal } from "../store";

export function CartDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const lines = useCartLines();
  const subtotal = useCartSubtotal();
  const close = useCallback(() => onClose(), [onClose]);
  useDismissable(open, close);

  const remainingForFreeDelivery = site.freeDeliveryThreshold - subtotal;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="cart-title">
          <motion.div className="absolute inset-0 bg-ink/40" onClick={close} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 380, damping: 38 }}
            className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-surface shadow-lift"
          >
            <div className="flex items-center justify-between border-b border-line px-6 py-5">
              <h2 id="cart-title" className="font-display text-lg font-semibold">
                Your cart {lines.length > 0 && <span className="text-subtle">({lines.length})</span>}
              </h2>
              <IconButton label="Close cart" onClick={close}>
                <X className="size-5" aria-hidden />
              </IconButton>
            </div>

            {lines.length === 0 ? (
              <div className="flex flex-1 items-center p-6">
                <EmptyState
                  className="w-full"
                  icon={ShoppingBag}
                  title="Your cart is empty"
                  description="Browse the catalogue and add something you like."
                  action={<ButtonLink href="/products" onClick={close}>Start shopping</ButtonLink>}
                />
              </div>
            ) : (
              <>
                <ul className="flex-1 divide-y divide-line overflow-y-auto px-6">
                  {lines.map((line) => (
                    <li key={line.productId} className="flex gap-4 py-5">
                      <div className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-canvas">
                        {line.image && <Image src={line.image} alt="" fill sizes="80px" className="object-contain p-2" />}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs text-muted">{line.brand}</p>
                            <Link href={`/products/${line.slug}`} onClick={close} className="line-clamp-2 text-sm font-medium hover:underline">
                              {line.name}
                            </Link>
                          </div>
                          <IconButton label={`Remove ${line.name}`} className="-mt-1 -mr-2 size-8 text-subtle hover:text-danger" onClick={() => cartActions.remove(line.productId)}>
                            <Trash2 className="size-4" aria-hidden />
                          </IconButton>
                        </div>
                        <div className="mt-auto flex items-center justify-between pt-3">
                          <QuantityStepper
                            value={line.quantity}
                            max={lineLimit(line.maxQuantity)}
                            onChange={(q) => cartActions.setQuantity(line.productId, q)}
                            label={`Quantity of ${line.name}`}
                          />
                          <p className="text-sm font-semibold tabular-nums">{formatPrice(line.unitPrice * line.quantity)}</p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="space-y-4 border-t border-line px-6 py-5">
                  <p className="rounded-xl bg-canvas px-4 py-3 text-xs text-muted">
                    {remainingForFreeDelivery > 0
                      ? <>Add <span className="font-semibold text-ink">{formatPrice(remainingForFreeDelivery)}</span> more for free delivery.</>
                      : "Your order qualifies for free delivery."}
                  </p>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted">Subtotal</span>
                    <span className="font-display text-xl font-semibold tabular-nums">{formatPrice(subtotal)}</span>
                  </div>
                  <Button className="w-full" size="lg" disabled>Checkout opens soon</Button>
                  <p className="text-center text-xs text-subtle">Your cart is saved on this device. Taxes, delivery and the final total are confirmed at checkout.</p>
                </div>
              </>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
