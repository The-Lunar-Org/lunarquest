/**
 * Remote runtime configuration.
 *
 * The desktop app fetches this small, non-executable document so catalog metadata, feature
 * visibility, notices, and support links can change without a binary rebuild. It is admin-written,
 * strictly allowlisted, and cached offline. It can never inject HTML, code, or new executables.
 */

import { cleanText, jsonResponse, sha256Hex } from "./core.js";

export const RUNTIME_CONFIG_KEY = "runtime_config";
export const MAX_RUNTIME_CONFIG_BYTES = 48 * 1024;

export const DEFAULT_RUNTIME_CONFIG = Object.freeze({
  schemaVersion: 1,
  updatedAt: "",
  announcement: {
    active: false,
    id: "",
    tone: "info",
    title: "",
    body: "",
    href: "",
  },
  features: {
    videoQuests: true,
    larpStudio: true,
    runners: true,
    diagnostics: true,
    setupGuide: true,
  },
  catalogOverrides: [],
  maintenance: {
    active: false,
    message: "",
  },
});

const TONES = new Set(["info", "warn", "maintenance"]);
const SAFE_HREF = /^(?:\/(?!\/)|https:\/\/lunarquest\.pages\.dev\/|https:\/\/discord\.gg\/|https:\/\/discord\.com\/invite\/)/;

function text(value, maxLength) {
  const cleaned = cleanText(value, maxLength);
  if (cleaned.includes("<") || cleaned.includes(">")) {
    throw new Error("Runtime config text may not contain HTML.");
  }
  return cleaned;
}

function href(value) {
  const cleaned = cleanText(value, 300);
  if (!cleaned) return "";
  if (!SAFE_HREF.test(cleaned) || /[\u0000-\u001f]/.test(cleaned)) {
    throw new Error("Runtime config href must be a same-site path or an approved HTTPS URL.");
  }
  return cleaned;
}

function bool(value, fallback) {
  return typeof value === "boolean" ? value : fallback;
}

function catalogOverride(row) {
  if (!row || typeof row !== "object") throw new Error("Each catalog override must be an object.");
  const id = cleanText(row.id, 24).replace(/[^0-9]/g, "");
  if (!/^\d{17,20}$/.test(id)) throw new Error("Catalog override id must be a Discord application id.");
  const endsAt = cleanText(row.endsAt, 40);
  if (endsAt && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(endsAt)) {
    throw new Error("Catalog override endsAt must be an ISO 8601 UTC timestamp.");
  }
  return {
    id,
    name: row.name === undefined ? undefined : text(row.name, 64),
    category: row.category === undefined ? undefined : text(row.category, 64),
    questTitle: row.questTitle === undefined ? undefined : text(row.questTitle, 80),
    questReward: row.questReward === undefined ? undefined : text(row.questReward, 24),
    endsAt: endsAt || undefined,
    isLiveQuest: row.isLiveQuest === undefined ? undefined : bool(row.isLiveQuest, false),
    isPopular: row.isPopular === undefined ? undefined : bool(row.isPopular, false),
  };
}

export function normalizeRuntimeConfig(input, { touch = false } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Runtime config must be an object.");
  }
  const announcement = input.announcement && typeof input.announcement === "object" ? input.announcement : {};
  const features = input.features && typeof input.features === "object" ? input.features : {};
  const maintenance = input.maintenance && typeof input.maintenance === "object" ? input.maintenance : {};
  const overrides = Array.isArray(input.catalogOverrides) ? input.catalogOverrides : [];
  if (overrides.length > 50) throw new Error("At most 50 catalog overrides are allowed.");
  const tone = TONES.has(announcement.tone) ? announcement.tone : "info";
  const storedUpdatedAt = cleanText(input.updatedAt, 40);
  const normalized = {
    schemaVersion: 1,
    updatedAt: touch || !storedUpdatedAt ? new Date().toISOString() : storedUpdatedAt,
    announcement: {
      active: bool(announcement.active, false),
      id: text(announcement.id, 40).replace(/[^a-zA-Z0-9_-]/g, ""),
      tone,
      title: text(announcement.title, 80),
      body: text(announcement.body, 400),
      href: href(announcement.href),
    },
    features: {
      videoQuests: bool(features.videoQuests, true),
      larpStudio: bool(features.larpStudio, true),
      runners: bool(features.runners, true),
      diagnostics: bool(features.diagnostics, true),
      setupGuide: bool(features.setupGuide, true),
    },
    catalogOverrides: overrides.map(catalogOverride),
    maintenance: {
      active: bool(maintenance.active, false),
      message: text(maintenance.message, 280),
    },
  };
  if (normalized.announcement.active && !normalized.announcement.title) {
    throw new Error("An active announcement requires a title.");
  }
  if (normalized.announcement.href && !normalized.announcement.title) {
    throw new Error("An announcement link requires a title.");
  }
  if (new TextEncoder().encode(JSON.stringify(normalized)).length > MAX_RUNTIME_CONFIG_BYTES) {
    throw new Error("Runtime config exceeds the 48 KB ceiling.");
  }
  return normalized;
}

export async function readRuntimeConfig(db) {
  try {
    const row = await db.prepare("SELECT value FROM system_state WHERE key = ?").bind(RUNTIME_CONFIG_KEY).first();
    if (!row?.value) return { ...DEFAULT_RUNTIME_CONFIG };
    const parsed = JSON.parse(row.value);
    return normalizeRuntimeConfig({ ...parsed, updatedAt: parsed.updatedAt || "" });
  } catch {
    return { ...DEFAULT_RUNTIME_CONFIG };
  }
}

export async function writeRuntimeConfig(db, config) {
  const normalized = normalizeRuntimeConfig(config, { touch: true });
  await db
    .prepare(
      "INSERT INTO system_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    )
    .bind(RUNTIME_CONFIG_KEY, JSON.stringify(normalized))
    .run();
  return normalized;
}

export async function runtimeConfigResponse(db, origin) {
  const config = await readRuntimeConfig(db);
  const revision = (await sha256Hex(JSON.stringify(config))).slice(0, 16);
  return jsonResponse(
    { success: true, revision, config },
    200,
    origin,
    { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" }
  );
}
