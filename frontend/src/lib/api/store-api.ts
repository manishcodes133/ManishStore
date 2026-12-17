"use client";

import { browserApi } from "./browser";
import type { RequestOptions } from "./client";
import { ApiError, isApiError } from "./errors";

/**
 * Calls to the store's own-account endpoints (auth, cart, checkout, orders) from the browser.
 *
 * The API authenticates with httpOnly cookies, which this code never sees. It does handle:
 * - CSRF: every write carries X-CSRF-Token, the token from GET /auth/session.
 * - Expired access tokens: one shared POST /auth/refresh, then the request is retried once.
 * - A stale CSRF token or a busy database: the request is retried once.
 */

export interface SessionPayload {
  user: SessionUser | null;
  csrfToken: string;
  canRefresh: boolean;
}

export interface SessionUser {
  id: number;
  email: string;
  fullName: string;
  phone: string | null;
  role: "customer" | "admin" | (string & {});
}

type Options = Omit<RequestOptions, "baseUrl">;

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

let csrfToken: string | null = null;
let sessionRequest: Promise<SessionPayload> | null = null;
let refreshRequest: Promise<SessionUser | null> | null = null;
const signedOutListeners = new Set<() => void>();
const refreshedListeners = new Set<(user: SessionUser) => void>();

export function setCsrfToken(token: string) {
  csrfToken = token;
}

/** Called when the API says the sign-in has ended (e.g. the refresh token expired or was revoked). */
export function onSignedOut(listener: () => void) {
  signedOutListeners.add(listener);
  return () => signedOutListeners.delete(listener);
}

export function onRefreshed(listener: (user: SessionUser) => void) {
  refreshedListeners.add(listener);
  return () => refreshedListeners.delete(listener);
}

/** GET /auth/session, shared by concurrent callers. Also stores the CSRF token. */
export function fetchSession(): Promise<SessionPayload> {
  sessionRequest ??= browserApi<SessionPayload>("/auth/session")
    .then((session) => {
      setCsrfToken(session.csrfToken);
      return session;
    })
    .finally(() => {
      sessionRequest = null;
    });
  return sessionRequest;
}

/** Swaps the refresh cookie for new tokens. One request at a time; null means signed out. */
export function refreshSession(): Promise<SessionUser | null> {
  refreshRequest ??= (async () => {
    if (!csrfToken) await fetchSession();
    try {
      const session = await browserApi<SessionPayload>("/auth/refresh", { method: "POST", headers: { "X-CSRF-Token": csrfToken ?? "" } });
      setCsrfToken(session.csrfToken);
      if (session.user) refreshedListeners.forEach((l) => l(session.user!));
      return session.user;
    } catch (error) {
      // Another tab refreshed first; the browser already holds its new cookies.
      if (isApiError(error) && error.code === "refresh_superseded") return (await fetchSession()).user;
      if (isApiError(error) && error.status === 401) {
        signedOutListeners.forEach((l) => l());
        return null;
      }
      throw error;
    }
  })().finally(() => {
    refreshRequest = null;
  });
  return refreshRequest;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function storeApi<T>(path: string, options: Options = {}): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const isWrite = WRITE_METHODS.has(method);

  const send = async () => {
    if (isWrite && !csrfToken) await fetchSession();
    return browserApi<T>(path, {
      ...options,
      method,
      headers: { ...(isWrite ? { "X-CSRF-Token": csrfToken ?? "" } : {}), ...options.headers },
    });
  };

  try {
    return await send();
  } catch (error) {
    if (!isApiError(error)) throw error;
    switch (error.code) {
      case "access_expired": {
        const user = await refreshSession();
        if (!user) throw new ApiError("Your session has ended. Please sign in again.", 401, "session_expired");
        return send();
      }
      case "session_expired":
        signedOutListeners.forEach((l) => l());
        throw error;
      case "csrf_failed":
        await fetchSession();
        return send();
      case "busy_retry":
        await wait(250 + Math.random() * 250);
        return send();
      default:
        throw error;
    }
  }
}
