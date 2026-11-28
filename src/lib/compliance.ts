/**
 * Signed rights-holder compliance manifest.
 *
 * A publisher or platform can request removal of a title or module. The edge publishes a small
 * signed list (`blockedAppIds`, `disabledFeatures`) that every desktop client applies within
 * minutes, without a binary rebuild. The manifest contains public configuration only — no device
 * identifier, handle, erasure token, or network address hash is sent.
 */
import { useSyncExternalStore } from "react";
import { EDGE_API_ORIGIN } from "./telemetry";

export type ComplianceFeature =
  | "quest_runner"
  | "video_quests"
  | "larp_studio"
  | "console_presets"
  | "leaderboard"
  | "runners"
  | "diagnostics"
  | "extension";

export interface ComplianceManifest {
  schemaVersion: number;
  generatedAt: string;
  updatedAt: string;
  blockedAppIds: string[];
  disabledFeatures: ComplianceFeature[];
  notice: string;
  signature: string;
  signatureAlgorithm: string;
  verified: boolean;
}

const STORAGE_KEY = "lunarquest_compliance_manifest_v1";
const FETCH_TIMEOUT_MS = 6000;
const REFRESH_AFTER_MS = 5 * 60 * 1000;

/** Pinned ECDSA P-256 public key (SPKI, base64). Rotate only with a signed client release. */
const COMPLIANCE_PUBLIC_KEY_SPKI =
  "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAELW3AmxfehrXg4wJ4XJ1pjONWZDQ4oUNb1g0SE009UBWnWLyIILuCAPEMmaURyMO9hRtsm9UuYzzQckrZYRXOWw==";

const FEATURES = new Set<ComplianceFeature>([
  "quest_runner",
  "video_quests",
  "larp_studio",
  "console_presets",
  "leaderboard",
  "runners",
  "diagnostics",
  "extension",
]);

const EMPTY: ComplianceManifest = {
  schemaVersion: 1,
  generatedAt: "",
  updatedAt: "",
  blockedAppIds: [],
  disabledFeatures: [],
  notice: "",
  signature: "",
  signatureAlgorithm: "none",
  verified: false,
};

let current: ComplianceManifest = EMPTY;
let loaded = false;
let inflight: Promise<ComplianceManifest> | null = null;
let lastFetchedAt = 0;
const listeners = new Set<() => void>();

function emit(next: ComplianceManifest) {
  current = next;
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // A subscriber failure must never break compliance enforcement.
    }
  });
}

function normalize(input: unknown): ComplianceManifest {
  const value = (input || {}) as Record<string, unknown>;
  const blocked = Array.isArray(value.blockedAppIds)
    ? value.blockedAppIds.map((id) => String(id ?? "").trim()).filter((id) => /^\d{5,25}$/.test(id)).slice(0, 500)
    : [];
  const disabled = Array.isArray(value.disabledFeatures)
    ? value.disabledFeatures
        .map((feature) => String(feature ?? "").trim().toLowerCase())
        .filter((feature): feature is ComplianceFeature => FEATURES.has(feature as ComplianceFeature))
    : [];
  return {
    schemaVersion: Number(value.schemaVersion) || 1,
    generatedAt: String(value.generatedAt || ""),
    updatedAt: String(value.updatedAt || ""),
    blockedAppIds: [...new Set(blocked)],
    disabledFeatures: [...new Set(disabled)],
    notice: String(value.notice || "").slice(0, 280),
    signature: String(value.signature || ""),
    signatureAlgorithm: String(value.signatureAlgorithm || "none"),
    verified: false,
  };
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
}

function decodeBase64(value: string): ArrayBuffer {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes.buffer as ArrayBuffer;
}

async function verifySignature(manifest: ComplianceManifest): Promise<boolean> {
  if (!manifest.signature) return false;
  if (manifest.signatureAlgorithm !== "ECDSA-P256-SHA256") return false;
  if (typeof crypto === "undefined" || !crypto.subtle) return false;
  const payload = {
    schemaVersion: manifest.schemaVersion,
    generatedAt: manifest.generatedAt,
    updatedAt: manifest.updatedAt,
    blockedAppIds: manifest.blockedAppIds,
    disabledFeatures: manifest.disabledFeatures,
    notice: manifest.notice,
  };
  try {
    const key = await crypto.subtle.importKey(
      "spki",
      decodeBase64(COMPLIANCE_PUBLIC_KEY_SPKI),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"]
    );
    return await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      key,
      decodeBase64(manifest.signature),
      new TextEncoder().encode(canonicalJson(payload))
    );
  } catch {
    return false;
  }
}

function readCache(): ComplianceManifest | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { manifest?: unknown; fetchedAt?: number };
    if (!parsed?.manifest) return null;
    const manifest = normalize(parsed.manifest);
    if (!manifest.signature || manifest.signatureAlgorithm !== "ECDSA-P256-SHA256") return null;
    return manifest;
  } catch {
    return null;
  }
}

function writeCache(manifest: ComplianceManifest, fetchedAt: number) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ manifest, fetchedAt }));
  } catch {
    // Storage can be unavailable in hardened environments; enforcement still works this session.
  }
}

async function fetchManifest(): Promise<ComplianceManifest> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(`${EDGE_API_ORIGIN}/api/v2/compliance`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      credentials: "omit",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    const manifest = normalize(payload);
    if (!manifest.signature || manifest.signatureAlgorithm !== "ECDSA-P256-SHA256") {
      throw new Error("Compliance manifest is unsigned; refusing to apply it.");
    }
    if (!(await verifySignature(manifest))) {
      throw new Error("Compliance manifest signature did not verify.");
    }
    return { ...manifest, verified: true };
  } finally {
    clearTimeout(timeout);
  }
}

/** Load the cached manifest immediately, then refresh from the edge. */
export async function initializeCompliance(force = false): Promise<ComplianceManifest> {
  if (!loaded) {
    const cached = readCache();
    if (cached && (await verifySignature(cached))) {
      emit({ ...cached, verified: true });
    }
    loaded = true;
  }
  if (!force && lastFetchedAt && Date.now() - lastFetchedAt < REFRESH_AFTER_MS) return current;
  if (inflight) return inflight;
  inflight = fetchManifest()
    .then((manifest) => {
      lastFetchedAt = Date.now();
      emit(manifest);
      writeCache(manifest, lastFetchedAt);
      return manifest;
    })
    .catch(() => current)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function getComplianceManifest(): ComplianceManifest {
  return current;
}

export function isAppBlocked(appId: string | number | null | undefined): boolean {
  if (appId === null || appId === undefined) return false;
  return current.blockedAppIds.includes(String(appId).trim());
}

export function isFeatureDisabled(feature: ComplianceFeature): boolean {
  return current.disabledFeatures.includes(feature);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCompliance(): ComplianceManifest {
  return useSyncExternalStore(subscribe, getComplianceManifest, getComplianceManifest);
}
