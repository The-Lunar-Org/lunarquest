/**
 * Zero-PII Account Recovery and Identity Link API.
 * Never handles raw credentials, tokens, or email addresses.
 */

import { invoke } from "@tauri-apps/api/core";
import {
  LEADERBOARD_API_ORIGIN,
  getDeviceId,
  getErasureToken,
  setMachineUsername,
  signRequestHeaders,
} from "./telemetry";

export interface LinkedProvidersStatus {
  passkey: boolean;
  steam: boolean;
  google: boolean;
  count: number;
  handle?: string;
  displayName?: string;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function fetchIdentityStatus(): Promise<LinkedProvidersStatus> {
  try {
    const deviceId = getDeviceId();
    // Device hash format matching edge pepper derivation is done server-side if given deviceHash or queried directly
    let pubkey = "";
    try {
      pubkey = await invoke<string>("device_public_key");
    } catch {}

    const res = await fetch(`${LEADERBOARD_API_ORIGIN}/api/auth/status?deviceHash=${encodeURIComponent(deviceId)}&pubkey=${encodeURIComponent(pubkey)}`);
    if (!res.ok) {
      return { passkey: false, steam: false, google: false, count: 0 };
    }
    const data = await res.json();
    if (!data.success) {
      return { passkey: false, steam: false, google: false, count: 0 };
    }
    return {
      passkey: Boolean(data.passkey),
      steam: Boolean(data.steam),
      google: Boolean(data.google),
      count: Number(data.count || 0),
      handle: typeof data.handle === "string" ? data.handle : undefined,
      displayName: typeof data.displayName === "string" ? data.displayName : undefined,
    };
  } catch {
    return { passkey: false, steam: false, google: false, count: 0 };
  }
}

export async function unlinkIdentityProvider(
  provider: "passkey" | "steam" | "google"
): Promise<{ success: boolean; error?: string }> {
  try {
    const deviceId = getDeviceId();
    const bodyObj = { provider, deviceId };
    const bodyStr = JSON.stringify(bodyObj);
    const proofHeaders = await signRequestHeaders(bodyStr);

    const res = await fetch(`${LEADERBOARD_API_ORIGIN}/api/auth/unlink`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...proofHeaders,
      },
      body: bodyStr,
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      return { success: false, error: data.error || `HTTP ${res.status}` };
    }
    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Failed to unlink provider." };
  }
}

export async function startPasskeyRegistration(): Promise<{
  success: boolean;
  challenge?: string;
  error?: string;
}> {
  try {
    const deviceId = getDeviceId();
    const bodyObj = { deviceId };
    const bodyStr = JSON.stringify(bodyObj);
    const proofHeaders = await signRequestHeaders(bodyStr);

    const res = await fetch(`${LEADERBOARD_API_ORIGIN}/api/auth/passkey/register/start`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...proofHeaders,
      },
      body: bodyStr,
    });
    const data = await res.json();
    if (!res.ok || !data.success || !data.challenge) {
      return { success: false, error: data.error || `HTTP ${res.status}` };
    }
    return { success: true, challenge: data.challenge };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Failed to initiate passkey registration." };
  }
}

export async function getSteamLinkUrl(): Promise<{ success: boolean; url?: string; error?: string }> {
  try {
    const deviceId = getDeviceId();
    const bodyObj = { deviceId, mode: "link" };
    const bodyStr = JSON.stringify(bodyObj);
    const proofHeaders = await signRequestHeaders(bodyStr);

    const res = await fetch(`${LEADERBOARD_API_ORIGIN}/api/auth/steam/start?mode=link&format=json`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...proofHeaders,
      },
      body: bodyStr,
    });
    const data = await res.json();
    if (!res.ok || !data.success || !data.redirectUrl) {
      return {
        success: true,
        url: `${LEADERBOARD_API_ORIGIN}/api/auth/steam/start?mode=link&deviceHash=${encodeURIComponent(deviceId)}`,
      };
    }
    return { success: true, url: data.redirectUrl };
  } catch {
    const deviceId = getDeviceId();
    return {
      success: true,
      url: `${LEADERBOARD_API_ORIGIN}/api/auth/steam/start?mode=link&deviceHash=${encodeURIComponent(deviceId)}`,
    };
  }
}

export async function getGoogleLinkUrl(): Promise<{ success: boolean; url?: string; error?: string }> {
  try {
    const deviceId = getDeviceId();
    const bodyObj = { deviceId, mode: "link" };
    const bodyStr = JSON.stringify(bodyObj);
    const proofHeaders = await signRequestHeaders(bodyStr);

    const res = await fetch(`${LEADERBOARD_API_ORIGIN}/api/auth/google/start?mode=link&format=json`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...proofHeaders,
      },
      body: bodyStr,
    });
    const data = await res.json();
    if (!res.ok || !data.success || !data.redirectUrl) {
      return {
        success: true,
        url: `${LEADERBOARD_API_ORIGIN}/api/auth/google/start?mode=link&deviceHash=${encodeURIComponent(deviceId)}`,
      };
    }
    return { success: true, url: data.redirectUrl };
  } catch {
    const deviceId = getDeviceId();
    return {
      success: true,
      url: `${LEADERBOARD_API_ORIGIN}/api/auth/google/start?mode=link&deviceHash=${encodeURIComponent(deviceId)}`,
    };
  }
}

export async function claimRecoveryHandoff(
  handoffCode: string
): Promise<{ success: boolean; handle?: string; displayName?: string; error?: string }> {
  try {
    const deviceId = getDeviceId();
    const cleanCode = handoffCode.trim().toUpperCase();
    if (!cleanCode) {
      return { success: false, error: "Handoff code is required." };
    }

    const bodyObj = { deviceId };
    const bodyStr = JSON.stringify(bodyObj);
    const proofHeaders = await signRequestHeaders(bodyStr);

    const res = await fetch(`${LEADERBOARD_API_ORIGIN}/api/auth/handoff/claim`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-LQ-Handoff": cleanCode,
        ...proofHeaders,
      },
      body: bodyStr,
    });

    const data = await res.json();
    if (!res.ok || !data.success) {
      return { success: false, error: data.error || `HTTP ${res.status}` };
    }

    if (data.handle) {
      setMachineUsername(data.handle);
      try {
        await invoke("rebind_identity_vault", {
          deviceId,
          erasureToken: getErasureToken(),
          machineUsername: data.handle,
        });
      } catch {}
    }

    return {
      success: true,
      handle: data.handle,
      displayName: data.displayName,
    };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : "Recovery claim failed." };
  }
}
