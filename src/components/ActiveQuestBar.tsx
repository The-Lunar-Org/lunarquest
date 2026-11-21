import React, { useEffect, useState } from "react";
import { CheckCircle2, Layers, Square, Timer } from "lucide-react";
import confetti from "canvas-confetti";
import { ActiveGameRecord } from "../types";
import { GameBadge } from "./GameBadge";
import { questAudio } from "../utils/audioChime";
import { isLeaderboardOptedIn, reportQuestCompletionSafely, getSavedHandle, beginQuestSession, getQuestSessionToken, clearQuestSession, abandonQuestSession } from "../lib/telemetry";
import { recordLocalCompletion } from "../lib/ledger";
import { isAppBlocked } from "../lib/compliance";
import { formatDuration } from "../lib/games";
import { CURRENT_VERSION } from "../data/changelog";
import { Button } from "./ui/Button";
import { MutedQuestAdSlot } from "./MutedQuestAdSlot";
import { LEADERBOARD_API_ORIGIN } from "../lib/telemetry";

interface ActiveQuestBarProps {
  activeGames: ActiveGameRecord[];
  onStop: (execName: string) => Promise<void>;
  onExtend?: (execName: string, extraSeconds?: number) => Promise<void> | void;
  onStopAll?: () => Promise<void>;
  isStopping: boolean;
  questDurationSeconds?: number;
  orbsFor?: (appId: number) => number;
  /** Notify the shell so the Live view can persist a completion record. */
  onQuestCompleted?: (appId: string) => void;
}

const SingleActiveGameRow: React.FC<{
  game: ActiveGameRecord;
  onStop: (execName: string) => Promise<void>;
  onExtend?: (execName: string, extraSeconds?: number) => Promise<void> | void;
  isStopping: boolean;
  questDurationSeconds: number;
  orbs: number;
  onQuestCompleted?: (appId: string) => void;
}> = ({ game, onStop, onExtend, isStopping, questDurationSeconds, orbs, onQuestCompleted }) => {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [hasCelebrated, setHasCelebrated] = useState(false);
  const targetSeconds = game.duration_seconds ?? questDurationSeconds;
  const continuous = targetSeconds <= 0;

  // Open the server-timed session when the quest actually starts, so the edge can verify
  // real elapsed time instead of trusting a completion claim. The token is cached by launch
  // time, so remounting this view cannot open a second overlapping session.
  useEffect(() => {
    if (continuous || !isLeaderboardOptedIn()) return;
    let cancelled = false;
    beginQuestSession({
      gameId: String(game.app_id),
      gameName: game.game_name,
      durationMinutes: Math.max(1, Math.round(targetSeconds / 60)),
      launchedAt: game.launched_at,
    })
      .then(() => undefined)
      .catch((error) => {
        if (!cancelled) console.warn("[LunarQuest Session]", error);
      });
    return () => {
      cancelled = true;
    };
  }, [continuous, game.app_id, game.game_name, game.launched_at, targetSeconds]);

  useEffect(() => {
    const updateElapsed = () => {
      const now = Math.floor(Date.now() / 1000);
      const elapsed = Math.max(0, now - game.launched_at);
      setElapsedSeconds(elapsed);

      if (!continuous && elapsed >= targetSeconds && !hasCelebrated) {
        setHasCelebrated(true);
        questAudio.playClaimChime();
        confetti({
          particleCount: 80,
          spread: 60,
          origin: { y: 0.6 },
          colors: ["#ffffff", "#e4e4e7", "#a1a1aa"],
        });

        void recordLocalCompletion({
          key: `native:${game.exec_name}:${game.launched_at}`,
          appId: String(game.app_id),
          gameName: game.game_name,
          durationMinutes: targetSeconds / 60,
          orbs,
        });
        onQuestCompleted?.(String(game.app_id));

        if (isLeaderboardOptedIn() && !isAppBlocked(game.app_id)) {
          reportQuestCompletionSafely({
            username: getSavedHandle(),
            platform: "Desktop",
            clientVersion: CURRENT_VERSION,
            gameId: String(game.app_id),
            gameName: game.game_name,
            questTitle: `${game.game_name} Quest`,
            durationMinutes: targetSeconds / 60,
            method: "desktop",
          }, undefined, getQuestSessionToken(String(game.app_id), game.launched_at) || undefined).then((result) => {
            if (result.success) clearQuestSession(String(game.app_id), game.launched_at);
          }).catch((error) => {
            console.warn("[LunarQuest Safe Telemetry]", error);
          });
        }
      }
    };

    updateElapsed();
    const interval = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      updateElapsed();
    }, 1000);
    return () => window.clearInterval(interval);
  }, [continuous, game, hasCelebrated, onQuestCompleted, orbs, targetSeconds]);

  const progress = continuous
    ? 0
    : Math.min(100, Math.round((elapsedSeconds / targetSeconds) * 100));
  const complete = !continuous && progress >= 100;

  // Visual counterpart to the claim chime for deaf and hard-of-hearing users:
  // a window/taskbar title badge that persists until the session is stopped.
  useEffect(() => {
    if (!complete) return;
    const previousTitle = document.title;
    document.title = `Quest ready · ${game.game_name} — LunarQuest`;
    return () => {
      document.title = previousTitle;
    };
  }, [complete, game.game_name]);
  const minutes = Math.floor(elapsedSeconds / 60).toString().padStart(2, "0");
  const seconds = (elapsedSeconds % 60).toString().padStart(2, "0");

  return (
    <div className="flex min-h-[42px] items-center gap-3 border-b border-[var(--border-subtle)] py-2 last:border-b-0">
      <GameBadge name={game.game_name} appId={String(game.app_id)} size={30} className="shrink-0 rounded-md" />
      <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[12px] font-semibold text-[var(--text-primary)]">
            {game.game_name}
          </span>
          <span className="flex shrink-0 items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-[var(--success)]">
            <span className={`h-1.5 w-1.5 rounded-full bg-[var(--success)] ${complete ? "" : "live-dot"}`} />
            {complete ? "Ready" : "Active"}
          </span>
        </div>
        <div className="flex items-center gap-3 sm:max-w-[340px] flex-1">
          <div className="h-[4px] min-w-[80px] flex-1 overflow-hidden rounded-full bg-[var(--surface-active)]">
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${complete ? "bg-[var(--success)]" : "bg-[var(--text-secondary)]"}`}
              style={{ width: `${progress}%` }}
            />
          </div>
          <span
            className="flex shrink-0 items-center gap-1 font-mono text-[9.5px] tabular-nums text-[var(--text-secondary)]"
            title="Discord updates quest % in batches (~60-90s)"
          >
            <Timer className="h-3 w-3 text-[var(--text-tertiary)]" />
            {minutes}:{seconds} / {continuous ? "continuous" : formatDuration(targetSeconds)}
          </span>
          <span className={`w-9 shrink-0 text-right font-mono text-[9.5px] font-medium ${complete ? "text-[var(--success)]" : "text-[var(--text-primary)]"}`}>
            {progress}%
          </span>
        </div>
      </div>
      {complete && (
        <span
          role="status"
          aria-live="polite"
          className="hidden md:flex shrink-0 items-center gap-1 rounded border border-[var(--success)] bg-[var(--success)]/10 px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.08em] text-[var(--success)]"
        >
          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          Ready to claim
        </span>
      )}
      <div className="flex items-center gap-1 shrink-0">
        {onExtend && !continuous && (
          <Button
            compact
            variant="ghost"
            disabled={isStopping}
            onClick={() => void onExtend(game.exec_name, 120)}
            aria-label={`Extend ${game.game_name} by 2 minutes`}
            title="Add 2 minutes buffer"
          >
            +2m
          </Button>
        )}
        <Button
          compact
          variant="ghost"
          icon={<Square className="h-3 w-3 fill-current text-[var(--danger)]" />}
          disabled={isStopping}
          onClick={() => {
            void abandonQuestSession(String(game.app_id), game.launched_at);
            void onStop(game.exec_name);
          }}
          aria-label={`Stop session for ${game.game_name}`}
        >
          Stop
        </Button>
      </div>
    </div>
  );
};

export const ActiveQuestBar: React.FC<ActiveQuestBarProps> = ({
  activeGames,
  onStop,
  onExtend,
  onStopAll,
  isStopping,
  questDurationSeconds = 15 * 60,
  orbsFor,
  onQuestCompleted,
}) => {
  const [adsEnabled, setAdsEnabled] = useState(false);

  useEffect(() => {
    // Zero-network rule: When not opted into leaderboard, never open outbound connections during questing
    if (!isLeaderboardOptedIn()) return;
    let isMounted = true;
    fetch(`${LEADERBOARD_API_ORIGIN}/api/v2/stats`)
      .then((res) => res.json())
      .then((data) => {
        if (isMounted && data?.adsEnabled) {
          setAdsEnabled(true);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  if (activeGames.length === 0) return null;

  return (
    <div className="surface-card overflow-hidden rounded-[var(--window-radius)] px-3 py-0.5 border border-[var(--border-subtle)]" data-spotlight>
      {activeGames.length > 1 && (
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] py-1.5 px-0.5">
          <span className="flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
            <Layers className="h-3.5 w-3.5 text-[var(--success)]" />
            {activeGames.length} active sessions
          </span>
          {onStopAll && (
            <Button compact variant="ghost" disabled={isStopping} onClick={() => void onStopAll()} className="text-[var(--danger)] hover:bg-[var(--danger)]/10">
              Stop all
            </Button>
          )}
        </div>
      )}
      {activeGames.map((game) => (
        <SingleActiveGameRow
          key={game.exec_name || game.app_id}
          game={game}
          onStop={onStop}
          onExtend={onExtend}
          isStopping={isStopping}
          questDurationSeconds={questDurationSeconds}
          orbs={orbsFor ? orbsFor(game.app_id) : 0}
          onQuestCompleted={onQuestCompleted}
        />
      ))}
      {adsEnabled && <MutedQuestAdSlot />}
    </div>
  );
};
