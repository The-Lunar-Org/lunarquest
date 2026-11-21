/**
 * Typed fetch client for the Mission Control admin API.
 * Handles the `__Host-` CSRF double-submit dance and uniform error envelopes.
 */

function csrfToken(): string {
  for (const name of ["__Host-lq_admin_csrf", "lq_admin_csrf"]) {
    const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
    if (match) return decodeURIComponent(match[1]);
  }
  return "";
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function parse(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

export async function api<T = Record<string, unknown>>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  const method = options.method ?? "GET";
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(method !== "GET" && method !== "HEAD" ? { "X-Admin-CSRF": csrfToken(), "X-CSRF-Token": csrfToken() } : {}),
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
  } catch (error) {
    throw new ApiError((error as Error)?.message || "Network request failed", 0);
  }

  const payload = (await parse(response)) as Record<string, unknown>;
  if (response.status === 401) {
    throw new ApiError("Session expired", 401);
  }
  if (!response.ok || payload.success === false) {
    throw new ApiError(String(payload.error || "Request failed"), response.status);
  }
  return payload as T;
}

export const post = <T = Record<string, unknown>>(path: string, body: unknown = {}) =>
  api<T>(path, { method: "POST", body });
