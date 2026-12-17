"use client";

import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, ShoppingBag, Trash2, X } from "lucide-react";
import { useCallback } from "react";
import { useToast } from "@/components/providers/toast-provider";
import { ButtonLink, IconButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { useSession } from "@/features/auth/session";
import { isApiError } from "@/lib/api/errors";
import { formatPrice } from "@/lib/format";
import { site } from "@/lib/site";
import { useDismissable } from "@/lib/use-dismissable";
import { cartActions, useCartLines, useCartStatus, useCartSubtotal } from "../store";

export function CartDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const lines = useCartLines();
  const subtotal = useCartSubtotal();
  const status = useCartStatus();
  const { user } = useSession();
  const toast = useToast();
  const close = useCallback(() => onClose(), [onClose]);
  useDismissable(open, close);

  const needsAttention = lines.some((l) => l.hasIssue);
  const run = (change: Promise<unknown>) =>
    change.catch((error) =>
      toast({ tone: "error", title: "Couldn't update your cart", description: isApiError(error) ? error.message : "Please try again." }),
    );

  const remainingForFreeDelivery = site.freeDeliveryThreshold - subtotal;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="cart-title">
          <motion.div className="absolute inset-0 bg-scrim" onClick={close} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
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

            {status === "error" && lines.length === 0 ? (
              <div className="flex flex-1 items-center p-6">
                <EmptyState
                  className="w-full"
                  icon={AlertCircle}
                  title="Couldn't load your cart"
                  description="The store service isn't responding. Check your connection and try again."
                  action={<button type="button" className="text-sm font-medium underline" onClick={() => cartActions.load()}>Try again</button>}
                />
              </div>
            ) : lines.length === 0 ? (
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
                          <IconButton label={`Remove ${line.name}`} className="-mt-1 -mr-2 size-8 text-subtle hover:text-danger" onClick={() => run(cartActions.remove(line.productId))}>
                            <Trash2 className="size-4" aria-hidden />
                          </IconButton>
                        </div>
                        {line.hasIssue && (
                          <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-danger">
                            <AlertCircle className="size-3.5 shrink-0" aria-hidden />
                            {line.maxQuantity === 0 ? "No longer available. Remove it to check out." : `Only ${line.maxQuantity} available. Lower the quantity to check out.`}
                          </p>
                        )}
                        <div className="mt-auto flex items-center justify-between pt-3">
                          {line.maxQuantity > 0 ? (
                            <QuantityStepper
                              value={line.quantity}
                              max={Math.max(line.quantity, line.maxQuantity)}
                              onChange={(q) => run(cartActions.setQuantity(line.productId, q))}
                              label={`Quantity of ${line.name}`}
                            />
                          ) : (
                            <span className="text-sm text-muted">Qty {line.quantity}</span>
                          )}
                          <p className="text-sm font-semibold tabular-nums">{formatPrice(line.lineTotal)}</p>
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
                  {needsAttention ? (
                    <p className="rounded-xl bg-danger-soft px-4 py-3 text-center text-sm font-medium text-danger">Fix the items marked above to check out.</p>
                  ) : (
                    <ButtonLink href="/checkout" className="w-full" size="lg" onClick={close}>
                      Checkout
                    </ButtonLink>
                  )}
                  <p className="text-center text-xs text-subtle">
                    {user ? "Your cart is saved to your account." : "Your cart is saved in this browser. Sign in to keep it on every device."} Discounts and the final total are confirmed at checkout.
                  </p>
                </div>
              </>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
