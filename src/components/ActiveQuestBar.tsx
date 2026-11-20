import React, { useEffect, useState } from "react";
import { CheckCircle2, Layers, Square, Timer } from "lucide-react";
import confetti from "canvas-confetti";
import { ActiveGameRecord } from "../types";
import { GameBadge } from "./GameBadge";
import { questAudio } from "../utils/audioChime";
import { isLeaderboardOptedIn, reportQuestCompletionSafely, getSavedHandle } from "../lib/telemetry";
import { recordLocalCompletion } from "../lib/ledger";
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
}

const SingleActiveGameRow: React.FC<{
  game: ActiveGameRecord;
  onStop: (execName: string) => Promise<void>;
  onExtend?: (execName: string, extraSeconds?: number) => Promise<void> | void;
  isStopping: boolean;
  questDurationSeconds: number;
  orbs: number;
}> = ({ game, onStop, onExtend, isStopping, questDurationSeconds, orbs }) => {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [hasCelebrated, setHasCelebrated] = useState(false);
  const targetSeconds = game.duration_seconds ?? questDurationSeconds;
  const continuous = targetSeconds <= 0;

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

        if (isLeaderboardOptedIn()) {
          reportQuestCompletionSafely({
            username: getSavedHandle(),
            platform: "Desktop",
            clientVersion: CURRENT_VERSION,
            gameId: String(game.app_id),
            gameName: game.game_name,
            questTitle: `${game.game_name} Quest`,
            durationMinutes: targetSeconds / 60,
            orbsEarned: orbs,
          }).catch((error) => {
            console.warn("[LunarQuest Safe Telemetry]", error);
          });
        }
      }
    };

    updateElapsed();
    const interval = window.setInterval(updateElapsed, 1000);
    return () => window.clearInterval(interval);
  }, [continuous, game, hasCelebrated, orbs, targetSeconds]);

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
    <div className="flex min-h-[46px] items-center gap-3 border-b border-[var(--border-subtle)] py-1.5 last:border-b-0">
      <GameBadge name={game.game_name} appId={String(game.app_id)} size={28} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[11.5px] font-medium text-[var(--text-primary)]">
            {game.game_name}
          </span>
          <span className="flex shrink-0 items-center gap-1 font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--success)]">
            <span className={`h-1.5 w-1.5 rounded-full bg-[var(--success)] ${complete ? "" : "live-dot"}`} />
            {complete ? "Ready" : "Active"}
          </span>
          <span className="hidden shrink-0 font-mono text-[9px] text-[var(--text-tertiary)] sm:inline">
            PID {game.runner_pid || "sys"}
          </span>
        </div>
        <div className="mt-1 flex items-center gap-2.5">
          <div className="h-[3px] min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--surface-active)]">
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${complete ? "bg-[var(--success)]" : "bg-[var(--text-secondary)]"}`}
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="flex shrink-0 items-center gap-1 font-mono text-[9px] tabular-nums text-[var(--text-tertiary)]">
            <Timer className="h-3 w-3" />
            {minutes}:{seconds} / {continuous ? "continuous" : formatDuration(targetSeconds)}
          </span>
          <span className={`w-8 shrink-0 text-right font-mono text-[9px] ${complete ? "text-[var(--success)]" : "text-[var(--text-secondary)]"}`}>
            {progress}%
          </span>
        </div>
        <div className="mt-1 truncate font-mono text-[8px] leading-3 text-[var(--text-tertiary)]">
          Includes +2:30 sync buffer · Discord updates quest % in 60–90s batches (first tick ~90s)
        </div>
      </div>
      {complete && (
        <span
          role="status"
          aria-live="polite"
          className="flex shrink-0 items-center gap-1 rounded border border-[var(--success)] px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.08em] text-[var(--success)]"
        >
          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          Ready to claim
        </span>
      )}
      {onExtend && !continuous && (
        <Button
          compact
          variant="ghost"
          disabled={isStopping}
          onClick={() => void onExtend(game.exec_name, 120)}
          aria-label={`Extend ${game.game_name} by 2 minutes`}
          title="Add 2 minutes for a delayed Discord heartbeat"
        >
          +2m
        </Button>
      )}
      <Button
        compact
        variant="ghost"
        icon={<Square className="h-3 w-3 fill-current" />}
        disabled={isStopping}
        onClick={() => void onStop(game.exec_name)}
        aria-label={`Stop session for ${game.game_name}`}
      >
        Stop
      </Button>
    </div>
  );
};

export const ActiveQuestBar: React.FC<ActiveQuestBarProps> = ({
  activeGames,
  onStop,
  onExtend,
  onStopAll,
  isStopping,
  questDurationSeconds = 17 * 60 + 30,
  orbsFor,
}) => {
  const [adsEnabled, setAdsEnabled] = useState(false);

  useEffect(() => {
    // Zero-network rule: When not opted into leaderboard, never open outbound connections during questing
    if (!isLeaderboardOptedIn()) return;
    let isMounted = true;
    fetch(`${LEADERBOARD_API_ORIGIN}/api/stats`)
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
    <div className="surface-card overflow-hidden rounded-[var(--window-radius)] px-3" data-spotlight>
      {activeGames.length > 1 && (
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] py-2">
          <span className="flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
            <Layers className="h-3 w-3" />
            {activeGames.length} concurrent sessions
          </span>
          {onStopAll && (
            <Button compact variant="ghost" disabled={isStopping} onClick={() => void onStopAll()}>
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
        />
      ))}
      {adsEnabled && <MutedQuestAdSlot />}
    </div>
  );
};
