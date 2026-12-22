/**
 * Central runtime configuration. Only NEXT_PUBLIC_* values may reach the browser,
 * and none of them are secrets. Server-only values are read in server modules.
 */
export type DataSource = "api" | "fixtures";

function readDataSource(): DataSource {
  const value = process.env.CATALOG_SOURCE;
  if (value === "api" || value === "fixtures") return value;
  // Until the FastAPI backend exists (Phase 4), development defaults to seed fixtures.
  return "fixtures";
}

export const serverConfig = {
  /** Base URL the Next.js server uses to reach FastAPI (may be a private Docker hostname). */
  apiBaseUrl: process.env.API_BASE_URL ?? "http://localhost:8000/api/v1",
  dataSource: readDataSource(),
  requestTimeoutMs: 8000,
} as const;

export const publicConfig = {
  /** Base URL the browser uses to reach FastAPI. */
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1",
  /** When set (e.g. "/api/v1"), the browser calls the API through the storefront's own address. */
  apiProxyPath: process.env.NEXT_PUBLIC_API_PROXY_PATH ?? "",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
} as const;
