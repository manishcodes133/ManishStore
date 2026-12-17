"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { CheckCircle2, ChevronRight, Package } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { cartActions } from "@/features/cart/store";
import { isApiError } from "@/lib/api/errors";
import { formatPrice } from "@/lib/format";
import { checkoutApi, formatDate, statusLabel, type Order, type OrderSummary } from "./api";
import { useRequireUser } from "./use-require-user";

function StatusBadge({ status }: { status: Order["status"] }) {
  const { label, tone } = statusLabel[status] ?? { label: status, tone: "neutral" as const };
  return <Badge tone={tone}>{label}</Badge>;
}

export function OrdersList() {
  const { user } = useRequireUser();
  const [orders, setOrders] = useState<OrderSummary[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    checkoutApi.orders().then(setOrders, () => setFailed(true));
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    checkoutApi.orders().then(
      (o) => !cancelled && setOrders(o),
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (failed) return <ErrorState message="We couldn't load your orders. Please try again." onRetry={load} />;
  if (!orders) return <ListSkeleton />;
  if (orders.length === 0) {
    return (
      <EmptyState
        icon={Package}
        title="No orders yet"
        description="When you place an order, it shows up here with its status."
        action={<ButtonLink href="/products">Start shopping</ButtonLink>}
      />
    );
  }

  return (
    <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
      {orders.map((o) => (
        <li key={o.orderNumber}>
          <Link href={`/orders/${o.orderNumber}`} className="group flex items-center gap-4 px-5 py-5 transition-colors hover:bg-sunken/60 sm:px-6">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <p className="font-mono text-sm font-semibold">{o.orderNumber}</p>
                <StatusBadge status={o.status} />
              </div>
              <p className="mt-1 text-sm text-muted">
                {formatDate(o.createdAt)} · {o.itemCount} {o.itemCount === 1 ? "item" : "items"}
              </p>
            </div>
            <p className="font-display font-semibold tabular-nums">{formatPrice(o.grandTotal)}</p>
            <ChevronRight className="size-4 text-subtle transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function OrderDetail() {
  const { user } = useRequireUser();
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const justPlaced = useSearchParams().get("placed") === "1";
  const toast = useToast();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<"not_found" | "failed" | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    checkoutApi.order(orderNumber).then(
      (o) => !cancelled && setOrder(o),
      (e) => !cancelled && setError(isApiError(e) && e.status === 404 ? "not_found" : "failed"),
    );
    return () => {
      cancelled = true;
    };
  }, [user, orderNumber]);

  async function cancel() {
    setCancelling(true);
    try {
      setOrder(await checkoutApi.cancel(orderNumber));
      setConfirmCancel(false);
      toast({ tone: "info", title: "Order cancelled", description: "The items have been released." });
      void cartActions.load();
    } catch (e) {
      toast({ tone: "error", title: "Couldn't cancel the order", description: isApiError(e) ? e.message : "Please try again." });
    } finally {
      setCancelling(false);
    }
  }

  if (error === "not_found") {
    return (
      <EmptyState icon={Package} title="Order not found" description="It may belong to a different account." action={<ButtonLink href="/orders">Your orders</ButtonLink>} />
    );
  }
  if (error) return <ErrorState message="We couldn't load this order. Please try again." onRetry={() => window.location.reload()} />;
  if (!order) return <ListSkeleton />;

  const a = order.shippingAddress;

  return (
    <div className="space-y-8">
      {justPlaced && order.status === "pending_payment" && (
        <div role="status" className="flex gap-4 rounded-card border border-success/25 bg-success-soft p-6">
          <CheckCircle2 className="size-6 shrink-0 text-success" aria-hidden />
          <div>
            <p className="font-display text-lg font-semibold">Thank you, your order is placed</p>
            <p className="mt-1 text-sm text-muted">
              We&apos;ve reserved your items. Online payment is coming in the next update; we&apos;ll keep this order ready until then.
            </p>
          </div>
        </div>
      )}

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-semibold">{order.orderNumber}</h1>
            <StatusBadge status={order.status} />
          </div>
          <p className="mt-2 text-sm text-muted">Placed {formatDate(order.createdAt)}</p>
          {order.cancelledAt && <p className="text-sm text-muted">Cancelled {formatDate(order.cancelledAt)}</p>}
        </div>
        {order.status === "pending_payment" &&
          (confirmCancel ? (
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted">Cancel this order?</span>
              <Button size="sm" variant="secondary" onClick={() => setConfirmCancel(false)} disabled={cancelling}>
                Keep it
              </Button>
              <Button size="sm" className="bg-danger text-white hover:bg-danger/90" onClick={cancel} disabled={cancelling} aria-busy={cancelling}>
                {cancelling ? "Cancelling…" : "Yes, cancel"}
              </Button>
            </div>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => setConfirmCancel(true)}>
              Cancel order
            </Button>
          ))}
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-labelledby="items-title" className="rounded-card border border-line bg-surface p-6">
          <h2 id="items-title" className="font-display text-lg font-semibold">Items</h2>
          <ul className="mt-3 divide-y divide-line">
            {order.items.map((item) => (
              <li key={item.sku} className="flex items-baseline justify-between gap-4 py-3.5 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{item.productName}</p>
                  <p className="text-xs text-muted">
                    {item.quantity} × {formatPrice(item.unitPrice)} · SKU {item.sku}
                  </p>
                </div>
                <p className="font-medium tabular-nums">{formatPrice(item.lineTotal)}</p>
              </li>
            ))}
          </ul>
          <dl className="mt-2 space-y-2 border-t border-line pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted">Subtotal</dt>
              <dd className="tabular-nums">{formatPrice(order.subtotal)}</dd>
            </div>
            {order.discountTotal > 0 && (
              <div className="flex justify-between text-success">
                <dt>Discount{order.couponCode ? ` (${order.couponCode})` : ""}</dt>
                <dd className="tabular-nums">−{formatPrice(order.discountTotal)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-muted">Delivery</dt>
              <dd className="tabular-nums">{order.shippingTotal === 0 ? "Free" : formatPrice(order.shippingTotal)}</dd>
            </div>
            <div className="flex items-baseline justify-between border-t border-line pt-3">
              <dt className="font-medium">Total</dt>
              <dd className="font-display text-xl font-semibold tabular-nums">{formatPrice(order.grandTotal)}</dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="delivery-title" className="rounded-card border border-line bg-surface p-6 text-sm">
          <h2 id="delivery-title" className="font-display text-lg font-semibold">Delivery</h2>
          <address className="mt-3 leading-relaxed not-italic text-muted">
            <span className="font-medium text-ink">{a.fullName}</span>
            <br />
            {a.line1}
            {a.line2 && (
              <>
                <br />
                {a.line2}
              </>
            )}
            <br />
            {a.city}, {a.state} {a.postalCode}
            <br />
            {a.phone}
          </address>
          <p className="mt-4 border-t border-line pt-4 text-xs text-muted">Updates are sent to {order.contactEmail}.</p>
        </section>
      </div>

      <Link href="/orders" className="inline-block text-sm font-medium text-muted underline underline-offset-4 hover:text-ink">
        ← All orders
      </Link>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-3">
      <Skeleton className="h-20 rounded-card" />
      <Skeleton className="h-20 rounded-card" />
      <Skeleton className="h-20 rounded-card" />
    </div>
  );
}
