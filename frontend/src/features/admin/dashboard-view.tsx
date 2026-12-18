"use client";

import Link from "next/link";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Clock, Minus, PackageX } from "lucide-react";
import { Suspense } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate, statusLabel } from "@/features/checkout/api";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/format";
import { adminApi } from "./api";
import { BarList, RevenueChart } from "./charts";
import { PageHeader, Panel, StatusBadge, useListParams } from "./ui";
import { useAdminQuery } from "./use-admin-query";

const RANGES = [7, 30, 90] as const;

export function DashboardView() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

function Dashboard() {
  const { values, set } = useListParams(["days"] as const);
  const days = RANGES.find((r) => String(r) === values.days) ?? 30;
  const { data, loading, refreshing, error, reload } = useAdminQuery(() => adminApi.dashboard(days), String(days));

  const picker = (
    <div role="group" aria-label="Period" className="inline-flex rounded-pill border border-line bg-surface p-1">
      {RANGES.map((r) => (
        <button
          key={r}
          type="button"
          aria-pressed={r === days}
          onClick={() => set({ days: r === 30 ? undefined : r })}
          className={cn(
            "rounded-pill px-3.5 py-1.5 text-sm font-medium transition-colors",
            r === days ? "bg-contrast text-on-contrast" : "text-muted hover:text-ink",
          )}
        >
          Last {r} days
        </button>
      ))}
    </div>
  );

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Revenue counts paid, processing, shipped and delivered orders. Days follow India time (IST)."
        actions={picker}
      />
      {loading && <DashboardSkeleton />}
      {error && !data && <ErrorState title="The dashboard couldn't load" message={error} onRetry={reload} />}
      {data && (
        <div className={cn("space-y-6 transition-opacity duration-200", refreshing && "opacity-60")}>
          {error && <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}

          <Panel className="p-5 sm:p-6">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm text-muted">Revenue, last {data.days} days</p>
                {/* The one hero figure on this page. */}
                <p className="mt-1 font-display text-5xl font-semibold tracking-tight">{formatPrice(data.kpis.revenue)}</p>
              </div>
              <Delta current={data.kpis.revenue} previous={data.kpis.revenuePrevious} days={data.days} />
            </div>
            <RevenueChart series={data.series} busy={refreshing} />
          </Panel>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Orders" value={String(data.kpis.orders)} delta={<Delta current={data.kpis.orders} previous={data.kpis.ordersPrevious} days={data.days} compact />} />
            <Stat label="Average order value" value={data.kpis.orders ? formatPrice(data.kpis.averageOrderValue) : "–"} note={data.kpis.orders ? undefined : "No orders yet"} />
            <Stat label="New customers" value={String(data.kpis.newCustomers)} delta={<Delta current={data.kpis.newCustomers} previous={data.kpis.newCustomersPrevious} days={data.days} compact />} />
            <Link
              href="/admin/orders?status=pending_payment"
              className="group rounded-card border border-line bg-surface p-5 transition-colors hover:border-line-strong"
            >
              <p className="text-sm text-muted">Awaiting payment</p>
              <p className="mt-2 flex items-center gap-2 font-display text-3xl font-semibold tracking-tight">
                {data.kpis.awaitingPayment}
                {data.kpis.awaitingPayment > 0 && <Clock className="size-5 text-warning" aria-hidden />}
              </p>
              <p className="mt-1.5 text-xs text-muted group-hover:text-ink">Unpaid orders, all time. View them →</p>
            </Link>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Top products" action={<span className="text-xs text-muted">Units sold</span>}>
              <BarList
                emptyText="Sold products appear here."
                rows={data.topProducts.map((p) => ({
                  key: p.sku,
                  label: p.productId ? <Link href={`/admin/products/${p.productId}`} className="hover:underline">{p.name}</Link> : p.name,
                  value: p.units,
                  display: `${p.units} ${p.units === 1 ? "unit" : "units"}`,
                  detail: `${p.name}: ${p.units} sold, ${formatPrice(p.revenue)} in sales`,
                }))}
              />
            </Panel>
            <Panel title="Orders by status" action={<span className="text-xs text-muted">Placed in this period</span>}>
              <BarList
                tone="ink"
                emptyText="No orders were placed in this period."
                rows={data.statusCounts.map((s) => ({
                  key: s.status,
                  label: statusLabel[s.status]?.label ?? s.status,
                  value: s.count,
                  display: String(s.count),
                  detail: `${statusLabel[s.status]?.label ?? s.status}: ${s.count} ${s.count === 1 ? "order" : "orders"}`,
                }))}
              />
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Needs restocking" action={<span className="text-xs text-muted">10 or fewer available</span>}>
              {data.lowStock.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-muted">Every active product has healthy stock.</p>
              ) : (
                <ul>
                  {data.lowStock.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 first:border-t-0">
                      <Link href={`/admin/products/${p.id}`} className="min-w-0 hover:underline">
                        <p className="truncate text-sm font-medium">{p.name}</p>
                        <p className="text-xs text-muted">{p.sku}</p>
                      </Link>
                      <span className={cn("inline-flex shrink-0 items-center gap-1.5 text-sm font-medium tabular-nums", p.available === 0 ? "text-danger" : "text-warning")}>
                        {p.available === 0 ? <PackageX className="size-4" aria-hidden /> : <AlertTriangle className="size-4" aria-hidden />}
                        {p.available === 0 ? "Out of stock" : `${p.available} left`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel title="Recent orders" action={<Link href="/admin/orders" className="text-sm font-medium hover:underline">View all</Link>}>
              {data.recentOrders.length === 0 ? (
                <EmptyState icon={Clock} title="No orders yet" description="New orders show up here." className="m-5 border-0" />
              ) : (
                <ul>
                  {data.recentOrders.map((o) => (
                    <li key={o.orderNumber} className="border-t border-line first:border-t-0">
                      <Link href={`/admin/orders/${o.orderNumber}`} className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-canvas/60">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{o.customer}</p>
                          <p className="text-xs text-muted">
                            {o.orderNumber} · {formatDate(o.createdAt)}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span className="text-sm font-medium tabular-nums">{formatPrice(o.grandTotal)}</span>
                          <StatusBadge status={o.status} />
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}

function Stat({ label, value, delta, note }: { label: string; value: string; delta?: React.ReactNode; note?: string }) {
  return (
    <div className="rounded-card border border-line bg-surface p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-2 font-display text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
      <div className="mt-1.5 min-h-5 text-xs text-muted">{delta ?? note}</div>
    </div>
  );
}

/** Change against the previous period of the same length. More is good for every figure shown here. */
function Delta({ current, previous, days, compact }: { current: number; previous: number; days: number; compact?: boolean }) {
  const period = `previous ${days} days`;
  if (previous === 0 && current === 0) return <span className="text-xs text-muted">{compact ? "Same as before" : `No sales in the ${period} either`}</span>;
  if (previous === 0) return <span className="text-xs text-muted">{compact ? "Up from none" : `Up from nothing in the ${period}`}</span>;
  const change = ((current - previous) / previous) * 100;
  const rounded = Math.round(Math.abs(change));
  const Icon = rounded === 0 ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight;
  const tone = rounded === 0 ? "text-muted" : change > 0 ? "text-success" : "text-danger";
  return (
    <span className={cn("inline-flex items-center gap-1 text-sm font-medium", compact && "text-xs", tone)}>
      <Icon className="size-4" aria-hidden />
      {rounded === 0 ? "No change" : `${rounded}% ${change > 0 ? "up" : "down"}`}
      <span className="font-normal text-muted"> vs {period}</span>
    </span>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard" className="space-y-6">
      <Skeleton className="h-96 rounded-card" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-card" />
        ))}
      </div>
    </div>
  );
}
