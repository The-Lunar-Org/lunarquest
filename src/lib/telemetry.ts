/**
 * LunarQuest Safe Telemetry Client
 * Connects the desktop client to the Cloudflare anonymous telemetry edge.
 *
 * Strict Privacy Safeguards:
 * 1. Sends only the anonymous operational fields documented in the Data Collection Charter
 *    under the stated legitimate-interest basis (GDPR Art. 6(1)(f)); no account identity.
 * 2. Blocks any payload containing credential patterns (tokens, passwords, keys).
 * 3. Transmits ONLY safe, non-sensitive public gameplay metadata.
 */

import { CURRENT_VERSION } from "../data/changelog";

export interface SafeQuestReportPayload {
  avatarBadge?: string;
  platform: string;
  clientVersion?: string;
  gameId: string;
  gameName: string;
  questTitle: string;
  durationMinutes?: number;
  orbsEarned?: number;
  method?: "desktop" | "video";
  deviceId?: string;
  erasureToken?: string;
}

export interface TelemetryLogEntry {
  id: string;
  timestamp: string;
  endpoint: string;
  method: string;
  status: number | "ERR";
  ok: boolean;
  message: string;
  detail?: string;
}

const telemetryLogs: TelemetryLogEntry[] = [];
type TelemetryListener = (logs: TelemetryLogEntry[]) => void;
const telemetryListeners = new Set<TelemetryListener>();

export function getTelemetryLogs(): TelemetryLogEntry[] {
  return [...telemetryLogs];
}

export function addTelemetryLog(entry: Omit<TelemetryLogEntry, "id" | "timestamp">): TelemetryLogEntry {
  const fullEntry: TelemetryLogEntry = {
    ...entry,
    id:
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}`,
    timestamp: new Date().toISOString(),
  };
  telemetryLogs.unshift(fullEntry);
  if (telemetryLogs.length > 50) {
    telemetryLogs.pop();
  }
  telemetryListeners.forEach((listener) => {
    try {
      listener(getTelemetryLogs());
    } catch {
      // ignore
    }
  });
  return fullEntry;
}

export function clearTelemetryLogs(): void {
  telemetryLogs.length = 0;
  telemetryListeners.forEach((listener) => {
    try {
      listener([]);
    } catch {
      // ignore
    }
  });
}

export function subscribeTelemetryLogs(listener: TelemetryListener): () => void {
  telemetryListeners.add(listener);
  return () => {
    telemetryListeners.delete(listener);
  };
}

/**
 * Canonical edge API origin. The desktop app, admin console, and public site share one Pages
 * Functions deployment. A host page
 * can override it with `window.__LUNARQUEST_API_ORIGIN__` for local testing — but only with a
 * known-good origin, so a compromised/injected script cannot redirect telemetry (which includes
 * the device identifier and erasure token) to an attacker-controlled endpoint.
 */
const DEFAULT_API_ORIGIN = "https://lunarquest.pages.dev";

function resolveApiOrigin(candidate: unknown): string {
  if (typeof candidate !== "string" || !candidate.trim()) return DEFAULT_API_ORIGIN;
  try {
    const url = new URL(candidate.trim().replace(/\/+$/, ""));
    const isLocal =
      url.protocol === "http:" &&
      (url.hostname === "localhost" || url.hostname === "127.0.0.1") &&
      url.port === "8787";
    const isProduction =
      url.protocol === "https:" &&
      url.hostname === "lunarquest.pages.dev";
    return isLocal || isProduction ? url.origin : DEFAULT_API_ORIGIN;
  } catch {
    return DEFAULT_API_ORIGIN;
  }
}

export const EDGE_API_ORIGIN = resolveApiOrigin(
  typeof window !== "undefined"
    ? (window as Window & { __LUNARQUEST_API_ORIGIN__?: string }).__LUNARQUEST_API_ORIGIN__
    : undefined
);

const DEFAULT_EDGE_API_URL = `${EDGE_API_ORIGIN}/api/v2/quest-events`;
const DEFAULT_EDGE_DELETE_URL = `${EDGE_API_ORIGIN}/api/v2/erase`;
const STORAGE_DEVICE_KEY = "lunarquest_device_id";
const STORAGE_ALT_DEVICE_KEY = "lunarquest_client_device_id";
const STORAGE_ERASURE_TOKEN_KEY = "lunarquest_client_erasure_token";
const STORAGE_ALT_ERASURE_TOKEN_KEY = "lunarquest_erasure_token";

export function getDeviceId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_DEVICE_KEY) || localStorage.getItem(STORAGE_ALT_DEVICE_KEY);
    if (existing) {
      localStorage.setItem(STORAGE_DEVICE_KEY, existing);
      localStorage.setItem(STORAGE_ALT_DEVICE_KEY, existing);
      return existing;
    }
    const next = crypto.randomUUID();
    localStorage.setItem(STORAGE_DEVICE_KEY, next);
    localStorage.setItem(STORAGE_ALT_DEVICE_KEY, next);

    // Save to native settings store
    import("@tauri-apps/api/core")
      .then(({ invoke }) => {
        invoke<any>("get_app_settings")
          .then((current) => {
            if (current && !current.deviceId) {
              invoke("save_app_settings", { settings: { ...current, deviceId: next } }).catch(() => undefined);
            }
          })
          .catch(() => undefined);
      })
      .catch(() => undefined);

    return next;
  } catch {
    return "anonymous-session";
  }
}

/**
 * Client-generated bearer proof for self-serve erasure (Charter §5.1).
 * Only its salted SHA-256 hash is stored by the edge, so possessing the token
 * is what authorises deletion — preventing grief erasure by third parties.
 */
export function getErasureToken(): string {
  try {
    const existing = localStorage.getItem(STORAGE_ERASURE_TOKEN_KEY) || localStorage.getItem(STORAGE_ALT_ERASURE_TOKEN_KEY);
    if (existing) {
      localStorage.setItem(STORAGE_ERASURE_TOKEN_KEY, existing);
      localStorage.setItem(STORAGE_ALT_ERASURE_TOKEN_KEY, existing);
      return existing;
    }
    const next = crypto.randomUUID();
    localStorage.setItem(STORAGE_ERASURE_TOKEN_KEY, next);
    localStorage.setItem(STORAGE_ALT_ERASURE_TOKEN_KEY, next);

    // Save to native settings store
    import("@tauri-apps/api/core")
      .then(({ invoke }) => {
        invoke<any>("get_app_settings")
          .then((current) => {
            if (current && !current.erasureToken) {
              invoke("save_app_settings", { settings: { ...current, erasureToken: next } }).catch(() => undefined);
            }
          })
          .catch(() => undefined);
      })
      .catch(() => undefined);

    return next;
  } catch {
    return "anonymous-erasure-token";
  }
}

/**
 * Anonymous operational telemetry has no username, handle, or leaderboard opt-in. The local
 * preference and handle toggles were retired; the Data Collection Charter documents the
 * legitimate-interest basis. The wire keeps `hasOptedIn: true` for older edge contracts.
 */
let approvedUserFlag = false;
const approvedListeners = new Set<(approved: boolean) => void>();

export function getApprovedUser(): boolean {
  return approvedUserFlag;
}

export function subscribeApprovedUser(listener: (approved: boolean) => void): () => void {
  approvedListeners.add(listener);
  return () => {
    approvedListeners.delete(listener);
  };
}

function setApprovedUser(next: boolean): void {
  if (approvedUserFlag === next) return;
  approvedUserFlag = next;
  for (const listener of approvedListeners) {
    listener(next);
  }
}

/**
 * Check security and ban status at startup.
 * Uses the lightweight /api/v2/consent or /api/telemetry/check-ban endpoint
 * to immediately lock the client if a hardware challenge is pending or an active ban exists.
 */
export async function checkSecurityBanStatus(): Promise<void> {
  const deviceId = getDeviceId();
  if (!deviceId) return;

  try {
    const payload = {
      deviceId,
      erasureToken: getErasureToken(),
      hasOptedIn: true,
      platform: typeof navigator !== "undefined" && navigator.platform ? navigator.platform : "Desktop",
      clientVersion: CURRENT_VERSION,
    };

    const body = JSON.stringify(payload);
    const response = await fetch(`${EDGE_API_ORIGIN}/api/v2/consent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await signedHeaders(body)) },
      body,
    });

    const result = (await response.json().catch(() => ({}))) as {
      success?: boolean;
      error?: string;
      userId?: string;
      approved?: boolean;
      hwidChallenge?: boolean;
      nonce?: string;
    };

    if (response.ok && typeof result.approved === "boolean") {
      setApprovedUser(result.approved);
    }

    // If an administrative HWID challenge is pending, compute the signature and seal the local ban
    if (result.hwidChallenge && result.nonce) {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const hwidHash = await invoke<string>("generate_hardware_fingerprint", { nonce: result.nonce });
        if (hwidHash) {
          const body = JSON.stringify({
            deviceId: getDeviceId(),
            clientVersion: CURRENT_VERSION,
            hwidHash,
            nonce: result.nonce,
          });
          await fetch(`${EDGE_API_ORIGIN}/api/telemetry/hwid-ack`, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...(await signedHeaders(body)) },
            body,
          });
          await invoke("set_hardware_banned", { banned: true, confirmation: "I_UNDERSTAND_THIS_LOCKS_LOCAL_HARDWARE" });
        }
      } catch (err) {
        console.error("Failed to execute security ban challenge:", err);
      }
    } else if (response.status === 403 && typeof result.error === "string" && result.error.includes("Hardware ban active")) {
      // Direct hardware ban returned by edge
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("set_hardware_banned", { banned: true, confirmation: "I_UNDERSTAND_THIS_LOCKS_LOCAL_HARDWARE" });
      } catch (err) {
        console.error("Failed to set local hardware ban:", err);
      }
    }
  } catch {
    // Offline or unreachable — local posture applies
  }
}

export async function sendTelemetryHeartbeat(
  apiUrl: string = `${EDGE_API_ORIGIN}/api/v2/consent`
): Promise<{ success: boolean; message: string; status?: number }> {
  const payload = {
    deviceId: getDeviceId(),
    erasureToken: getErasureToken(),
    hasOptedIn: true,
    platform: typeof navigator !== "undefined" && navigator.platform ? navigator.platform : "Desktop",
    clientVersion: CURRENT_VERSION
  };

  try {
    const body = JSON.stringify(payload);
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await signedHeaders(body)) },
      body
    });

    const result = (await response.json().catch(() => ({}))) as {
      success?: boolean;
      message?: string;
      error?: string;
      userId?: string;
      hwidChallenge?: boolean;
      nonce?: string;
    };

    // Handle on-demand hardware challenge
    if (result.hwidChallenge && result.nonce) {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const hwidHash = await invoke<string>("generate_hardware_fingerprint", { nonce: result.nonce });
        if (hwidHash) {
          const body = JSON.stringify({
            deviceId: getDeviceId(),
            clientVersion: CURRENT_VERSION,
            hwidHash,
            nonce: result.nonce,
          });
          await fetch(`${EDGE_API_ORIGIN}/api/telemetry/hwid-ack`, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...(await signedHeaders(body)) },
            body,
          });
          await invoke("set_hardware_banned", { banned: true, confirmation: "I_UNDERSTAND_THIS_LOCKS_LOCAL_HARDWARE" });
        }
      } catch (hwidErr) {
        console.error("Failed to execute HWID challenge:", hwidErr);
      }
    }

    const ok = response.ok && Boolean(result.success);
    const message = result.message || result.error || (ok ? "Heartbeat registered." : `HTTP ${response.status}`);

    addTelemetryLog({
      endpoint: "/api/v2/consent",
      method: "POST",
      status: response.status,
      ok,
      message,
      detail: ok ? `Anonymous device registered (${result.userId || "ok"})` : `Failed: ${message}`,
    });

    return {
      success: ok,
      message,
      status: response.status
    };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Network request failed";
    addTelemetryLog({
      endpoint: "/api/v2/consent",
      method: "POST",
      status: "ERR",
      ok: false,
      message: errorMsg,
      detail: "Endpoint unreachable or fetch failed",
    });
    return {
      success: false,
      message: errorMsg
    };
  }
}

export function getErasureIdentifiers(): { deviceId: string; erasureToken: string } {
  return { deviceId: getDeviceId(), erasureToken: getErasureToken() };
}

/**
 * Attach the per-install Ed25519 proof. The private key lives only in the Rust process; this
 * function receives a signature over the exact serialized body plus a fresh timestamp/nonce.
 */
export async function signRequestHeaders(body: string): Promise<Record<string, string>> {
  return signedHeaders(body);
}

async function signedHeaders(body: string): Promise<Record<string, string>> {
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const proof = await invoke<{
      signature: string;
      timestamp: number;
      nonce: string;
      publicKey: string;
    }>("sign_request", { body });
    if (!proof?.signature || !proof?.publicKey) return {};
    return {
      "X-LQ-Pubkey": proof.publicKey,
      "X-LQ-Timestamp": String(proof.timestamp),
      "X-LQ-Nonce": proof.nonce,
      "X-LQ-Signature": proof.signature,
    };
  } catch {
    // Outside the Tauri shell (web preview) there is no local key; the edge grace window applies.
    return {};
  }
}

/**
 * Open a server-timed quest session. Call this when a quest actually starts, not on completion,
 * so the edge can enforce real elapsed time. Tokens are cached per quest launch so a view
 * remount cannot open a second, overlapping session.
 */
const questSessions = new Map<string, string>();
const questSessionInflight = new Map<string, Promise<string>>();

function questSessionKey(gameId: string, launchedAt?: number): string {
  return `${gameId}:${launchedAt ?? 0}`;
}

export function getQuestSessionToken(gameId: string, launchedAt?: number): string | null {
  return questSessions.get(questSessionKey(gameId, launchedAt)) || null;
}

export function clearQuestSession(gameId: string, launchedAt?: number): void {
  questSessions.delete(questSessionKey(gameId, launchedAt));
}

/** Burn the server-side session when a quest is stopped before completion. */
export async function abandonQuestSession(gameId: string, launchedAt?: number): Promise<void> {
  clearQuestSession(gameId, launchedAt);
  try {
    const bodyObject = {
      deviceId: getDeviceId(),
      erasureToken: getErasureToken(),
      hasOptedIn: true,
      gameId: String(gameId || "0"),
      clientVersion: CURRENT_VERSION,
    };
    const body = JSON.stringify(bodyObject);
    await fetch(`${EDGE_API_ORIGIN}/api/v2/session/abandon`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await signedHeaders(body)) },
      body,
    });
  } catch {
    // The next start call will expire the stale ticket after the session ceiling.
  }
}

export async function beginQuestSession(payload: {
  gameId: string;
  gameName: string;
  durationMinutes?: number;
  launchedAt?: number;
}): Promise<string> {
  const key = questSessionKey(payload.gameId, payload.launchedAt);
  const existing = questSessions.get(key);
  if (existing) return existing;
  const inflight = questSessionInflight.get(key);
  if (inflight) return inflight;

  const requestPromise = (async () => {
    const bodyObject = {
      deviceId: getDeviceId(),
      erasureToken: getErasureToken(),
      hasOptedIn: true,
      gameId: String(payload.gameId || "0"),
      gameName: payload.gameName,
      durationMinutes: payload.durationMinutes,
      clientVersion: CURRENT_VERSION,
      platform: typeof navigator !== "undefined" && navigator.platform ? navigator.platform : "Desktop",
    };
    const body = JSON.stringify(bodyObject);
    const response = await fetch(`${EDGE_API_ORIGIN}/api/v2/session/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await signedHeaders(body)) },
      body,
    });
    const result = (await response.json().catch(() => ({}))) as { sessionToken?: string; error?: string };
    if (!response.ok || !result.sessionToken) {
      throw new Error(result.error || `Session start failed (HTTP ${response.status})`);
    }
    questSessions.set(key, result.sessionToken);
    return result.sessionToken;
  })();

  questSessionInflight.set(key, requestPromise);
  try {
    return await requestPromise;
  } finally {
    questSessionInflight.delete(key);
  }
}


function clearLocalErasureState(): void {
  try {
    localStorage.removeItem("lunarquest_leaderboard_optin");
    localStorage.removeItem("lunarquest_leaderboard_opt_in");
    localStorage.removeItem("lunarquest_leaderboard_handle");
    localStorage.removeItem("lunarquest_machine_username");
    localStorage.removeItem(STORAGE_DEVICE_KEY);
    localStorage.removeItem(STORAGE_ALT_DEVICE_KEY);
    localStorage.removeItem(STORAGE_ERASURE_TOKEN_KEY);
    localStorage.removeItem(STORAGE_ALT_ERASURE_TOKEN_KEY);
  } catch {
    // Storage disabled — in-memory consent is still revoked for this session.
  }
}

/**
 * Self-serve erasure (GDPR Art. 17 / CCPA). Deletes the public edge record keyed by the device
 * identifier. Identifiers are only cleared locally when the edge confirms deletion (or reports
 * that no record exists), so a network failure never strands the user without an erasure key.
 */
export async function eraseTelemetryData(
  apiUrl: string = DEFAULT_EDGE_DELETE_URL
): Promise<{ success: boolean; deleted: boolean; message: string; status?: number }> {
  const { deviceId, erasureToken } = getErasureIdentifiers();

  let response: Response;
  try {
    const body = JSON.stringify({ deviceId, erasureToken, clientVersion: CURRENT_VERSION });
    response = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await signedHeaders(body)) },
      body,
    });
  } catch {
    return {
      success: false,
      deleted: false,
      message:
        "Could not reach the edge API. Your device ID and erasure token were kept so you can retry.",
    };
  }

  const result = (await response.json().catch(() => ({}))) as {
    ok?: boolean;
    success?: boolean;
    deleted?: boolean;
    message?: string;
    error?: string;
  };

  if (response.ok && (result.deleted || result.ok || result.success)) {
    clearLocalErasureState();
    return {
      success: true,
      deleted: true,
      message: result.message || "Public record erased.",
      status: response.status,
    };
  }

  if (response.status === 404) {
    // No matching public record remains; clearing the local keys is safe.
    clearLocalErasureState();
    return {
      success: true,
      deleted: false,
      message: result.error || "No public record found matching that identifier.",
      status: 404,
    };
  }

  return {
    success: false,
    deleted: false,
    message:
      result.error ||
      `Erasure failed (HTTP ${response.status}). Your identifiers were kept so you can retry.`,
    status: response.status,
  };
}

/**
 * Report quest completion to Cloudflare Edge API safely
 */
export async function reportQuestCompletionSafely(
  payload: SafeQuestReportPayload,
  apiUrl: string = DEFAULT_EDGE_API_URL,
  sessionToken?: string
): Promise<{ success: boolean; message: string }> {
  // Build the exact body we sign. Usernames, handles, and the client-supplied reward are not
  // part of the retired contract; the edge derives the reward from its own catalog.
  const bodyObject = {
    platform: payload.platform,
    clientVersion: payload.clientVersion || CURRENT_VERSION,
    gameId: payload.gameId,
    gameName: payload.gameName,
    questTitle: payload.questTitle,
    durationMinutes: payload.durationMinutes,
    method: payload.method || "desktop",
    deviceId: getDeviceId(),
    erasureToken: getErasureToken(),
    hasOptedIn: true,
  };
  const body = JSON.stringify(bodyObject);

  // Security Shield: prevent accidental leak of sensitive credentials.
  //    Deliberately does NOT match the public erasure identifier/token fields we add below.
  if (
    /(discord[_-]?token|access[_-]?token|refresh[_-]?token|client[_-]?secret|authorization|bearer\s|password|cookie)/i.test(
      body
    )
  ) {
    console.error("[Privacy Shield] Blocked telemetry payload containing sensitive keys.");
    return {
      success: false,
      message: "Security violation: Sensitive parameters detected. Payload blocked by local privacy shield."
    };
  }

  // Dispatch signed telemetry to Cloudflare Edge
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(await signedHeaders(body)),
    };
    if (sessionToken) headers["X-LQ-Session"] = sessionToken;
    const response = await fetch(apiUrl, { method: "POST", headers, body });

    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || `HTTP ${response.status}`);
    }

    addTelemetryLog({
      endpoint: "/api/v2/quest-events",
      method: "POST",
      status: response.status,
      ok: true,
      message: result.message || "Quest broadcast successfully.",
      detail: `${payload.gameName} · server-authoritative reward`,
    });

    return {
      success: true,
      message: result.message || "Quest broadcast successfully."
    };
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : "Failed to broadcast quest";
    console.warn("[LunarQuest Telemetry] Notice:", errorMsg);
    addTelemetryLog({
      endpoint: "/api/v2/quest-events",
      method: "POST",
      status: "ERR",
      ok: false,
      message: errorMsg,
      detail: "Non-2xx response or network failure",
    });
    return {
      success: false,
      message: errorMsg
    };
  }
}
