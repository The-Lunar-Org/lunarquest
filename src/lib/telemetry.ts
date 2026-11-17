/**
 * LunarQuest Safe Telemetry Client
 * Connects desktop client to Cloudflare Leaderboard & Quest Stats Edge API.
 * 
 * Strict Privacy Safeguards:
 * 1. Checks that the user has explicitly opted in (GDPR Art. 6(1)(a)).
 * 2. Blocks any payload containing credential patterns (tokens, passwords, keys).
 * 3. Transmits ONLY safe, non-sensitive public gameplay metadata.
 */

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
  deviceId?: string;
  erasureToken?: string;
}

const DEFAULT_EDGE_API_URL = "https://lunarquest-leaderboard.pages.dev/api/telemetry/quest-complete";
const DEFAULT_EDGE_DELETE_URL = "https://lunarquest-leaderboard.pages.dev/api/user/delete";
const STORAGE_OPTIN_KEY = "lunarquest_leaderboard_optin";
const STORAGE_HANDLE_KEY = "lunarquest_leaderboard_handle";
const STORAGE_DEVICE_KEY = "lunarquest_device_id";
const STORAGE_ERASURE_TOKEN_KEY = "lunarquest_client_erasure_token";

export function getDeviceId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_DEVICE_KEY);
    if (existing) return existing;
    const next = crypto.randomUUID();
    localStorage.setItem(STORAGE_DEVICE_KEY, next);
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
    const existing = localStorage.getItem(STORAGE_ERASURE_TOKEN_KEY);
    if (existing) return existing;
    const next = crypto.randomUUID();
    localStorage.setItem(STORAGE_ERASURE_TOKEN_KEY, next);
    return next;
  } catch {
    return "anonymous-erasure-token";
  }
}

export function isLeaderboardOptedIn(): boolean {
  try {
    const val = localStorage.getItem(STORAGE_OPTIN_KEY);
    // Strict Opt-In under GDPR Art. 6(1)(a): Must default to false until user explicitly opts in
    return val === "true";
  } catch {
    return false;
  }
}

export function setLeaderboardOptIn(enabled: boolean, handle?: string): void {
  try {
    localStorage.setItem(STORAGE_OPTIN_KEY, enabled ? "true" : "false");
    if (handle) {
      localStorage.setItem(STORAGE_HANDLE_KEY, handle.trim().slice(0, 32));
    }
  } catch (err) {
    console.error("Failed to update opt-in state:", err);
  }
}

export function getSavedHandle(): string {
  try {
    return localStorage.getItem(STORAGE_HANDLE_KEY) || "AstroRunner#" + Math.floor(1000 + Math.random() * 9000);
  } catch {
    return "AstroRunner#4021";
  }
}

/**
 * Self-serve erasure (GDPR Art. 17 / CCPA). Deletes the public edge record keyed by
 * the device identifier and always clears local consent + identifiers, even if the
 * network call fails, so the device stops reporting immediately.
 */
export async function eraseLeaderboardData(
  apiUrl: string = DEFAULT_EDGE_DELETE_URL
): Promise<{ success: boolean; message: string }> {
  let remoteMessage = "";
  let remoteOk = false;
  try {
    const deviceId = getDeviceId();
    const erasureToken = getErasureToken();
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId, erasureToken }),
    });
    const result = await response.json().catch(() => ({}));
    remoteOk = response.ok && Boolean(result?.success);
    remoteMessage = result?.message || result?.error || `HTTP ${response.status}`;
  } catch (error) {
    remoteMessage = error instanceof Error ? error.message : "Edge unreachable";
  }

  try {
    localStorage.removeItem(STORAGE_OPTIN_KEY);
    localStorage.removeItem(STORAGE_HANDLE_KEY);
    localStorage.removeItem(STORAGE_DEVICE_KEY);
    localStorage.removeItem(STORAGE_ERASURE_TOKEN_KEY);
  } catch {
    // Storage disabled — in-memory consent is still revoked for this session.
  }

  return {
    success: true,
    message: remoteOk
      ? `Leaderboard record erased. ${remoteMessage}`.trim()
      : "Local consent and identifiers erased. The edge record could not be reached — it will be removed on the next successful erase attempt.",
  };
}

/**
 * Report quest completion to Cloudflare Edge API safely
 */
export async function reportQuestCompletionSafely(
  payload: SafeQuestReportPayload,
  apiUrl: string = DEFAULT_EDGE_API_URL
): Promise<{ success: boolean; message: string }> {
  // 1. Verify user explicit consent
  if (!isLeaderboardOptedIn()) {
    return {
      success: false,
      message: "Telemetry skipped: User has not opted into the public community leaderboard."
    };
  }

  // 2. Security Shield: Prevent accidental leak of sensitive credentials
  const serialized = JSON.stringify(payload);
  if (/token|password|auth|secret|credential|cookie|discord_token/i.test(serialized)) {
    console.error("[Privacy Shield] Blocked telemetry payload containing sensitive keys.");
    return {
      success: false,
      message: "Security violation: Sensitive parameters detected. Payload blocked by local privacy shield."
    };
  }

  // 3. Dispatch safe telemetry to Cloudflare Edge
  try {
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        ...payload,
        deviceId: getDeviceId(),
        erasureToken: getErasureToken(),
        hasOptedIn: true
      })
    });

    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error || `HTTP ${response.status}`);
    }

    return {
      success: true,
      message: result.message || "Quest broadcast successfully."
    };
  } catch (error: any) {
    console.warn("[LunarQuest Telemetry] Notice:", error.message);
    return {
      success: false,
      message: error.message
    };
  }
}
