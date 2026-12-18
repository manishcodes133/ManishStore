"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/format";

const compactRupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact", maximumFractionDigits: 1 });
const dayFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const longDayFormat = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
// Dates arrive as plain calendar days ("2026-12-17"); format them in UTC so the browser's time zone can't shift them.
const asDay = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** Tracks an element's width so the SVG can be drawn at its real size (text stays crisp, never stretched). */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Rounds up to 1, 2 or 5 × a power of ten, so axis ticks land on clean numbers. */
function niceMax(value: number) {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 5, 10].find((s) => s * power >= value)!;
  return step * power;
}

export interface RevenuePoint {
  date: string;
  revenue: number;
  orders: number;
}

const HEIGHT = 264;
const MARGIN = { top: 16, right: 16, bottom: 30, left: 56 };

/**
 * Daily revenue as a single-series area chart. A hairline crosshair snaps to the nearest day and one tooltip
 * gives that day's revenue and order count; arrow keys do the same from the keyboard. "View as table" shows the
 * same numbers as text, so nothing depends on hovering.
 */
export function RevenueChart({ series, busy }: { series: RevenuePoint[]; busy?: boolean }) {
  const [wrapper, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);
  const titleId = useId();

  const n = series.length;
  const total = useMemo(() => series.reduce((sum, p) => sum + p.revenue, 0), [series]);
  const max = niceMax(Math.max(0, ...series.map((p) => p.revenue)));
  const plotW = Math.max(0, width - MARGIN.left - MARGIN.right);
  const plotH = HEIGHT - MARGIN.top - MARGIN.bottom;
  const x = (i: number) => MARGIN.left + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2);
  const y = (value: number) => MARGIN.top + plotH - (value / max) * plotH;

  const line = series.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.revenue).toFixed(1)}`).join(" ");
  const area = n ? `${line} L${x(n - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z` : "";
  const ticks = [0, 1, 2, 3].map((t) => (max / 3) * t);
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 84))));
  const last = n - 1;
  const shown = active ?? last; // the end dot is the resting state; hovering moves it

  function onPointerMove(e: PointerEvent<SVGRectElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const ratio = plotW > 0 ? (e.clientX - box.left) / box.width : 0;
    setActive(Math.max(0, Math.min(last, Math.round(ratio * last))));
  }
  function onKeyDown(e: KeyboardEvent<SVGSVGElement>) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key as "ArrowLeft" | "ArrowRight"];
    if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(last);
    else if (step) setActive(Math.max(0, Math.min(last, (active ?? last) + step)));
    else return;
    e.preventDefault();
  }

  if (asTable) {
    return (
      <div>
        <div className="mb-3 flex justify-end">
          <button type="button" onClick={() => setAsTable(false)} className="text-sm font-medium text-muted underline-offset-2 hover:text-ink hover:underline">
            View as chart
          </button>
        </div>
        <div className="max-h-72 overflow-auto rounded-xl border border-line">
          <table className="w-full text-sm">
            <caption className="sr-only">Daily revenue and orders</caption>
            <thead className="sticky top-0 bg-surface text-left text-xs text-muted">
              <tr>
                <th className="px-4 py-2 font-medium">Day</th>
                <th className="px-4 py-2 text-right font-medium">Orders</th>
                <th className="px-4 py-2 text-right font-medium">Revenue</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {[...series].reverse().map((p) => (
                <tr key={p.date} className="border-t border-line">
                  <td className="px-4 py-2">{longDayFormat.format(asDay(p.date))}</td>
                  <td className="px-4 py-2 text-right">{p.orders}</td>
                  <td className="px-4 py-2 text-right">{formatPrice(p.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  const point = series[shown];
  const tipLeft = point ? Math.min(Math.max(x(shown), 90), Math.max(90, width - 90)) : 0;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <p id={titleId} className="text-xs text-muted">
          Daily revenue, last {n} days
        </p>
        <button type="button" onClick={() => setAsTable(true)} className="text-sm font-medium text-muted underline-offset-2 hover:text-ink hover:underline">
          View as table
        </button>
      </div>
      <div ref={wrapper} className={cn("relative transition-opacity duration-200", busy && "opacity-60")} style={{ height: HEIGHT }}>
        {width > 0 && n > 0 && (
          <svg
            width={width}
            height={HEIGHT}
            role="group"
            aria-labelledby={titleId}
            tabIndex={0}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
            className="block overflow-visible rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={MARGIN.left} x2={width - MARGIN.right} y1={y(t)} y2={y(t)} className="stroke-line" strokeWidth={1} />
                <text x={MARGIN.left - 10} y={y(t)} textAnchor="end" dominantBaseline="middle" className="fill-muted text-[11px] tabular-nums">
                  {t === 0 ? "₹0" : compactRupees.format(t)}
                </text>
              </g>
            ))}
            {series.map((p, i) =>
              i % labelEvery === 0 || i === last ? (
                <text key={p.date} x={x(i)} y={HEIGHT - 8} textAnchor={i === 0 ? "start" : i === last ? "end" : "middle"} className="fill-muted text-[11px]">
                  {dayFormat.format(asDay(p.date))}
                </text>
              ) : null,
            )}

            <path d={area} className="fill-signal" opacity={0.1} />
            <path d={line} fill="none" className="stroke-signal" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

            {active !== null && <line x1={x(active)} x2={x(active)} y1={MARGIN.top} y2={y(0)} className="stroke-line-strong" strokeWidth={1} />}
            {point && <circle cx={x(shown)} cy={y(point.revenue)} r={5} className="fill-signal stroke-surface" strokeWidth={2} />}

            {/* A wide transparent target, so the pointer only has to be near a day, never on the line. */}
            <rect x={MARGIN.left} y={MARGIN.top} width={plotW} height={plotH} fill="transparent" onPointerMove={onPointerMove} onPointerLeave={() => setActive(null)} />
          </svg>
        )}
        {point && active !== null && (
          <div
            role="status"
            className="pointer-events-none absolute z-10 w-44 -translate-x-1/2 rounded-xl border border-line bg-surface px-3 py-2 shadow-lift"
            style={{ left: tipLeft, top: Math.max(0, y(point.revenue) - 76) }}
          >
            <p className="text-xs text-muted">{longDayFormat.format(asDay(point.date))}</p>
            <p className="mt-0.5 flex items-center gap-2 font-display text-base font-semibold tabular-nums">
              <span aria-hidden className="h-0.5 w-3 rounded-pill bg-signal" />
              {formatPrice(point.revenue)}
            </p>
            <p className="text-xs text-muted">
              {point.orders} {point.orders === 1 ? "order" : "orders"}
            </p>
          </div>
        )}
        {total === 0 && width > 0 && (
          <p className="pointer-events-none absolute inset-x-0 top-[40%] text-center text-sm text-muted">No sales in this period yet.</p>
        )}
      </div>
    </div>
  );
}

export interface BarRow {
  key: string;
  label: ReactNode;
  /** The one number printed at the bar's tip. */
  value: number;
  display: string;
  /** Longer description for the native tooltip and screen readers. */
  detail: string;
}

/** Ranked horizontal bars on one baseline, one hue, each labelled at its tip. Longer bars mean more. */
export function BarList({ rows, tone = "signal", emptyText }: { rows: BarRow[]; tone?: "signal" | "ink"; emptyText: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <p className="px-5 py-10 text-center text-sm text-muted">{emptyText}</p>;
  return (
    <ul className="space-y-4 p-5">
      {rows.map((row) => (
        <li key={row.key} title={row.detail} className="group">
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{row.label}</span>
            <span className="shrink-0 font-medium tabular-nums">{row.display}</span>
          </div>
          <div className="h-2 rounded-r-[4px] bg-sunken" role="img" aria-label={row.detail}>
            <div
              className={cn("h-full rounded-r-[4px] transition-opacity group-hover:opacity-80", tone === "signal" ? "bg-signal" : "bg-contrast")}
              style={{ width: `${Math.max(2, (row.value / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
