"use client";

import Image from "next/image";
import Link from "next/link";
import { Plus, ShoppingBag } from "lucide-react";
import { Fragment, useState } from "react";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { cartActions } from "@/features/cart/store";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { Product } from "../../types";

/** The current product plus curated add-ons, with a running total and one button to add the selection. */
export function PairsWellWith({ product, addons }: { product: Product; addons: Product[] }) {
  const toast = useToast();
  const items = [product, ...addons];
  const [selected, setSelected] = useState(() => new Set(items.map((p) => p.id)));
  const [busy, setBusy] = useState(false);

  const chosen = items.filter((p) => selected.has(p.id));
  const total = chosen.reduce((sum, p) => sum + p.price, 0);

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function addSelected() {
    setBusy(true);
    try {
      let added = 0;
      const failed: string[] = [];
      for (const p of chosen) {
        const result = await cartActions.add(p.id, 1);
        if (result.status === "added" || result.status === "capped") added += result.added;
        else failed.push(p.name);
      }
      if (added > 0) toast({ tone: "success", title: `Added ${added} ${added === 1 ? "item" : "items"} to cart`, description: failed.length ? `Not added: ${failed.join(", ")}` : undefined });
      else toast({ tone: "error", title: "Nothing was added", description: "These items are already at their cart limit or unavailable." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6 rounded-card border border-line bg-surface p-5 sm:p-6 xl:flex-row xl:items-center xl:gap-10">
      <ul className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-stretch">
        {items.map((p, i) => {
          const on = selected.has(p.id);
          return (
            <Fragment key={p.id}>
              {i > 0 && (
                <li aria-hidden className="flex items-center justify-center text-subtle">
                  <Plus className="size-4" />
                </li>
              )}
              <li className="flex-1">
                <label
                  className={cn(
                    "flex h-full cursor-pointer gap-3 rounded-xl border p-3 transition-colors sm:flex-col",
                    on ? "border-line-strong bg-canvas" : "border-line opacity-60 hover:opacity-100",
                  )}
                >
                  <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-canvas sm:aspect-[5/4] sm:size-auto sm:w-full">
                    {p.images[0] && <Image src={p.images[0].url} alt="" fill sizes="160px" className="object-contain p-2" />}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex items-start gap-2">
                      <input type="checkbox" checked={on} onChange={() => toggle(p.id)} className="mt-0.5 size-4 shrink-0 accent-[var(--color-contrast)]" />
                      <span className="text-sm leading-snug font-medium">
                        {i === 0 ? <span className="text-muted">This item: </span> : null}
                        {p.name}
                      </span>
                    </span>
                    <span className="pl-6 font-display text-sm font-semibold">{formatPrice(p.price)}</span>
                    {i > 0 && (
                      <Link href={`/products/${p.slug}`} className="pl-6 text-xs text-muted underline-offset-2 hover:text-ink hover:underline">
                        View details
                      </Link>
                    )}
                  </div>
                </label>
              </li>
            </Fragment>
          );
        })}
      </ul>

      <div className="flex flex-col gap-3 border-t border-line pt-5 xl:w-56 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-8">
        <p className="text-sm text-muted">
          Total for {chosen.length} {chosen.length === 1 ? "item" : "items"}
          <span className="mt-1 block font-display text-2xl font-semibold text-ink">{formatPrice(total)}</span>
        </p>
        <Button onClick={addSelected} disabled={chosen.length === 0 || busy} aria-busy={busy}>
          <ShoppingBag className="size-4" aria-hidden />
          Add selected to cart
        </Button>
      </div>
    </div>
  );
}
