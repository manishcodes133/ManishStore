import "server-only";
import { serverConfig } from "@/lib/config";
import { apiRequest, type RequestOptions } from "./client";

/** API calls made from Server Components and Server Functions. */
export function serverApi<T>(path: string, options: Omit<RequestOptions, "baseUrl"> = {}) {
  return apiRequest<T>(path, {
    baseUrl: serverConfig.apiBaseUrl,
    timeoutMs: serverConfig.requestTimeoutMs,
    ...options,
  });
}
