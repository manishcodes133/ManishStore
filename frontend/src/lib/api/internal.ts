import { apiRequest, type RequestOptions } from "./client";

/**
 * Calls this app's own route handlers (/api/*) from the browser. They proxy to the catalogue
 * layer, so the browser never needs to know whether data comes from FastAPI or fixtures.
 */
export function internalApi<T>(path: string, options: Omit<RequestOptions, "baseUrl"> = {}) {
  return apiRequest<T>(path, { baseUrl: `${window.location.origin}/api`, timeoutMs: 6000, ...options });
}
