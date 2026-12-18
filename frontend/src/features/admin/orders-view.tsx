"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ReceiptText } from "lucide-react";
import { Suspense, useState } from "react";
import { useToast } from "@/components/providers/toast-provider";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate, statusLabel, type OrderStatus } from "@/features/checkout/api";
import { isApiError } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/format";
import { adminApi } from "./api";
import { ConfirmDialog, PageHeader, Pager, Panel, SearchBox, SelectField, SkeletonRows, StatusBadge, TableScroll, rowClasses, tableClasses, tdClasses, thClasses, useListParams } from "./ui";
import { useAdminQuery } from "./use-admin-query";

const STATUS_OPTIONS = Object.keys(statusLabel) as OrderStatus[];

export function OrdersView() {
  return (
    <>
      <PageHeader title="Orders" description="Every order, newest first. Open one to follow it through payment, packing and delivery." />
      <Suspense fallback={<SkeletonRows />}>
        <OrdersTable />
      </Suspense>
    </>
  );
}

function OrdersTable() {
  const { values, page, set, key } = useListParams(["q", "status"] as const);
  const status = STATUS_OPTIONS.includes(values.status as OrderStatus) ? values.status : "";
  const { data, loading, refreshing, error, reload } = useAdminQuery(() => adminApi.orders({ q: values.q || undefined, status: status || undefined, page }), key);
  const filtered = Boolean(values.q || status);

  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-3 p-4">
        <SearchBox value={values.q} onChange={(q) => set({ q })} placeholder="Search order number, email or name" label="Search orders" />
        <SelectField label="Status" value={status} onChange={(e) => set({ status: e.target.value })} className="w-52">
          <option value="">All statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {statusLabel[s].label}
            </option>
          ))}
        </SelectField>
      </div>

      {loading && <SkeletonRows />}
      {error && !data && <ErrorState className="m-5" title="Orders couldn't load" message={error} onRetry={reload} />}
      {data && data.items.length === 0 && (
        <EmptyState
          icon={ReceiptText}
          title={filtered ? "No orders match these filters" : "No orders yet"}
          description={filtered ? "Try a different search or status." : "Orders appear here as soon as customers check out."}
          className="m-5"
          action={filtered ? <ButtonLink href="/admin/orders" variant="secondary" size="sm">Clear filters</ButtonLink> : undefined}
        />
      )}
      {data && data.items.length > 0 && (
        <>
          <TableScroll busy={refreshing}>
            <table className={tableClasses}>
              <caption className="sr-only">Orders</caption>
              <thead>
                <tr>
                  <th scope="col" className={thClasses}>Order</th>
                  <th scope="col" className={thClasses}>Placed</th>
                  <th scope="col" className={thClasses}>Customer</th>
                  <th scope="col" className={cn(thClasses, "text-right")}>Items</th>
                  <th scope="col" className={cn(thClasses, "text-right")}>Total</th>
                  <th scope="col" className={thClasses}>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((o) => (
                  <tr key={o.orderNumber} className={rowClasses}>
                    <td className={tdClasses}>
                      <Link href={`/admin/orders/${o.orderNumber}`} className="font-medium hover:underline">
                        {o.orderNumber}
                      </Link>
                    </td>
                    <td className={cn(tdClasses, "whitespace-nowrap text-muted")}>{formatDate(o.createdAt)}</td>
                    <td className={tdClasses}>
                      <span className="block max-w-56 truncate">{o.customerName}</span>
                      <span className="block max-w-56 truncate text-xs text-muted">{o.contactEmail}</span>
                    </td>
                    <td className={cn(tdClasses, "text-right tabular-nums")}>{o.itemCount}</td>
                    <td className={cn(tdClasses, "text-right font-medium tabular-nums")}>{formatPrice(o.grandTotal)}</td>
                    <td className={tdClasses}>
                      <StatusBadge status={o.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
          <Pager page={data.page} totalPages={data.totalPages} total={data.total} pageSize={data.pageSize} onPage={(p) => set({ page: p })} />
        </>
      )}
    </Panel>
  );
}

// ---------- one order ----------

interface Transition {
  confirm?: { title: string; body: (from: OrderStatus) => string; label: string };
  label: string;
  /** The main forward step gets the dark button; the rest are quieter. */
  primary?: boolean;
}

const TRANSITIONS: Partial<Record<OrderStatus, Transition>> = {
  paid: {
    label: "Mark as paid",
    primary: true,
    confirm: {
      title: "Mark this order as paid?",
      body: () => "Only do this once you have confirmed that the money arrived. The units held for this order are taken out of stock.",
      label: "Mark as paid",
    },
  },
  processing: { label: "Start processing", primary: true },
  shipped: { label: "Mark as shipped", primary: true },
  delivered: { label: "Mark as delivered", primary: true },
  cancelled: {
    label: "Cancel order",
    confirm: {
      title: "Cancel this order?",
      body: () => "The units held for it go back on sale and any coupon use is returned. The customer isn't notified automatically.",
      label: "Cancel order",
    },
  },
  refunded: {
    label: "Mark as refunded",
    confirm: {
      title: "Mark this order as refunded?",
      body: (from) =>
        from === "delivered"
          ? "This only records the refund. The goods were already delivered, so stock isn't changed: add returned items back from the product page after inspecting them. Send the money back through your payment provider."
          : "This only records the refund; send the money back through your payment provider. The order hadn't shipped, so its units return to stock.",
      label: "Mark as refunded",
    },
  },
};

export function OrderDetailView() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const toast = useToast();
  const { data: order, loading, error, reload, setData } = useAdminQuery(() => adminApi.order(orderNumber), orderNumber);
  const [pending, setPending] = useState<OrderStatus | null>(null);
  const [busy, setBusy] = useState(false);

  async function apply(status: OrderStatus) {
    setBusy(true);
    try {
      const updated = await adminApi.setOrderStatus(orderNumber, status);
      setData(() => updated);
      toast({ tone: "success", title: `Order is now ${statusLabel[status].label.toLowerCase()}`, description: orderNumber });
      setPending(null);
    } catch (e) {
      toast({ tone: "error", title: "Couldn't change the status", description: isApiError(e) ? e.message : "Please try again." });
      setPending(null);
      reload(); // another admin may have changed it; show the current state
    } finally {
      setBusy(false);
    }
  }

  const back = (
    <Link href="/admin/orders" className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
      <ArrowLeft className="size-4" aria-hidden /> All orders
    </Link>
  );

  if (error && !order) {
    return (
      <>
        {back}
        {/\bnot found\b/i.test(error) ? (
          <EmptyState icon={ReceiptText} title="Order not found" description={`There is no order ${orderNumber}.`} action={<ButtonLink href="/admin/orders">Back to orders</ButtonLink>} />
        ) : (
          <ErrorState title="This order couldn't load" message={error} onRetry={reload} />
        )}
      </>
    );
  }
  if (loading || !order) {
    return (
      <>
        {back}
        <div aria-busy="true" aria-label="Loading order" className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-72 rounded-card" />
        </div>
      </>
    );
  }

  const confirming = pending ? TRANSITIONS[pending]?.confirm : undefined;

  return (
    <>
      {back}
      <PageHeader
        title={order.orderNumber}
        description={`Placed ${formatDate(order.createdAt)}`}
        actions={
          <>
            <StatusBadge status={order.status} />
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <Panel title="Items">
            <TableScroll>
              <table className={tableClasses}>
                <caption className="sr-only">Items in this order</caption>
                <thead>
                  <tr>
                    <th scope="col" className={thClasses}>Product</th>
                    <th scope="col" className={cn(thClasses, "text-right")}>Price</th>
                    <th scope="col" className={cn(thClasses, "text-right")}>Qty</th>
                    <th scope="col" className={cn(thClasses, "text-right")}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item) => (
                    <tr key={`${item.sku}`} className={rowClasses}>
                      <td className={tdClasses}>
                        {item.productId ? (
                          <Link href={`/admin/products/${item.productId}`} className="font-medium hover:underline">{item.productName}</Link>
                        ) : (
                          <span className="font-medium">{item.productName}</span>
                        )}
                        <span className="block text-xs text-muted">{item.sku}</span>
                      </td>
                      <td className={cn(tdClasses, "text-right tabular-nums")}>{formatPrice(item.unitPrice)}</td>
                      <td className={cn(tdClasses, "text-right tabular-nums")}>{item.quantity}</td>
                      <td className={cn(tdClasses, "text-right font-medium tabular-nums")}>{formatPrice(item.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
            <dl className="space-y-2 border-t border-line px-5 py-4 text-sm">
              <Row label="Subtotal" value={formatPrice(order.subtotal)} />
              {order.discountTotal > 0 && <Row label={order.couponCode ? `Discount (${order.couponCode})` : "Discount"} value={`−${formatPrice(order.discountTotal)}`} />}
              <Row label="Shipping" value={order.shippingTotal > 0 ? formatPrice(order.shippingTotal) : "Free"} />
              <div className="flex items-baseline justify-between border-t border-line pt-3 font-display text-lg font-semibold">
                <dt>Total</dt>
                <dd className="tabular-nums">{formatPrice(order.grandTotal)}</dd>
              </div>
            </dl>
          </Panel>

          <Panel title="Timeline">
            <ol className="space-y-3 p-5 text-sm">
              <li>Placed · <span className="text-muted">{formatDate(order.createdAt)}</span></li>
              {order.paidAt && <li>Paid · <span className="text-muted">{formatDate(order.paidAt)}</span></li>}
              {order.cancelledAt && <li>Cancelled · <span className="text-muted">{formatDate(order.cancelledAt)}</span></li>}
              <li className="text-muted">Now: {statusLabel[order.status]?.label ?? order.status}</li>
            </ol>
          </Panel>
        </div>

        <aside className="space-y-6">
          <Panel title="Update status">
            <div className="space-y-2 p-5">
              {order.nextStatuses.length === 0 ? (
                <p className="text-sm text-muted">
                  {order.status === "payment_failed" ? "The payment failed. The customer can place the order again." : "This order is closed, so its status can't change."}
                </p>
              ) : (
                order.nextStatuses.map((status) => {
                  const t = TRANSITIONS[status];
                  if (!t) return null;
                  return (
                    <Button
                      key={status}
                      variant={t.primary ? "primary" : "secondary"}
                      className="w-full"
                      disabled={busy}
                      onClick={() => (t.confirm ? setPending(status) : void apply(status))}
                    >
                      {t.label}
                    </Button>
                  );
                })
              )}
            </div>
          </Panel>

          <Panel title="Customer">
            <div className="space-y-1 p-5 text-sm">
              <p className="font-medium">{order.shippingAddress.fullName}</p>
              <p className="text-muted">{order.contactEmail}</p>
              <p className="text-muted">{order.contactPhone}</p>
              {order.customer ? (
                <Link href={`/admin/customers?q=${encodeURIComponent(order.customer.email)}`} className="inline-block pt-2 text-sm font-medium hover:underline">
                  View account
                </Link>
              ) : (
                <p className="pt-2 text-xs text-subtle">The account was deleted.</p>
              )}
            </div>
          </Panel>

          <Panel title="Ship to">
            <address className="space-y-0.5 p-5 text-sm not-italic text-muted">
              <p className="font-medium text-ink">{order.shippingAddress.fullName}</p>
              <p>{order.shippingAddress.line1}</p>
              {order.shippingAddress.line2 && <p>{order.shippingAddress.line2}</p>}
              <p>
                {order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.postalCode}
              </p>
              <p>{order.shippingAddress.phone}</p>
            </address>
          </Panel>
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(confirming)}
        title={confirming?.title ?? ""}
        description={pending ? confirming?.body(order.status) : ""}
        confirmLabel={confirming?.label ?? "Confirm"}
        busy={busy}
        onCancel={() => setPending(null)}
        onConfirm={() => pending && void apply(pending)}
      />
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

