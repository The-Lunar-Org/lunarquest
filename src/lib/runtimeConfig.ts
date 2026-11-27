/**
 * Remote runtime configuration client.
 *
 * Small catalog/copy/feature changes are fetched from the edge and cached locally so they can be
 * applied without rebuilding the desktop app. The payload is non-executable: no HTML, no code,
 * no executable names, and no new processes. Invalid payloads are ignored in favour of the last
 * verified cache or built-in defaults.
 */

import { useSyncExternalStore } from "react";
import type { GameEntry } from "../types";
import { EDGE_API_ORIGIN } from "./telemetry";

export type RuntimeAnnouncementTone = "info" | "warn" | "maintenance";

export interface RuntimeCatalogOverride {
  id: string;
  name?: string;
  category?: string;
  questTitle?: string;
  questReward?: string;
  endsAt?: string;
  isLiveQuest?: boolean;
  isPopular?: boolean;
}

export interface RuntimeConfig {
  schemaVersion: 1;
  updatedAt: string;
  announcement: {
    active: boolean;
    id: string;
    tone: RuntimeAnnouncementTone;
    title: string;
    body: string;
    href: string;
  };
  features: {
    videoQuests: boolean;
    larpStudio: boolean;
    runners: boolean;
    diagnostics: boolean;
    setupGuide: boolean;
  };
  catalogOverrides: RuntimeCatalogOverride[];
  maintenance: {
    active: boolean;
    message: string;
  };
}

export const DEFAULT_RUNTIME_CONFIG: RuntimeConfig = {
  schemaVersion: 1,
  updatedAt: "",
  announcement: { active: false, id: "", tone: "info", title: "", body: "", href: "" },
  features: {
    videoQuests: true,
    larpStudio: true,
    runners: true,
    diagnostics: true,
    setupGuide: true,
  },
  catalogOverrides: [],
  maintenance: { active: false, message: "" },
};

const CACHE_KEY = "lunarquest_runtime_config_v1";
const DISMISS_KEY = "lunarquest_runtime_notice_dismissed";
const REFRESH_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5_000;
const SAFE_HREF = /^(?:\/(?!\/)|https:\/\/lunarquest\.pages\.dev\/|https:\/\/discord\.gg\/|https:\/\/discord\.com\/invite\/)/;

function string(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f]/g, "").slice(0, max) : "";
}

function safeHref(value: unknown): string {
  const raw = string(value, 300).trim();
  if (!raw || !SAFE_HREF.test(raw)) return "";
  return raw;
}

function normalizeOverride(raw: unknown): RuntimeCatalogOverride | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const id = string(row.id, 24).replace(/[^0-9]/g, "");
  if (!/^\d{17,20}$/.test(id)) return null;
  const endsAt = string(row.endsAt, 40);
  return {
    id,
    ...(typeof row.name === "string" ? { name: string(row.name, 64) } : {}),
    ...(typeof row.category === "string" ? { category: string(row.category, 64) } : {}),
    ...(typeof row.questTitle === "string" ? { questTitle: string(row.questTitle, 80) } : {}),
    ...(typeof row.questReward === "string" ? { questReward: string(row.questReward, 24) } : {}),
    ...(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(endsAt) ? { endsAt } : {}),
    ...(typeof row.isLiveQuest === "boolean" ? { isLiveQuest: row.isLiveQuest } : {}),
    ...(typeof row.isPopular === "boolean" ? { isPopular: row.isPopular } : {}),
  };
}

export function normalizeRuntimeConfig(raw: unknown): RuntimeConfig {
  if (!raw || typeof raw !== "object") return DEFAULT_RUNTIME_CONFIG;
  const value = raw as Record<string, unknown>;
  const announcement = (value.announcement && typeof value.announcement === "object"
    ? value.announcement
    : {}) as Record<string, unknown>;
  const features = (value.features && typeof value.features === "object"
    ? value.features
    : {}) as Record<string, unknown>;
  const maintenance = (value.maintenance && typeof value.maintenance === "object"
    ? value.maintenance
    : {}) as Record<string, unknown>;
  const tone: RuntimeAnnouncementTone =
    announcement.tone === "warn" || announcement.tone === "maintenance" ? announcement.tone : "info";
  const overrides = Array.isArray(value.catalogOverrides)
    ? value.catalogOverrides.map(normalizeOverride).filter((row): row is RuntimeCatalogOverride => Boolean(row)).slice(0, 50)
    : [];
  const title = string(announcement.title, 80);
  return {
    schemaVersion: 1,
    updatedAt: string(value.updatedAt, 40),
    announcement: {
      active: announcement.active === true && Boolean(title),
      id: string(announcement.id, 40).replace(/[^a-zA-Z0-9_-]/g, ""),
      tone,
      title,
      body: string(announcement.body, 400),
      href: title ? safeHref(announcement.href) : "",
    },
    features: {
      videoQuests: features.videoQuests !== false,
      larpStudio: features.larpStudio !== false,
      runners: features.runners !== false,
      diagnostics: features.diagnostics !== false,
      setupGuide: features.setupGuide !== false,
    },
    catalogOverrides: overrides,
    maintenance: {
      active: maintenance.active === true,
      message: string(maintenance.message, 280),
    },
  };
}

function readCache(): RuntimeConfig {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return DEFAULT_RUNTIME_CONFIG;
    return normalizeRuntimeConfig(JSON.parse(raw));
  } catch {
    return DEFAULT_RUNTIME_CONFIG;
  }
}

let current = readCache();
const listeners = new Set<() => void>();
let started = false;

function emit(next: RuntimeConfig): void {
  current = next;
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // A broken subscriber must not stop the others.
    }
  });
}

function cache(config: RuntimeConfig): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(config));
  } catch {
    // The in-memory value still applies for this session.
  }
}

export async function refreshRuntimeConfig(): Promise<RuntimeConfig> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(`${EDGE_API_ORIGIN}/api/v2/runtime-config`, {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      credentials: "omit",
      signal: controller.signal,
    });
    if (!response.ok) return current;
    const body = (await response.json()) as { success?: boolean; config?: unknown };
    if (!body?.success || !body.config) return current;
    const next = normalizeRuntimeConfig(body.config);
    cache(next);
    emit(next);
    return next;
  } catch {
    return current;
  } finally {
    clearTimeout(timer);
  }
}

export function startRuntimeConfigSync(): () => void {
  if (started) return () => undefined;
  started = true;
  void refreshRuntimeConfig();
  const interval = window.setInterval(() => {
    if (document.visibilityState === "visible") void refreshRuntimeConfig();
  }, REFRESH_MS);
  const onVisible = () => {
    if (document.visibilityState === "visible") void refreshRuntimeConfig();
  };
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    started = false;
    window.clearInterval(interval);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

export function useRuntimeConfig(): RuntimeConfig {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => current
  );
}

export function isRuntimeNoticeDismissed(id: string): boolean {
  if (!id) return false;
  try {
    return localStorage.getItem(DISMISS_KEY) === id;
  } catch {
    return false;
  }
}

export function dismissRuntimeNotice(id: string): void {
  if (!id) return;
  try {
    localStorage.setItem(DISMISS_KEY, id);
  } catch {
    // Dismissal is cosmetic; the notice simply remains visible.
  }
}

/** Apply metadata-only overrides to known catalog entries. Never adds or spawns a new process. */
export function applyRuntimeOverrides<T extends Pick<GameEntry, "id">>(entries: T[], config: RuntimeConfig): T[] {
  if (config.catalogOverrides.length === 0) return entries;
  const byId = new Map(config.catalogOverrides.map((row) => [row.id, row]));
  return entries.map((entry) => {
    const override = byId.get(entry.id);
    if (!override) return entry;
    const { id: _id, ...metadata } = override;
    return { ...entry, ...metadata };
  });
}
