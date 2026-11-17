import { invoke } from "@tauri-apps/api/core";
import type { LedgerSummary } from "../types";

const recorded = new Set<string>();

/**
 * Persist a completed quest to the local achievements vault. This is local-only and always runs,
 * independent of the optional community leaderboard. The backend also de-duplicates by key.
 */
export async function recordLocalCompletion(params: {
  key: string;
  appId: string;
  gameName: string;
  durationMinutes: number;
  orbs: number;
}): Promise<LedgerSummary | null> {
  if (recorded.has(params.key)) return null;
  recorded.add(params.key);
  try {
    return await invoke<LedgerSummary>("record_quest_completion", {
      completionKey: params.key,
      appId: params.appId,
      gameName: params.gameName,
      durationMinutes: Math.max(0, Math.round(params.durationMinutes)),
      orbs: Math.max(0, Math.round(params.orbs)),
    });
  } catch (error) {
    recorded.delete(params.key);
    console.warn("[LunarQuest] Local ledger write skipped:", error);
    return null;
  }
}
