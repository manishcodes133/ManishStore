"use client";

import { useSyncExternalStore } from "react";

/**
 * Minimal persisted store backed by localStorage, synced across tabs.
 * Used for guest cart and wishlist until server-side persistence lands (Phase 5).
 */
export function createLocalStore<T>(key: string, initial: T, validate: (value: unknown) => value is T) {
  let state: T = initial;
  let hydrated = false;
  const listeners = new Set<() => void>();

  function hydrate() {
    if (hydrated || typeof window === "undefined") return;
    hydrated = true;
    try {
      const raw = window.localStorage.getItem(key);
      const parsed: unknown = raw ? JSON.parse(raw) : null;
      if (validate(parsed)) state = parsed;
    } catch {
      // Corrupt or unavailable storage: start empty.
    }
    window.addEventListener("storage", (event) => {
      if (event.key !== key) return;
      try {
        const parsed: unknown = event.newValue ? JSON.parse(event.newValue) : initial;
        state = validate(parsed) ? parsed : initial;
      } catch {
        state = initial;
      }
      listeners.forEach((l) => l());
    });
  }

  function set(updater: (prev: T) => T) {
    hydrate();
    state = updater(state);
    try {
      window.localStorage.setItem(key, JSON.stringify(state));
    } catch {
      // Storage full or blocked: keep in-memory state.
    }
    listeners.forEach((l) => l());
  }

  function subscribe(listener: () => void) {
    hydrate();
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function useStore<S>(selector: (state: T) => S): S {
    return useSyncExternalStore(
      subscribe,
      () => selector(state),
      () => selector(initial),
    );
  }

  return { set, useStore, getState: () => state };
}
