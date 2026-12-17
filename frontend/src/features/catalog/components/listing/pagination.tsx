import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { pageWindow, productsHref } from "../../query";
import type { ProductQuery } from "../../types";

export function Pagination({ query, page, totalPages }: { query: ProductQuery; page: number; totalPages: number }) {
  if (totalPages <= 1) return null;
  const href = (p: number) => productsHref({ ...query, page: p });
  const base = "inline-flex size-10 items-center justify-center rounded-pill text-sm font-medium tabular-nums transition-colors";

  return (
    <nav aria-label="Pagination" className="mt-12 flex items-center justify-center gap-1">
      {page > 1 ? (
        <Link href={href(page - 1)} className={cn(base, "hover:bg-sunken")} aria-label="Previous page" rel="prev">
          <ChevronLeft className="size-4" aria-hidden />
        </Link>
      ) : (
        <span className={cn(base, "text-subtle opacity-50")} aria-hidden><ChevronLeft className="size-4" /></span>
      )}

      {pageWindow(page, totalPages).map((p, i) =>
        p === null ? (
          <span key={`gap-${i}`} className="px-1 text-subtle" aria-hidden>…</span>
        ) : (
          <Link
            key={p}
            href={href(p)}
            aria-label={`Page ${p}`}
            aria-current={p === page ? "page" : undefined}
            className={cn(base, p === page ? "bg-contrast text-on-contrast" : "hover:bg-sunken")}
          >
            {p}
          </Link>
        ),
      )}

      {page < totalPages ? (
        <Link href={href(page + 1)} className={cn(base, "hover:bg-sunken")} aria-label="Next page" rel="next">
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      ) : (
        <span className={cn(base, "text-subtle opacity-50")} aria-hidden><ChevronRight className="size-4" /></span>
      )}
    </nav>
  );
}
