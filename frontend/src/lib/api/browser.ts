import { publicConfig } from "@/lib/config";
import { apiRequest, type RequestOptions } from "./client";

/** API calls made from Client Components. Never put secrets here. */
export function browserApi<T>(path: string, options: Omit<RequestOptions, "baseUrl"> = {}) {
  return apiRequest<T>(path, { baseUrl: publicConfig.apiBaseUrl, ...options });
}
