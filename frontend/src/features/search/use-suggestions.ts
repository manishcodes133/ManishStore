"use client";

import { useEffect, useState } from "react";
import { internalApi } from "@/lib/api/internal";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import type { SearchSuggestions } from "@/features/catalog/types";

export const MIN_SUGGEST_LENGTH = 2;
const DEBOUNCE_MS = 200;

type State =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; data: SearchSuggestions }
  | { status: "error" };

// Stable references: callers memoise on this value, so idle/loading must not be new objects each render.
const IDLE: State = { status: "idle" };
const LOADING: State = { status: "loading" };

/** Debounced, cancellable suggestions for `term`. Stale responses are discarded. */
export function useSuggestions(term: string): State {
  const debounced = useDebouncedValue(term.trim(), DEBOUNCE_MS);
  const [state, setState] = useState<{ key: string; value: State }>({ key: "", value: IDLE });

  useEffect(() => {
    if (debounced.length < MIN_SUGGEST_LENGTH) return;
    const controller = new AbortController();
    internalApi<SearchSuggestions>("/search/suggestions", { query: { q: debounced }, signal: controller.signal })
      .then((data) => !controller.signal.aborted && setState({ key: debounced, value: { status: "ready", data } }))
      .catch(() => !controller.signal.aborted && setState({ key: debounced, value: { status: "error" } }));
    return () => controller.abort();
  }, [debounced]);

  const trimmed = term.trim();
  if (trimmed.length < MIN_SUGGEST_LENGTH) return IDLE;
  // While typing ahead of the debounce, show loading rather than results for an older term.
  if (state.key !== trimmed) return LOADING;
  return state.value;
}
