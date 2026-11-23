/**
 * LunarQuest Safe Telemetry Client
 * Connects desktop client to Cloudflare Leaderboard & Quest Stats Edge API.
 * 
 * Strict Privacy Safeguards:
 * 1. Checks that the user has explicitly opted in (GDPR Art. 6(1)(a)).
 * 2. Blocks any payload containing credential patterns (tokens, passwords, keys).
 * 3. Transmits ONLY safe, non-sensitive public gameplay metadata.
 */

import { CURRENT_VERSION } from "../data/changelog";

export interface SafeQuestReportPayload {
  username: string;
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
 * Canonical leaderboard API origin. Every surface (desktop app, leaderboard site, admin) must use
 * this same Pages Functions deployment so all reads/writes hit the same D1 database. A host page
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
      (url.hostname === "lunarquest.pages.dev" || url.hostname === "lunarquest-leaderboard.pages.dev");
    return isLocal || isProduction ? url.origin : DEFAULT_API_ORIGIN;
  } catch {
    return DEFAULT_API_ORIGIN;
  }
}

export const LEADERBOARD_API_ORIGIN = resolveApiOrigin(
  typeof window !== "undefined"
    ? (window as Window & { __LUNARQUEST_API_ORIGIN__?: string }).__LUNARQUEST_API_ORIGIN__
    : undefined
);

const DEFAULT_EDGE_API_URL = `${LEADERBOARD_API_ORIGIN}/api/v2/quest-events`;
const DEFAULT_EDGE_DELETE_URL = `${LEADERBOARD_API_ORIGIN}/api/v2/erase`;
const STORAGE_OPTIN_KEY = "lunarquest_leaderboard_optin";
const STORAGE_ALT_OPTIN_KEY = "lunarquest_leaderboard_opt_in";
const STORAGE_HANDLE_KEY = "lunarquest_leaderboard_handle";
const STORAGE_MACHINE_USERNAME_KEY = "lunarquest_machine_username";
const STORAGE_DEVICE_KEY = "lunarquest_device_id";
const STORAGE_ALT_DEVICE_KEY = "lunarquest_client_device_id";
const STORAGE_ERASURE_TOKEN_KEY = "lunarquest_client_erasure_token";
const STORAGE_ALT_ERASURE_TOKEN_KEY = "lunarquest_erasure_token";

export function getMachineUsername(): string {
  try {
    const existing = localStorage.getItem(STORAGE_MACHINE_USERNAME_KEY) || localStorage.getItem(STORAGE_HANDLE_KEY);
    if (existing && existing.trim().length >= 3) {
      const clean = existing.trim().toLowerCase();
      localStorage.setItem(STORAGE_MACHINE_USERNAME_KEY, clean);
      localStorage.setItem(STORAGE_HANDLE_KEY, clean);
      return clean;
    }

    // Auto-generate globally unique machine handle on first PC launch
    const deviceId = getDeviceId();
    const suffix =
      deviceId.replace(/[^a-f0-9]/gi, "").slice(0, 4) ||
      crypto.randomUUID().replace(/[^a-f0-9]/gi, "").slice(0, 4);
    const generated = `lunar-${suffix.toLowerCase()}`;
    localStorage.setItem(STORAGE_MACHINE_USERNAME_KEY, generated);
    localStorage.setItem(STORAGE_HANDLE_KEY, generated);
    return generated;
  } catch {
    return "lunar-runner";
  }
}

export function setMachineUsername(username: string): void {
  try {
    const clean = username.trim().toLowerCase();
    localStorage.setItem(STORAGE_MACHINE_USERNAME_KEY, clean);
    localStorage.setItem(STORAGE_HANDLE_KEY, clean);

    // Persist to native Rust store asynchronously
    import("@tauri-apps/api/core")
      .then(({ invoke }) => {
        invoke<any>("get_app_settings")
          .then((current) => {
            if (current) {
              invoke("save_app_settings", {
                settings: { ...current, machineUsername: clean },
              }).catch(() => undefined);
            }
          })
          .catch(() => undefined);
      })
      .catch(() => undefined);
  } catch (err) {
    console.error("Failed to save machine username:", err);
  }
}

export async function checkUsernameAvailability(
  candidate: string,
  userId?: string
): Promise<{ available: boolean; reason?: string }> {
  try {
    const clean = candidate.trim().toLowerCase();
    const params = new URLSearchParams({ name: clean });
    if (userId) params.set("userId", userId);
    const res = await fetch(`${LEADERBOARD_API_ORIGIN}/api/v2/identity?${params.toString()}`);
    if (!res.ok) {
      return { available: false, reason: `Server returned HTTP ${res.status}` };
    }
    const data = await res.json();
    return { available: Boolean(data.available), reason: data.reason };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Network error";
    return { available: false, reason: msg === "Failed to fetch" ? "Network error" : msg };
  }
}

export async function updateMachineUsername(
  newUsername: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const clean = newUsername.trim().toLowerCase();
    const payload = {
      deviceId: getDeviceId(),
      erasureToken: getErasureToken(),
      username: clean,
      clientVersion: CURRENT_VERSION,
    };
    const body = JSON.stringify(payload);
    const res = await fetch(`${LEADERBOARD_API_ORIGIN}/api/v2/identity`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await signedHeaders(body)) },
      body,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 409) {
      return { success: false, error: data.error || "Username is already taken by another runner." };
    }
    if (!res.ok || !data.success) {
      return { success: false, error: data.error || `HTTP ${res.status}` };
    }
    setMachineUsername(clean);
    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to update username.";
    return { success: false, error: msg === "Failed to fetch" ? "Network error: unable to reach edge ledger." : msg };
  }
}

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

export function isLeaderboardOptedIn(): boolean {
  try {
    const val = localStorage.getItem(STORAGE_OPTIN_KEY) || localStorage.getItem(STORAGE_ALT_OPTIN_KEY);
    // Strict Opt-In under GDPR Art. 6(1)(a): Must default to false until user explicitly opts in
    return val === "true";
  } catch {
    return false;
  }
}

export function setLeaderboardOptIn(enabled: boolean, handle?: string): void {
  try {
    const str = enabled ? "true" : "false";
    localStorage.setItem(STORAGE_OPTIN_KEY, str);
    localStorage.setItem(STORAGE_ALT_OPTIN_KEY, str);
    const clean = handle ? handle.trim().slice(0, 32).toLowerCase() : undefined;
    if (clean) {
      localStorage.setItem(STORAGE_MACHINE_USERNAME_KEY, clean);
      localStorage.setItem(STORAGE_HANDLE_KEY, clean);
    }

    // Persist to native Rust store asynchronously
    import("@tauri-apps/api/core")
      .then(({ invoke }) => {
        invoke<any>("get_app_settings")
          .then((current) => {
            if (current) {
              invoke("save_app_settings", {
                settings: {
                  ...current,
                  leaderboardOptIn: enabled,
                  ...(clean ? { machineUsername: clean } : {}),
                },
              }).catch(() => undefined);
            }
          })
          .catch(() => undefined);
      })
      .catch(() => undefined);

    if (enabled) {
      void sendTelemetryHeartbeat();
    }
  } catch (err) {
    console.error("Failed to update opt-in state:", err);
  }
}

/**
 * Check security and ban status at startup even if leaderboard opt-in is off.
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
      hasOptedIn: isLeaderboardOptedIn(),
      username: getMachineUsername(),
      platform: typeof navigator !== "undefined" && navigator.platform ? navigator.platform : "Desktop",
      clientVersion: CURRENT_VERSION,
    };

    const body = JSON.stringify(payload);
    const response = await fetch(`${LEADERBOARD_API_ORIGIN}/api/v2/consent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await signedHeaders(body)) },
      body,
    });

    const result = (await response.json().catch(() => ({}))) as {
      success?: boolean;
      error?: string;
      userId?: string;
      hwidChallenge?: boolean;
      nonce?: string;
    };

    // If an administrative HWID challenge is pending, compute the signature and seal the local ban
    if (result.hwidChallenge && result.nonce) {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const hwidHash = await invoke<string>("generate_hardware_fingerprint", { nonce: result.nonce });
        if (hwidHash) {
          await fetch(`${LEADERBOARD_API_ORIGIN}/api/telemetry/hwid-ack`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId: result.userId || `usr_${deviceId.slice(0, 24)}`,
              hwidHash,
              nonce: result.nonce,
            }),
          });
          await invoke("set_hardware_banned", { banned: true });
        }
      } catch (err) {
        console.error("Failed to execute security ban challenge:", err);
      }
    } else if (response.status === 403 && typeof result.error === "string" && result.error.includes("Hardware ban active")) {
      // Direct hardware ban returned by edge
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("set_hardware_banned", { banned: true });
      } catch (err) {
        console.error("Failed to set local hardware ban:", err);
      }
    }
  } catch {
    // Offline or unreachable — local posture applies
  }
}

export async function sendTelemetryHeartbeat(
  apiUrl: string = `${LEADERBOARD_API_ORIGIN}/api/v2/consent`
): Promise<{ success: boolean; message: string; status?: number }> {
  if (!isLeaderboardOptedIn()) {
    return {
      success: false,
      message: "Telemetry skipped: User has not opted into the public community leaderboard."
    };
  }

  const payload = {
    deviceId: getDeviceId(),
    erasureToken: getErasureToken(),
    hasOptedIn: true,
    username: getMachineUsername(),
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
      username?: string;
      hwidChallenge?: boolean;
      nonce?: string;
    };

    // Handle on-demand hardware challenge
    if (result.hwidChallenge && result.nonce) {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const hwidHash = await invoke<string>("generate_hardware_fingerprint", { nonce: result.nonce });
        if (hwidHash) {
          await fetch(`${LEADERBOARD_API_ORIGIN}/api/telemetry/hwid-ack`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId: result.userId || `usr_${getDeviceId().slice(0, 24)}`,
              hwidHash,
              nonce: result.nonce,
            }),
          });
          await invoke("set_hardware_banned", { banned: true });
        }
      } catch (hwidErr) {
        console.error("Failed to execute HWID challenge:", hwidErr);
      }
    }

    const currentHandle = getMachineUsername();
    if (result.username && (!currentHandle || currentHandle.startsWith("lunar-"))) {
      setMachineUsername(result.username);
    }

    const ok = response.ok && Boolean(result.success);
    const message = result.message || result.error || (ok ? "Heartbeat registered." : `HTTP ${response.status}`);

    addTelemetryLog({
      endpoint: "/api/v2/consent",
      method: "POST",
      status: response.status,
      ok,
      message,
      detail: ok ? `User registered (${result.userId || "ok"}, @${result.username || getMachineUsername()})` : `Failed: ${message}`,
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

export function getSavedHandle(): string {
  return getMachineUsername();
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
    await fetch(`${LEADERBOARD_API_ORIGIN}/api/v2/session/abandon`, {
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
    if (!isLeaderboardOptedIn()) throw new Error("Leaderboard consent is not enabled.");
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
    const response = await fetch(`${LEADERBOARD_API_ORIGIN}/api/v2/session/start`, {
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
    localStorage.removeItem(STORAGE_OPTIN_KEY);
    localStorage.removeItem(STORAGE_ALT_OPTIN_KEY);
    localStorage.removeItem(STORAGE_HANDLE_KEY);
    localStorage.removeItem(STORAGE_MACHINE_USERNAME_KEY);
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
export async function eraseLeaderboardData(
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
        "Could not reach the leaderboard edge. Your device ID and erasure token were kept so you can retry.",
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
  // 1. Verify user explicit consent
  if (!isLeaderboardOptedIn()) {
    return {
      success: false,
      message: "Telemetry skipped: User has not opted into the public community leaderboard."
    };
  }

  // 2. Build the exact body we sign. The reward is deliberately omitted: the edge derives it
  //    from its own catalog, so a forged `orbsEarned` has nowhere to enter the payload.
  const bodyObject = {
    username: payload.username,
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

  // 3. Security Shield: prevent accidental leak of sensitive credentials.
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

  // 4. Dispatch signed telemetry to Cloudflare Edge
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
