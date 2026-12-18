import { ApiError } from "./errors";

export type QueryValue = string | number | boolean | null | undefined;

export interface RequestOptions extends Omit<RequestInit, "body"> {
  baseUrl: string;
  /** Plain object, or URLSearchParams for repeated keys such as brand=a&brand=b. */
  query?: Record<string, QueryValue> | URLSearchParams;
  body?: unknown;
  timeoutMs?: number;
}

function buildUrl(baseUrl: string, path: string, query?: Record<string, QueryValue> | URLSearchParams): string {
  const url = new URL(path.replace(/^\//, ""), baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);
  if (query instanceof URLSearchParams) {
    query.forEach((value, key) => url.searchParams.append(key, value));
  } else {
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

/** Maps FastAPI's `errors: [{loc: ["body", "shippingAddress", "postalCode"], message}]` to `{ postalCode: message }`. */
function fieldErrors(payload: unknown): Record<string, string> {
  const errors = payload && typeof payload === "object" && "errors" in payload && Array.isArray(payload.errors) ? payload.errors : [];
  const fields: Record<string, string> = {};
  for (const error of errors) {
    const loc: unknown[] = Array.isArray(error?.loc) ? error.loc : [];
    const name = loc.at(-1);
    if (typeof name === "string" && typeof error.message === "string" && !(name in fields)) {
      fields[name] = error.message.replace(/^Value error, /, "");
    }
  }
  return fields;
}

/**
 * The single HTTP entry point to the FastAPI backend.
 * Sends cookies (auth lives in httpOnly cookies), enforces a timeout,
 * and normalises failures into ApiError so UI code handles one error shape.
 */
export async function apiRequest<T>(path: string, options: RequestOptions): Promise<T> {
  const { baseUrl, query, body, timeoutMs = 8000, headers, ...init } = options;
  // FormData (file uploads) is sent as-is: the browser sets the multipart Content-Type and boundary itself.
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;

  let response: Response;
  try {
    response = await fetch(buildUrl(baseUrl, path, query), {
      ...init,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(body !== undefined && !isForm ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (cause) {
    const timedOut = cause instanceof DOMException && cause.name === "TimeoutError";
    throw new ApiError(
      timedOut ? "The store service took too long to respond." : "Could not reach the store service.",
      0,
      timedOut ? "timeout" : "network_error",
    );
  }

  if (response.status === 204) return undefined as T;

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const detail =
      payload && typeof payload === "object" && "detail" in payload && typeof payload.detail === "string"
        ? payload.detail
        : `Request failed with status ${response.status}.`;
    const code =
      payload && typeof payload === "object" && "code" in payload && typeof payload.code === "string"
        ? payload.code
        : "api_error";
    throw new ApiError(detail, response.status, code, fieldErrors(payload));
  }
  return payload as T;
}
