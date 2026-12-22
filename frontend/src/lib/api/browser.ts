import { publicConfig } from "@/lib/config";
import { apiRequest, type RequestOptions } from "./client";

function browserBaseUrl(): string {
  const { apiProxyPath, apiBaseUrl } = publicConfig;
  return apiProxyPath && typeof window !== "undefined" ? new URL(apiProxyPath, window.location.origin).href : apiBaseUrl;
}

/** API calls made from Client Components. Never put secrets here. */
export function browserApi<T>(path: string, options: Omit<RequestOptions, "baseUrl"> = {}) {
  return apiRequest<T>(path, { baseUrl: browserBaseUrl(), ...options });
}
