"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/section-heading";
import { internalApi } from "@/lib/api/internal";
import { recentlyViewed, useRecentlyViewed } from "../../recently-viewed";
import type { Product } from "../../types";
import { ProductCard } from "../product-card";
import { ProductGridSkeleton } from "../product-grid";

/** Records this product as viewed. Renders nothing. */
export function RecordView({ slug }: { slug: string }) {
  useEffect(() => recentlyViewed.record(slug), [slug]);
  return null;
}

type State = { key: string; status: "loading" | "error" } | { key: string; status: "ready"; items: Product[] };

/** Products this visitor viewed before (stored on the device), with prices fetched fresh. */
export function RecentlyViewed({ excludeSlug }: { excludeSlug: string }) {
  const slugs = useRecentlyViewed().filter((s) => s !== excludeSlug).slice(0, 4);
  const key = slugs.join(",");
  const [state, setState] = useState<State | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const query = new URLSearchParams(key.split(",").map((s) => ["slug", s]));
    internalApi<{ items: Product[] }>("/products", { query, signal: controller.signal })
      .then(({ items }) => setState({ key, status: "ready", items }))
      .catch(() => !controller.signal.aborted && setState({ key, status: "error" }));
    return () => controller.abort();
  }, [key, attempt]);

  if (!key) return null;
  const current = state?.key === key ? state : { key, status: "loading" as const };
  if (current.status === "ready" && current.items.length === 0) return null;

  return (
    <section aria-labelledby="recent-title" className="border-t border-line pt-16 lg:pt-20">
      <div className="flex items-start justify-between gap-4">
        <SectionHeading id="recent-title" eyebrow="Your history" title="Recently viewed" />
        <Button variant="ghost" size="sm" onClick={() => recentlyViewed.clear()}>Clear</Button>
      </div>
      {current.status === "loading" && <ProductGridSkeleton count={Math.min(4, slugs.length)} />}
      {current.status === "error" && (
        <div className="flex items-center gap-4 rounded-card border border-line bg-surface p-5 text-sm text-muted">
          Couldn&apos;t load your recently viewed products.
          <Button variant="secondary" size="sm" onClick={() => { setState(null); setAttempt((a) => a + 1); }}>Try again</Button>
        </div>
      )}
      {current.status === "ready" && (
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {current.items.map((p) => (
            <li key={p.id}><ProductCard product={p} /></li>
          ))}
        </ul>
      )}
    </section>
  );
}
