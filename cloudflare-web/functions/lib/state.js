/**
 * System state, flags, audit trail, and content filters.
 *
 * `system_state` is the single key/value config surface for every kill-switch and
 * version flag. All access is parameterized; failures in observability paths must
 * never break a mutation.
 */

import { cleanText, nowIso } from "./core.js";
import { normalizeBlockedAppIds, normalizeDisabledFeatures } from "./compliance-schema.js";

export const CONFIG_KEYS = [
  "leaderboard_status",
  "pause_leaderboard_ingestion",
  "pause_telemetry_ingestion",
  "pause_support_submissions",
  "disable_support_uploads",
  "strict_auto_shadowban",
  "emergency_ipc_override",
  "app_version",
  "installer_version",
  "release_channel",
  "catalog_verified_at",
  "catalog_checksum",
  "blocked_app_ids",
  "disabled_features",
  "compliance_notice",
  "compliance_updated_at",
];

export async function getState(db, key, fallback = "") {
  const row = await db.prepare("SELECT value FROM system_state WHERE key = ?").bind(key).first();
  return row?.value ?? fallback;
}

export async function setState(db, key, value) {
  await db
    .prepare("INSERT INTO system_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(key, String(value))
    .run();
}

export async function getSystemFlags(db) {
  const rows = await db.prepare("SELECT key, value FROM system_state").all();
  const map = Object.fromEntries((rows.results || []).map((row) => [row.key, row.value]));
  const flags = {};
  for (const key of CONFIG_KEYS) flags[key] = map[key] ?? "";
  return {
    leaderboardStatus: flags.leaderboard_status === "live" ? "live" : "in_build",
    pauseIngestion: flags.pause_telemetry_ingestion === "1" || flags.pause_leaderboard_ingestion === "1",
    pauseSupport: flags.pause_support_submissions === "1",
    disableSupportUploads: flags.disable_support_uploads === "1",
    strictAutoShadowban: flags.strict_auto_shadowban === "1",
    emergencyIpcOverride: flags.emergency_ipc_override === "1",
    appVersion: flags.app_version || "unknown",
    installerVersion: flags.installer_version || "unknown",
    channel: flags.release_channel || "stable",
    catalogVerifiedAt: flags.catalog_verified_at || "",
    catalogChecksum: flags.catalog_checksum || "",
    blockedAppIds: normalizeBlockedAppIds(flags.blocked_app_ids || "[]"),
    disabledFeatures: normalizeDisabledFeatures(flags.disabled_features || "[]"),
    complianceNotice: flags.compliance_notice || "",
    complianceUpdatedAt: flags.compliance_updated_at || "",
  };
}

export async function getLeaderboardStatus(db) {
  try {
    const row = await db.prepare("SELECT value FROM system_state WHERE key = ?").bind("leaderboard_status").first();
    return row?.value === "in_build" ? "in_build" : "live";
  } catch {
    return "live";
  }
}

export async function recordAudit(db, request, { action, target = "", detail = "", ipHash = "" }) {
  try {
    await db
      .prepare(
        "INSERT INTO admin_audit_logs (id, actor, action, target, detail, ip_hash, created_at) VALUES (?, 'admin', ?, ?, ?, ?, ?)"
      )
      .bind(`aud_${crypto.randomUUID()}`, cleanText(action, 48), cleanText(target, 128), cleanText(detail, 400), cleanText(ipHash, 64), nowIso())
      .run();
  } catch {
    // Audit failures must never break the mutation path.
  }
}

export async function recordUserAudit(db, { actor = "user", action, target = "", detail = "" }) {
  try {
    await db
      .prepare(
        "INSERT INTO admin_audit_logs (id, actor, action, target, detail, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, '', ?)"
      )
      .bind(`aud_${crypto.randomUUID()}`, actor, cleanText(action, 48), cleanText(target, 128), cleanText(detail, 400), nowIso())
      .run();
  } catch {
    // Observability only.
  }
}

/* ------------------------------------------------------------------ */
/* Content filters (cached 60s per isolate)                            */
/* ------------------------------------------------------------------ */

let contentFilterCache = { fetchedAt: 0, patterns: [] };

const CONFUSABLE_MAP = {
  // Cyrillic
  "\u0430": "a", "\u0435": "e", "\u043e": "o", "\u0440": "p", "\u0441": "c", "\u0443": "y",
  "\u0445": "x", "\u0456": "i", "\u0458": "j", "\u0455": "s", "\u0501": "d", "\u04bb": "h",
  "\u04cf": "l", "\u043a": "k", "\u043c": "m", "\u043d": "h", "\u0442": "t", "\u0432": "b",
  // Greek
  "\u03b1": "a", "\u03b2": "b", "\u03b5": "e", "\u03b9": "i", "\u03ba": "k", "\u03bd": "v",
  "\u03bf": "o", "\u03c1": "p", "\u03c4": "t", "\u03c5": "u", "\u03c7": "x", "\u03c9": "w",
  "\u03bb": "l", "\u03bc": "m",
  // Leetspeak / symbols
  "0": "o", "1": "l", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "9": "g",
  "@": "a", "$": "s", "!": "i", "|": "l",
};

/**
 * Canonical identity form for impersonation matching.
 *
 * NFKC folds full-width/compatibility characters, invisible and bidi controls are stripped,
 * common Cyrillic/Greek lookalikes and leetspeak are folded to Latin, and the result is
 * lowercased before pattern comparison. The stored handle is untouched.
 */
export function normalizeHandleIdentity(value) {
  const folded = String(value || "")
    .normalize("NFKC")
    .replace(/[\u200b-\u200f\u2060-\u2069\ufeff\u202a-\u202e]/g, "")
    .toLowerCase();
  let mapped = "";
  for (const char of folded) mapped += CONFUSABLE_MAP[char] ?? char;
  return mapped.replace(/[^a-z0-9# ._-]/g, "").trim();
}

export async function matchContentFilter(db, handle) {
  const normalized = normalizeHandleIdentity(handle);
  if (!normalized) return null;
  const now = Date.now();
  if (now - contentFilterCache.fetchedAt >= 60_000 || contentFilterCache.patterns.length === 0) {
    try {
      const rows = await db.prepare("SELECT pattern FROM content_filters").all();
      contentFilterCache = {
        fetchedAt: now,
        patterns: (rows.results || [])
          .map((row) => normalizeHandleIdentity(row.pattern))
          .filter(Boolean),
      };
    } catch {
      // Keep the previous snapshot.
    }
  }
  for (const pattern of contentFilterCache.patterns) {
    if (normalized.includes(pattern)) return pattern;
  }
  return null;
}

/** Boolean wrapper used by every impersonation-sensitive write path. */
export async function matchesHandleFilter(db, handle) {
  return Boolean(await matchContentFilter(db, handle));
}


export function invalidateContentFilterCache() {
  contentFilterCache = { fetchedAt: 0, patterns: [] };
}
