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
