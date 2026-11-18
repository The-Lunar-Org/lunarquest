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
  return game.taskType === "video";
}

export function questSourceLabel(source: GameEntry["source"]): string {
  if (source === "community") return "Community verified";
  if (source === "builtin") return "Built-in lineup";
  return "Live feed";
}
