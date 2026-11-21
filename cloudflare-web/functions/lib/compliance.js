/**
 * Rights-holder compliance kill-switch.
 *
 * Admin-controlled lists live in `system_state` and are served to every desktop client as a
 * small signed manifest. A valid rights-holder request can therefore disable a title or module
 * globally within minutes, without waiting for a binary rebuild.
 */

import { getState } from "./state.js";
import {
  COMPLIANCE_FEATURES,
  COMPLIANCE_SCHEMA_VERSION,
  canonicalJson,
  normalizeBlockedAppIds,
  normalizeDisabledFeatures,
} from "./compliance-schema.js";

export { COMPLIANCE_FEATURES, canonicalJson, normalizeBlockedAppIds, normalizeDisabledFeatures };

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function bytesToBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/**
 * Sign the canonical manifest with the project's P-256 private key when configured.
 * Returns `{ signature: "", algorithm: "none" }` when no key is present so a fresh deployment
 * can still serve configuration; the client verifies whenever a signature is present and
 * rejects a manifest whose signature does not match the pinned public key.
 */
export async function signComplianceManifest(env, payload) {
  const key = String(env?.COMPLIANCE_PRIVATE_KEY || "").replace(/\s+/g, "");
  const data = new TextEncoder().encode(canonicalJson(payload));
  if (!key) return { signature: "", algorithm: "none" };
  try {
    const privateKey = await crypto.subtle.importKey(
      "pkcs8",
      base64ToBytes(key),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign"]
    );
    const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, data);
    return { signature: bytesToBase64(new Uint8Array(signature)), algorithm: "ECDSA-P256-SHA256" };
  } catch {
    return { signature: "", algorithm: "none" };
  }
}

export async function buildComplianceManifest(db, env) {
  const [blockedRaw, disabledRaw, noticeRaw, updatedAt] = await Promise.all([
    getState(db, "blocked_app_ids", "[]"),
    getState(db, "disabled_features", "[]"),
    getState(db, "compliance_notice", ""),
    getState(db, "compliance_updated_at", ""),
  ]);

  const payload = {
    schemaVersion: COMPLIANCE_SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    updatedAt: updatedAt || "",
    blockedAppIds: normalizeBlockedAppIds(blockedRaw),
    disabledFeatures: normalizeDisabledFeatures(disabledRaw),
    notice: String(noticeRaw || "").slice(0, 280),
  };
  const { signature, algorithm } = await signComplianceManifest(env, payload);
  return { ...payload, signature, signatureAlgorithm: algorithm };
}
