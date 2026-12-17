"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useTransition, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { productsHref } from "../../query";
import type { ProductQuery } from "../../types";

interface CatalogNavigation {
  /** The query currently rendered by the server (parsed from the URL). */
  query: ProductQuery;
  navigate: (next: ProductQuery) => void;
  pending: boolean;
}

const Context = createContext<CatalogNavigation | null>(null);

/**
 * The URL is the single source of truth for listing state. Controls call `navigate`, which
 * pushes a new URL inside a transition; the server re-renders results for that URL.
 */
export function CatalogNavigationProvider({ query, children }: { query: ProductQuery; children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const navigate = useCallback(
    (next: ProductQuery) => startTransition(() => router.push(productsHref(next), { scroll: false })),
    [router],
  );

  return <Context.Provider value={{ query, navigate, pending }}>{children}</Context.Provider>;
}

export function useCatalogNavigation() {
  const value = useContext(Context);
  if (!value) throw new Error("useCatalogNavigation must be used inside <CatalogNavigationProvider>");
  return value;
}

/** Dims results while a new query loads, and tells assistive tech the region is updating. */
export function PendingRegion({ children }: { children: ReactNode }) {
  const { pending } = useCatalogNavigation();
  return (
    <div aria-busy={pending} className={cn("transition-opacity duration-200", pending && "pointer-events-none opacity-50")}>
      {children}
    </div>
  );
}
