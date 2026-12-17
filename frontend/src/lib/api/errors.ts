export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  /** Validation messages by field name (camelCase, as sent), from a 422 response. */
  readonly fields: Record<string, string>;

  constructor(message: string, status: number, code = "api_error", fields: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
