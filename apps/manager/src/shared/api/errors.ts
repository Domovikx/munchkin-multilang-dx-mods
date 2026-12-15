import type { ApiError } from "./types";

/** Normalise whatever Tauri/mock rejected with into a typed `ApiError`. */
export function parseApiError(error: unknown): ApiError {
  let value: unknown = error;
  if (value instanceof Error) {
    value = value.message;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.startsWith("{")) {
      try {
        value = JSON.parse(trimmed) as unknown;
      } catch {
        // keep the raw string below
      }
    }
    if (typeof value === "string") {
      return { code: "unknown_error", message: value };
    }
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const code =
      typeof record.code === "string" ? record.code : "unknown_error";
    const message =
      typeof record.message === "string"
        ? record.message
        : String(record.error ?? code);
    const details = Array.isArray(record.details)
      ? record.details.filter(
          (item): item is string => typeof item === "string",
        )
      : undefined;
    const path = typeof record.path === "string" ? record.path : null;
    return details || path
      ? { code, message, ...(details ? { details } : {}), path }
      : { code, message };
  }
  return { code: "unknown_error", message: String(error) };
}
