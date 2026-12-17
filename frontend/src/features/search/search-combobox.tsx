"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Clock, Loader2, Search, Tag, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { IconButton } from "@/components/ui/button";
import { Highlight } from "@/components/ui/highlight";
import { productsHref } from "@/features/catalog/query";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/format";
import { searchHistory, useSearchHistory } from "./history";
import { MIN_SUGGEST_LENGTH, useSuggestions } from "./use-suggestions";

type Option =
  | { kind: "history"; id: string; term: string; href: string }
  | { kind: "brand"; id: string; brand: string; count: number; href: string }
  | { kind: "product"; id: string; name: string; brand: string; price: number; image?: string; category: string; href: string }
  | { kind: "search"; id: string; term: string; href: string };

/**
 * Header search following the WAI-ARIA combobox pattern: the input keeps focus, and
 * aria-activedescendant tracks the highlighted option for screen readers.
 */
export function SearchCombobox({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [term, setTerm] = useState("");
  const [active, setActive] = useState(-1);
  const history = useSearchHistory();
  const suggestions = useSuggestions(term);
  const trimmed = term.trim();

  useEffect(() => inputRef.current?.focus(), []);

  const options = useMemo<Option[]>(() => {
    if (!trimmed) {
      return history.map((t, i) => ({ kind: "history", id: `${listId}-h${i}`, term: t, href: productsHref({ q: t }) }));
    }
    const list: Option[] = [];
    if (suggestions.status === "ready") {
      suggestions.data.brands.forEach((b, i) =>
        list.push({ kind: "brand", id: `${listId}-b${i}`, brand: b.value, count: b.count, href: productsHref({ brands: [b.value] }) }),
      );
      suggestions.data.products.forEach((p, i) =>
        list.push({
          kind: "product",
          id: `${listId}-p${i}`,
          name: p.name,
          brand: p.brand,
          price: p.price,
          image: p.images[0]?.url,
          category: p.category.name,
          href: `/products/${p.slug}`,
        }),
      );
    }
    list.push({ kind: "search", id: `${listId}-s`, term: trimmed, href: productsHref({ q: trimmed }) });
    return list;
  }, [trimmed, history, suggestions, listId]);

  // Reset the highlighted option whenever the option list changes.
  const [lastOptions, setLastOptions] = useState(options);
  if (lastOptions !== options) {
    setLastOptions(options);
    setActive(-1);
  }

  function go(option: Option) {
    if (option.kind === "search" || option.kind === "history") searchHistory.add(option.term);
    router.push(option.href);
    onClose();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActive((i) => (options.length ? (i + 1) % options.length : -1));
        break;
      case "ArrowUp":
        event.preventDefault();
        setActive((i) => (options.length ? (i <= 0 ? options.length - 1 : i - 1) : -1));
        break;
      case "Enter":
        event.preventDefault();
        if (active >= 0 && options[active]) go(options[active]);
        else if (trimmed) go({ kind: "search", id: "", term: trimmed, href: productsHref({ q: trimmed }) });
        break;
      case "Escape":
        event.preventDefault();
        if (active >= 0) setActive(-1);
        else onClose();
        break;
    }
  }

  const showList = options.length > 0;
  const loading = suggestions.status === "loading";

  const optionClass = (i: number) =>
    cn("flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors", i === active ? "bg-sunken" : "hover:bg-canvas");

  return (
    <div className="container-page py-4">
      <div className="flex items-center gap-3">
        {loading ? <Loader2 className="size-5 shrink-0 animate-spin text-subtle" aria-hidden /> : <Search className="size-5 shrink-0 text-subtle" aria-hidden />}
        <label htmlFor={`${listId}-input`} className="sr-only">Search products</label>
        <input
          ref={inputRef}
          id={`${listId}-input`}
          type="search"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? options[active]?.id : undefined}
          autoComplete="off"
          spellCheck={false}
          maxLength={100}
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Search laptops, phones, headphones…"
          className="h-11 flex-1 bg-transparent text-base outline-none placeholder:text-subtle [&::-webkit-search-cancel-button]:hidden"
        />
        {term && (
          <button type="button" onClick={() => { setTerm(""); inputRef.current?.focus(); }} className="text-xs font-medium text-muted hover:text-ink">
            Clear
          </button>
        )}
        <IconButton label="Close search" onClick={onClose}>
          <X className="size-5" aria-hidden />
        </IconButton>
      </div>

      <div className="mt-2 max-h-[min(60dvh,480px)] overflow-y-auto">
        {!trimmed && history.length > 0 && (
          <div className="flex items-center justify-between px-3 pt-2 pb-1">
            <p className="eyebrow text-subtle">Recent searches</p>
            <button type="button" onClick={() => searchHistory.clear()} className="text-xs font-medium text-muted hover:text-ink">
              Clear history
            </button>
          </div>
        )}
        {trimmed.length > 0 && trimmed.length < MIN_SUGGEST_LENGTH && (
          <p className="px-3 pt-2 text-xs text-subtle">Keep typing for suggestions.</p>
        )}

        <ul id={listId} role="listbox" aria-label="Search suggestions" className="py-1">
          {options.map((option, i) => (
            <li
              key={option.id}
              id={option.id}
              role="option"
              aria-selected={i === active}
              className={optionClass(i)}
              onMouseDown={(e) => e.preventDefault() /* keep focus in the input */}
              onClick={() => go(option)}
              onMouseEnter={() => setActive(i)}
            >
              {option.kind === "history" && (
                <>
                  <Clock className="size-4 shrink-0 text-subtle" aria-hidden />
                  <span className="flex-1 truncate">{option.term}</span>
                  <button
                    type="button"
                    aria-label={`Remove “${option.term}” from history`}
                    className="rounded-pill p-1 text-subtle hover:bg-surface hover:text-ink"
                    onClick={(e) => { e.stopPropagation(); searchHistory.remove(option.term); }}
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </>
              )}
              {option.kind === "brand" && (
                <>
                  <Tag className="size-4 shrink-0 text-subtle" aria-hidden />
                  <span className="flex-1">
                    Brand: <span className="font-medium"><Highlight text={option.brand} query={trimmed} /></span>
                  </span>
                  <span className="text-xs text-subtle">{option.count} {option.count === 1 ? "product" : "products"}</span>
                </>
              )}
              {option.kind === "product" && (
                <>
                  <span className="relative size-11 shrink-0 overflow-hidden rounded-lg bg-canvas">
                    {option.image && <Image src={option.image} alt="" fill sizes="44px" className="object-contain p-1" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium"><Highlight text={option.name} query={trimmed} /></span>
                    <span className="block truncate text-xs text-muted"><Highlight text={option.brand} query={trimmed} /> · {option.category}</span>
                  </span>
                  <span className="text-sm font-semibold tabular-nums">{formatPrice(option.price)}</span>
                </>
              )}
              {option.kind === "search" && (
                <>
                  <Search className="size-4 shrink-0 text-subtle" aria-hidden />
                  <span className="flex-1 truncate">Search all products for “<span className="font-medium">{option.term}</span>”</span>
                  <ArrowUpRight className="size-4 text-subtle" aria-hidden />
                </>
              )}
            </li>
          ))}
        </ul>

        <p className="sr-only" aria-live="polite">
          {suggestions.status === "ready" && `${suggestions.data.products.length + suggestions.data.brands.length} suggestions available.`}
        </p>
        {suggestions.status === "ready" && suggestions.data.products.length === 0 && suggestions.data.brands.length === 0 && (
          <p className="px-3 pb-2 text-xs text-subtle">No quick matches by name or brand. Press Enter to search descriptions too.</p>
        )}
        {suggestions.status === "error" && (
          <p role="alert" className="px-3 pb-2 text-xs text-danger">Suggestions are unavailable right now. Press Enter to search.</p>
        )}
      </div>
    </div>
  );
}
