import type { GameEntry } from "../types";

/** Stable key for a catalog entry, including custom games without a Discord application ID. */
export function gameKey(game: Pick<GameEntry, "id" | "name">): string {
  const id = game.id?.trim();
  return id ? id : `custom:${game.name.trim().toLowerCase()}`;
}

/** Per-game duration wins over the app-wide setting; 0 means continuous. */
export function durationFor(game: Pick<GameEntry, "questDurationSeconds"> | null | undefined, fallback: number): number {
  const value = game?.questDurationSeconds;
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

/**
 * Adds randomized human-like variance (+45s to +4m15s) to non-zero quest durations
 * so sessions do not terminate at identical deterministic timestamps.
 */
export function jitteredDurationFor(
  game: Pick<GameEntry, "questDurationSeconds"> | null | undefined,
  fallback: number
): number {
  const base = durationFor(game, fallback);
  if (base <= 0) return 0;
  const jitter = 45 + Math.floor(Math.random() * 211); // 45s .. 255s
  return base + jitter;
}

export function formatDuration(seconds: number): string {
  if (seconds <= 0) return "Continuous";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  if (hours > 0) {
    return remainingSeconds > 0
      ? `${hours}h ${minutes.toString().padStart(2, "0")}m ${remainingSeconds.toString().padStart(2, "0")}s`
      : `${hours}h ${minutes.toString().padStart(2, "0")}m`;
  }
  return remainingSeconds > 0
    ? `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`
    : `${minutes}:00`;
}

export function orbsFromReward(reward?: string | null): number {
  if (!reward) return 0;
  const match = reward.match(/([\d,]+)\s*orbs?/i);
  if (!match) return 0;
  const value = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(value) ? value : 0;
}
