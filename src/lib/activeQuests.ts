import type { GameEntry } from "../types";

const END_DATE = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/** Accept ISO strings or Unix seconds/milliseconds from tolerant feed parsing. */
export function parseQuestEnd(value: GameEntry["endsAt"]): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") {
    return value > 1_000_000_000_000 ? value : value * 1000;
  }
  const text = String(value).trim();
  if (!text) return null;
  const numeric = Number(text);
  if (Number.isFinite(numeric)) {
    return numeric > 1_000_000_000_000 ? numeric : numeric * 1000;
  }
  const parsed = Date.parse(text);
  return Number.isNaN(parsed) ? null : parsed;
}

export function isQuestExpired(value: GameEntry["endsAt"]): boolean {
  const end = parseQuestEnd(value);
  return end !== null && end < Date.now();
}

const ENDING_SOON_MS = 72 * 60 * 60 * 1000;
const END_DATE_UTC = new Intl.DateTimeFormat("en", {
  month: "2-digit",
  day: "2-digit",
  timeZone: "UTC",
});

export function questRemainingMs(value: GameEntry["endsAt"]): number | null {
  const end = parseQuestEnd(value);
  return end === null ? null : end - Date.now();
}

/** Quests inside the final 72 hours get an explicit countdown badge. */
export function isQuestEndingSoon(value: GameEntry["endsAt"]): boolean {
  const remaining = questRemainingMs(value);
  return remaining !== null && remaining > 0 && remaining <= ENDING_SOON_MS;
}

/** Compact countdown: `ENDS IN 18H`, `ENDS IN 2D`, or `ENDS 11/23` beyond two days. */
export function formatQuestCountdown(value: GameEntry["endsAt"]): string {
  const remaining = questRemainingMs(value);
  if (remaining === null) return "";
  if (remaining <= 0) return "ENDED";
  const hours = Math.ceil(remaining / 3_600_000);
  if (hours <= 48) return `ENDS IN ${hours}H`;
  const days = Math.ceil(remaining / 86_400_000);
  if (days <= 3) return `ENDS IN ${days}D`;
  const end = parseQuestEnd(value);
  if (end === null) return "";
  return `ENDS ${END_DATE_UTC.format(new Date(end))}`;
}

const COMPLETION_STORAGE_KEY = "lunarquest_completed_quests_v1";

export interface QuestCompletionStore {
  /** Quest keys the user (or a finished timer) marked complete. */
  completed: Record<string, number>;
  /** Explicit re-opens that override a prior/ledger completion. */
  reopened: Record<string, number>;
}

function readCompletionStore(): QuestCompletionStore {
  try {
    const raw = localStorage.getItem(COMPLETION_STORAGE_KEY);
    if (!raw) return { completed: {}, reopened: {} };
    const parsed = JSON.parse(raw) as Partial<QuestCompletionStore> | null;
    const completed =
      parsed && typeof parsed.completed === "object" && parsed.completed ? parsed.completed : {};
    const reopened =
      parsed && typeof parsed.reopened === "object" && parsed.reopened ? parsed.reopened : {};
    return { completed, reopened };
  } catch {
    return { completed: {}, reopened: {} };
  }
}

function writeCompletionStore(store: QuestCompletionStore): void {
  try {
    localStorage.setItem(COMPLETION_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Persistence is best-effort.
  }
}

/** Canonical completion identity: campaign/quest id plus Discord application id. */
export function questCompletionKey(
  game: Pick<GameEntry, "id" | "name" | "questTitle" | "campaignId">
): string {
  const campaign = (game.campaignId || game.questTitle || game.name || "").trim().toLowerCase();
  const appId = (game.id || game.name || "").trim().toLowerCase();
  return `${campaign || "quest"}::${appId}`;
}

export function loadQuestCompletionStore(): QuestCompletionStore {
  return readCompletionStore();
}

export function markQuestCompleted(
  game: Pick<GameEntry, "id" | "name" | "questTitle" | "campaignId">
): QuestCompletionStore {
  const store = readCompletionStore();
  const key = questCompletionKey(game);
  store.completed[key] = Date.now();
  delete store.reopened[key];
  writeCompletionStore(store);
  return store;
}

/** Toggle a completion record; re-opening is recorded so a ledger entry cannot re-complete it. */
export function toggleQuestCompleted(
  game: Pick<GameEntry, "id" | "name" | "questTitle" | "campaignId">
): QuestCompletionStore {
  const store = readCompletionStore();
  const key = questCompletionKey(game);
  if (store.completed[key]) {
    delete store.completed[key];
    store.reopened[key] = Date.now();
  } else {
    store.completed[key] = Date.now();
    delete store.reopened[key];
  }
  writeCompletionStore(store);
  return store;
}

/** True when a game is complete by manual record, timer, or the local ledger app-id entry. */
export function isQuestCompleted(
  game: Pick<GameEntry, "id" | "name" | "questTitle" | "campaignId">,
  store: QuestCompletionStore,
  ledgerAppIds?: Set<string>
): boolean {
  const key = questCompletionKey(game);
  if (store.reopened[key]) return false;
  if (store.completed[key]) return true;
  const appId = String(game.id || "").trim();
  return Boolean(appId && ledgerAppIds?.has(appId));
}

/** Normalized title used for cross-surface session matching. */
export function normalizedTitle(value: string): string {
  return value
    .toLowerCase()
    .replace(/\b(quest|event|campaign)\b/g, "")
    .replace(/[^a-z0-9]+/g, "")
    .trim();
}

export function formatQuestEnd(value: GameEntry["endsAt"]): string {
  const end = parseQuestEnd(value);
  if (end === null) return "";
  const remaining = end - Date.now();
  if (remaining <= 0) return "Expired";
  const days = Math.ceil(remaining / 86_400_000);
  if (days <= 1) return "Ends today";
  if (days <= 7) return `${days}d left`;
  return `Ends ${END_DATE.format(new Date(end))}`;
}

export function isVideoQuest(game: GameEntry): boolean {
  return (game.taskType ?? "").toLowerCase() === "video";
}

export function questTaskTypeLabel(game: GameEntry): "VIDEO QUEST" | "GAMEPLAY" {
  return isVideoQuest(game) ? "VIDEO QUEST" : "GAMEPLAY";
}

export function hasCjk(text: string): boolean {
  return /[\u3000-\u303f\u3040-\u309f\u30a0-\u30ff\uff00-\uffef\u4e00-\u9faf\u3400-\u4dbf\uac00-\ud7af]/.test(
    text
  );
}

export interface NormalizedQuestTitle {
  title: string;
  subtitle: string;
  isRegional: boolean;
}

export function normalizeQuestTitle(
  game: GameEntry,
  catalogById?: Map<string, GameEntry>
): NormalizedQuestTitle {
  let cleanTitle = game.name.trim();
  let subtitle = (game.questTitle || "").trim();
  const cjkInTitle = hasCjk(cleanTitle);
  const cjkInSubtitle = hasCjk(subtitle);
  const isRegional = cjkInTitle || cjkInSubtitle;

  if (cjkInTitle && catalogById && catalogById.has(game.id)) {
    const matched = catalogById.get(game.id)!;
    if (!hasCjk(matched.name)) {
      subtitle = cleanTitle; // Preserve original promo text in subtitle
      cleanTitle = matched.name;
    }
  }

  // If subtitle equals title, clear it
  if (subtitle.toLowerCase() === cleanTitle.toLowerCase()) {
    subtitle = "";
  }

  return {
    title: cleanTitle,
    subtitle,
    isRegional,
  };
}

export function questSourceLabel(source: GameEntry["source"]): string {
  if (source === "community") return "Community verified";
  if (source === "builtin") return "Built-in lineup";
  return "Live feed";
}
