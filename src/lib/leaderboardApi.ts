import {
  LEADERBOARD_API_ORIGIN,
  getDeviceId,
  getErasureToken,
  getMachineUsername,
  isLeaderboardOptedIn,
  signRequestHeaders,
} from "./telemetry";
import { CURRENT_VERSION } from "../data/changelog";

export type LeaderboardWindow = "all" | "7d" | "30d";
export type LeaderboardPlatform = "all" | "desktop" | "extension";
export type LeaderboardSort = "orbs" | "quests" | "minutes";

export interface LeaderboardRow {
  id: string;
  username: string;
  displayName: string;
  platform: "Desktop" | "Extension";
  totalQuests: number;
  totalMinutes: number;
  totalOrbs: number;
  activeDays: number;
  favoriteGame: string;
  lastActiveAt: string;
}

export interface LeaderboardStats {
  totalUsers: number;
  desktopRunners: number;
  extensionUsers: number;
  totalQuests: number;
  totalMinutes: number;
  totalHours: number;
  totalOrbs: number;
  activeNow: number;
  desktopQuests: number;
  videoQuests: number;
}

export interface LeaderboardEvent {
  id: string;
  runner: string;
  platform: "Desktop" | "Extension";
  gameName: string;
  questTitle: string;
  method: "desktop" | "video";
  durationMinutes: number;
  orbs: number;
  completedAt: string;
}

export interface LeaderboardPage {
  status: "live" | "in_build";
  window: LeaderboardWindow;
  platform: LeaderboardPlatform;
  sort: LeaderboardSort;
  count: number;
  users: LeaderboardRow[];
  nextCursor: string | null;
}

export interface LeaderboardProfile {
  id: string;
  username: string;
  displayName: string;
  platform: "Desktop" | "Extension";
  totalQuests: number;
  totalMinutes: number;
  totalOrbs: number;
  activeDays: number;
  favoriteGame: string;
  lastActiveAt: string;
  clientVersion: string;
}

interface RequestOptions {
  method?: "GET" | "POST";
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 8000);
  try {
    const serializedBody = options.body ? JSON.stringify(options.body) : undefined;
    const proof = serializedBody ? await signRequestHeaders(serializedBody) : {};
    const response = await fetch(`${LEADERBOARD_API_ORIGIN}${path}`, {
      method: options.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(serializedBody ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
        ...proof,
      },
      body: serializedBody,
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    });
    const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
    if (!response.ok) {
      throw new Error(payload?.error || `Request failed with HTTP ${response.status}`);
    }
    return payload;
  } finally {
    clearTimeout(timeout);
  }
}

function platform(value: unknown): "Desktop" | "Extension" {
  return String(value || "").toLowerCase().includes("extension") ? "Extension" : "Desktop";
}

function mapRow(row: Record<string, unknown>): LeaderboardRow {
  return {
    id: String(row.id || ""),
    username: String(row.username || row.display_name || "runner"),
    displayName: String(row.display_name || row.username || "Runner"),
    platform: platform(row.platform),
    totalQuests: Number(row.total_quests) || 0,
    totalMinutes: Number(row.total_minutes) || 0,
    totalOrbs: Number(row.total_orbs) || 0,
    activeDays: Number(row.active_days) || 0,
    favoriteGame: String(row.favorite_game || "General Quests"),
    lastActiveAt: String(row.last_active_at || ""),
  };
}

export async function getLeaderboardPage(params: {
  window?: LeaderboardWindow;
  platform?: LeaderboardPlatform;
  sort?: LeaderboardSort;
  limit?: number;
  cursor?: string | null;
  query?: string;
}): Promise<LeaderboardPage> {
  const search = new URLSearchParams({
    window: params.window ?? "all",
    platform: params.platform ?? "all",
    sort: params.sort ?? "orbs",
    limit: String(params.limit ?? 50),
  });
  if (params.cursor) search.set("cursor", params.cursor);
  if (params.query?.trim()) search.set("q", params.query.trim());
  const payload = await request<{
    success?: boolean;
    leaderboardStatus?: string;
    window?: string;
    platform?: string;
    sort?: string;
    count?: number;
    users?: Array<Record<string, unknown>>;
    nextCursor?: string | null;
  }>(`/api/v2/leaderboard?${search.toString()}`);
  return {
    status: payload.leaderboardStatus === "live" ? "live" : "in_build",
    window: (payload.window as LeaderboardWindow) || (params.window ?? "all"),
    platform: (payload.platform as LeaderboardPlatform) || (params.platform ?? "all"),
    sort: (payload.sort as LeaderboardSort) || (params.sort ?? "orbs"),
    count: Number(payload.count) || 0,
    users: (payload.users || []).map(mapRow),
    nextCursor: payload.nextCursor || null,
  };
}

export async function getLeaderboardStats(): Promise<{
  status: "live" | "in_build";
  stats: LeaderboardStats;
}> {
  const payload = await request<{
    success?: boolean;
    leaderboardStatus?: string;
    stats?: Record<string, unknown>;
  }>("/api/v2/stats");
  const stats = payload.stats || {};
  return {
    status: payload.leaderboardStatus === "live" ? "live" : "in_build",
    stats: {
      totalUsers: Number(stats.totalUsers) || 0,
      desktopRunners: Number(stats.desktopRunners) || 0,
      extensionUsers: Number(stats.extensionUsers) || 0,
      totalQuests: Number(stats.totalQuests) || 0,
      totalMinutes: Number(stats.totalMinutes) || 0,
      totalHours: Number(stats.totalHours) || 0,
      totalOrbs: Number(stats.totalOrbs) || 0,
      activeNow: Number(stats.activeNow) || 0,
      desktopQuests: Number(stats.desktopQuests) || 0,
      videoQuests: Number(stats.videoQuests) || 0,
    },
  };
}

export async function getLeaderboardEvents(limit = 20): Promise<LeaderboardEvent[]> {
  const payload = await request<{ success?: boolean; events?: Array<Record<string, unknown>> }>(
    `/api/v2/events?limit=${Math.min(50, Math.max(1, limit))}`
  );
  return (payload.events || []).map((row) => ({
    id: String(row.id || ""),
    runner: String(row.runner || "Runner"),
    platform: platform(row.platform),
    gameName: String(row.game_name || "Unknown game"),
    questTitle: String(row.quest_title || "Discord Quest"),
    method: String(row.method || "desktop").toLowerCase() === "video" ? "video" : "desktop",
    durationMinutes: Number(row.duration_minutes) || 0,
    orbs: Number(row.orbs) || 0,
    completedAt: String(row.completed_at || ""),
  }));
}

export async function getLeaderboardProfile(id: string): Promise<{
  profile: LeaderboardProfile;
  events: LeaderboardEvent[];
}> {
  const payload = await request<{
    success?: boolean;
    profile?: Record<string, unknown>;
    events?: Array<Record<string, unknown>>;
  }>(`/api/v2/profile?id=${encodeURIComponent(id)}`);
  const row = payload.profile || {};
  return {
    profile: {
      id: String(row.id || ""),
      username: String(row.username || "runner"),
      displayName: String(row.display_name || row.username || "Runner"),
      platform: platform(row.platform),
      totalQuests: Number(row.total_quests) || 0,
      totalMinutes: Number(row.total_minutes) || 0,
      totalOrbs: Number(row.total_orbs) || 0,
      activeDays: Number(row.active_days) || 0,
      favoriteGame: String(row.favorite_game || "General Quests"),
      lastActiveAt: String(row.last_active_at || ""),
      clientVersion: String(row.client_version || "unknown"),
    },
    events: (payload.events || []).map((event) => ({
      id: String(event.id || ""),
      runner: String(row.username || "Runner"),
      platform: platform(row.platform),
      gameName: String(event.game_name || "Unknown game"),
      questTitle: String(event.quest_title || "Discord Quest"),
      method: String(event.method || "desktop").toLowerCase() === "video" ? "video" : "desktop",
      durationMinutes: Number(event.duration_minutes) || 0,
      orbs: Number(event.orbs) || 0,
      completedAt: String(event.completed_at || ""),
    })),
  };
}

export interface MyCloudRecord {
  success: boolean;
  profile: Record<string, unknown>;
  events: Array<Record<string, unknown>>;
}

/**
 * Fetch the caller's own opted-in cloud record for a portability export. Authenticated by the
 * device identifier and erasure token; never called when the leaderboard is off.
 */
export async function fetchMyCloudRecord(): Promise<MyCloudRecord | null> {
  if (!isLeaderboardOptedIn()) return null;
  return request<MyCloudRecord>(`/api/user/logs`, {
    method: "POST",
    body: { deviceId: getDeviceId(), erasureToken: getErasureToken() },
    timeoutMs: 10000,
  });
}

export async function sendLeaderboardConsent(): Promise<{ success: boolean; username?: string; userId?: string }> {
  if (!isLeaderboardOptedIn()) return { success: false };
  return request(`/api/v2/consent`, {
    method: "POST",
    body: {
      deviceId: getDeviceId(),
      erasureToken: getErasureToken(),
      hasOptedIn: true,
      username: getMachineUsername(),
      platform: typeof navigator !== "undefined" ? navigator.platform || "Desktop" : "Desktop",
      clientVersion: CURRENT_VERSION,
    },
  });
}

export async function submitLeaderboardCompletion(payload: {
  gameId: string;
  gameName: string;
  questTitle: string;
  durationMinutes: number;
  method?: "desktop" | "video";
  sessionToken: string;
}): Promise<{ success: boolean; message?: string }> {
  if (!isLeaderboardOptedIn()) return { success: false, message: "Leaderboard telemetry is off." };
  const { sessionToken, ...publicPayload } = payload;
  return request(`/api/v2/quest-events`, {
    method: "POST",
    headers: { "X-LQ-Session": sessionToken },
    body: {
      deviceId: getDeviceId(),
      erasureToken: getErasureToken(),
      hasOptedIn: true,
      username: getMachineUsername(),
      platform: typeof navigator !== "undefined" ? navigator.platform || "Desktop" : "Desktop",
      clientVersion: CURRENT_VERSION,
      ...publicPayload,
    },
  });
}

export async function checkLeaderboardHandle(candidate: string, userId?: string) {
  const search = new URLSearchParams({ name: candidate.trim().toLowerCase() });
  if (userId) search.set("userId", userId);
  return request<{ available: boolean; reason?: string }>(`/api/v2/identity?${search.toString()}`, {
    timeoutMs: 6000,
  });
}

export async function updateLeaderboardHandle(candidate: string) {
  return request<{ success: boolean; username?: string; error?: string }>(`/api/v2/identity`, {
    method: "POST",
    body: {
      deviceId: getDeviceId(),
      erasureToken: getErasureToken(),
      username: candidate.trim().toLowerCase(),
    },
    timeoutMs: 6000,
  });
}

export async function eraseLeaderboardV2() {
  return request<{ success: boolean; deleted?: boolean; message?: string; error?: string }>(
    `/api/v2/erase`,
    {
      method: "POST",
      body: {
        deviceId: getDeviceId(),
        erasureToken: getErasureToken(),
      },
      timeoutMs: 8000,
    }
  );
}

export { LEADERBOARD_API_ORIGIN };

export async function recoverLeaderboardIdentity(payload: {
  handle: string;
  recoveryToken: string;
}): Promise<{ success: boolean; username?: string; userId?: string; error?: string }> {
  return request(`/api/v2/identity/recover`, {
    method: "POST",
    body: {
      deviceId: getDeviceId(),
      erasureToken: getErasureToken(),
      recoveryToken: payload.recoveryToken.trim(),
      handle: payload.handle.trim().toLowerCase(),
    },
    timeoutMs: 8000,
  });
}
