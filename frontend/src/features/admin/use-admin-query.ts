"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { isApiError } from "@/lib/api/errors";

export interface QueryState<T> {
  data: T | undefined;
  /** First load, with nothing to show yet. */
  loading: boolean;
  /** A later load. `data` still holds the previous result, so screens keep their frame (no flash). */
  refreshing: boolean;
  error: string | null;
  reload: () => void;
  /** Replace the data locally, e.g. with a row the server just returned. */
  setData: (updater: (current: T | undefined) => T | undefined) => void;
}

/** Loads data in the browser whenever `key` changes; stale responses are ignored. */
export function useAdminQuery<T>(load: () => Promise<T>, key: string): QueryState<T> {
  const [data, setDataState] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [nonce, setNonce] = useState(0);
  // Always calls the latest `load`, without making it a dependency (callers pass a fresh arrow every render).
  const run = useEffectEvent(load);
  const requestId = useRef(0);
  const hasData = useRef(false);

  useEffect(() => {
    const id = ++requestId.current;
    // Updates arrive from an async callback; marking the start of a load is the one synchronous update.
    if (hasData.current) setRefreshing(true);
    else setLoading(true);
    run()
      .then((result) => {
        if (id !== requestId.current) return;
        hasData.current = true;
        setDataState(result);
        setError(null);
      })
      .catch((e: unknown) => {
        if (id !== requestId.current) return;
        setError(isApiError(e) ? e.message : "Something went wrong. Please try again.");
      })
      .finally(() => {
        if (id !== requestId.current) return;
        setLoading(false);
        setRefreshing(false);
      });
  }, [key, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const setData = useCallback((updater: (current: T | undefined) => T | undefined) => setDataState((c) => updater(c)), []);
  return { data, loading, refreshing, error, reload, setData };
}
