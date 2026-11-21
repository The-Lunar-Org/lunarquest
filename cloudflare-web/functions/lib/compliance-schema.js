/**
 * Pure compliance-manifest schema helpers. No imports so both the request path and the
 * configuration layer can share validation without a module cycle.
 */

export const COMPLIANCE_SCHEMA_VERSION = 1;

/** Feature keys the desktop client understands. Unknown values are dropped before publication. */
export const COMPLIANCE_FEATURES = new Set([
  "quest_runner",
  "video_quests",
  "larp_studio",
  "console_presets",
  "leaderboard",
  "runners",
  "diagnostics",
  "extension",
]);

const APP_ID = /^\d{5,25}$/;

/** Stable, recursive JSON serialisation so a signature survives key-order changes. */
export function canonicalJson(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
}

export function normalizeBlockedAppIds(value) {
  let list = value;
  if (typeof value === "string") {
    try {
      list = JSON.parse(value);
    } catch {
      list = value.split(/[,\s]+/);
    }
  }
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  for (const item of list) {
    const id = String(item ?? "").trim();
    if (APP_ID.test(id)) seen.add(id);
    if (seen.size >= 500) break;
  }
  return [...seen];
}

export function normalizeDisabledFeatures(value) {
  let list = value;
  if (typeof value === "string") {
    try {
      list = JSON.parse(value);
    } catch {
      list = value.split(/[,\s]+/);
    }
  }
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  for (const item of list) {
    const feature = String(item ?? "").trim().toLowerCase();
    if (COMPLIANCE_FEATURES.has(feature)) seen.add(feature);
  }
  return [...seen];
}

