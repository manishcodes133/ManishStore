"use client";

import { useSyncExternalStore } from "react";
import { fetchSession, onRefreshed, onSignedOut, refreshSession, setCsrfToken, storeApi, type SessionPayload, type SessionUser } from "@/lib/api/store-api";

export type { SessionUser };

export type SessionState =
  | { status: "loading"; user: null }
  | { status: "ready"; user: SessionUser | null }
  /** The store service can't be reached; the site still browses, but account features are off. */
  | { status: "offline"; user: null };

let state: SessionState = { status: "loading", user: null };
const listeners = new Set<() => void>();
const userChangeListeners = new Set<(user: SessionUser | null) => void>();

function setState(next: SessionState) {
  const userChanged = next.user?.id !== state.user?.id;
  state = next;
  listeners.forEach((l) => l());
  if (userChanged) userChangeListeners.forEach((l) => l(next.user));
}

/** Runs when the signed-in user changes (sign-in, sign-out, session expiry). The cart reloads on it. */
export function onUserChange(listener: (user: SessionUser | null) => void) {
  userChangeListeners.add(listener);
  return () => userChangeListeners.delete(listener);
}

onSignedOut(() => setState({ status: "ready", user: null }));
onRefreshed((user) => setState({ status: "ready", user }));

/** Shows an account change (e.g. a new name) straight away, without another session request. */
export function updateSessionUser(user: SessionUser) {
  setState({ status: "ready", user });
}

let started: Promise<void> | null = null;

/** Loads the session once per page load (restoring it with the refresh cookie when the access token has lapsed). */
export function startSession(): Promise<void> {
  started ??= (async () => {
    try {
      const session = await fetchSession();
      const user = session.user ?? (session.canRefresh ? await refreshSession() : null);
      setState({ status: "ready", user });
    } catch {
      started = null; // allow a later retry
      setState({ status: "offline", user: null });
    }
  })();
  return started;
}

function signedIn(session: SessionPayload) {
  setCsrfToken(session.csrfToken);
  setState({ status: "ready", user: session.user });
  return session.user!;
}

export const authActions = {
  async login(email: string, password: string) {
    return signedIn(await storeApi<SessionPayload>("/auth/login", { method: "POST", body: { email, password } }));
  },
  async register(fullName: string, email: string, password: string) {
    return signedIn(await storeApi<SessionPayload>("/auth/register", { method: "POST", body: { fullName, email, password } }));
  },
  async logout() {
    try {
      await storeApi<void>("/auth/logout", { method: "POST" });
    } finally {
      setState({ status: "ready", user: null });
    }
  },
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const SERVER_STATE: SessionState = { status: "loading", user: null };

export function useSession(): SessionState {
  return useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
}
