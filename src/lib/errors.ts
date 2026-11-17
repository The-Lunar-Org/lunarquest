export function toErrorMessage(error: unknown, fallback = "An unexpected error occurred."): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string" && error.trim()) return error;
  return fallback;
}
