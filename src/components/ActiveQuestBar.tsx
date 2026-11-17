import React, { useEffect, useState } from "react";
import { Play, Square, Timer, CheckCircle2, Layers } from "lucide-react";
import confetti from "canvas-confetti";
import { ActiveGameRecord } from "../types";
import { GameBadge } from "./GameBadge";
import { questAudio } from "../utils/audioChime";
import { isLeaderboardOptedIn, reportQuestCompletionSafely, getSavedHandle } from "../lib/telemetry";
import { CURRENT_VERSION } from "../data/changelog";

interface ActiveQuestBarProps {
  activeGames: ActiveGameRecord[];
  onStop: (execName: string) => Promise<void>;
  onStopAll?: () => Promise<void>;
  isStopping: boolean;
}

const SingleActiveGameRow: React.FC<{
  game: ActiveGameRecord;
  onStop: (execName: string) => Promise<void>;
  isStopping: boolean;
}> = ({ game, onStop, isStopping }) => {
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const targetSeconds = 15 * 60; // Standard 15 minutes Discord quest requirement
  const [hasCelebrated, setHasCelebrated] = useState<boolean>(false);

  useEffect(() => {
    const updateElapsed = () => {
      const now = Math.floor(Date.now() / 1000);
      const elapsed = Math.max(0, now - game.launched_at);
      setElapsedSeconds(elapsed);

      // Trigger celebration & audio chime once when reaching 15 minutes
      if (elapsed >= targetSeconds && !hasCelebrated) {
        setHasCelebrated(true);
        questAudio.playClaimChime();
        confetti({
          particleCount: 80,
          spread: 60,
          origin: { y: 0.6 },
          colors: ["#ffffff", "#e4e4e7", "#a1a1aa"],
        });

        // Only report if user has explicitly provided affirmative opt-in consent (GDPR Art. 6(1)(a))
        if (isLeaderboardOptedIn()) {
          reportQuestCompletionSafely({
            username: getSavedHandle(),
            platform: "Desktop",
            clientVersion: CURRENT_VERSION,
            gameId: String(game.app_id),
            gameName: game.game_name,
            questTitle: game.game_name + " Quest",
            durationMinutes: 15,
            orbsEarned: 700,
          }).catch((err) => {
            console.warn("[LunarQuest Safe Telemetry]", err);
          });
        }
      }
    };

    updateElapsed();
    const interval = setInterval(updateElapsed, 1000);
    return () => clearInterval(interval);
  }, [game, hasCelebrated]);

  const progressPercent = Math.min(100, Math.round((elapsedSeconds / targetSeconds) * 100));
  const formatTime = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const isCompleted = progressPercent >= 100;

  return (
    <div className="flex flex-col md:flex-row items-center justify-between gap-3 p-3 rounded-xl bg-black/60 border border-white/10 hover:border-white/20 transition-all">
      {/* Left: Active Game Details */}
      <div className="flex items-center space-x-3 w-full md:w-auto">
        <GameBadge name={game.game_name} appId={String(game.app_id)} size={36} />
        <div className="min-w-0">
          <div className="flex items-center space-x-2">
            <span className="text-[10px] uppercase tracking-wider font-semibold text-emerald-400 flex items-center gap-1 font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              Active
            </span>
            <span className="text-[11px] text-zinc-500 font-mono">
              PID: {game.runner_pid || "sys"}
            </span>
          </div>
          <h4 className="text-xs sm:text-sm font-semibold text-white tracking-tight truncate max-w-xs sm:max-w-md">
            {game.game_name}
          </h4>
        </div>
      </div>

      {/* Center: Quest Timer & Progress */}
      <div className="flex items-center space-x-4 w-full md:w-auto justify-center">
        <div className="flex flex-col items-center sm:items-start min-w-[200px] w-full sm:w-auto">
          <div className="flex items-center justify-between w-full text-xs font-mono mb-1 text-zinc-300">
            <span className="flex items-center gap-1.5 text-[11px]">
              <Timer className="w-3.5 h-3.5 text-zinc-400" />
              <span>{formatTime(elapsedSeconds)} / 15:00</span>
            </span>
            <span
              className={`text-[11px] font-semibold ${
                isCompleted ? "text-emerald-400" : "text-white"
              }`}
            >
              {progressPercent}%
            </span>
          </div>
          {/* Progress Bar */}
          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              className={`h-full transition-all duration-500 rounded-full ${
                isCompleted ? "bg-emerald-400" : "bg-white"
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {isCompleted && (
          <div className="hidden lg:flex items-center space-x-1 text-xs text-emerald-400 font-semibold font-mono">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Ready to Claim</span>
          </div>
        )}
      </div>

      {/* Right: Instant Stop Action */}
      <div className="flex items-center space-x-2 w-full md:w-auto justify-end">
        <button
          onClick={() => onStop(game.exec_name)}
          disabled={isStopping}
          className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white border border-white/10 transition-all disabled:opacity-50"
          title={`Stop session for ${game.game_name}`}
        >
          <Square className="w-3 h-3 fill-zinc-400" />
          <span>{isStopping ? "Stopping..." : "Stop Session"}</span>
        </button>
      </div>
    </div>
  );
};

export const ActiveQuestBar: React.FC<ActiveQuestBarProps> = ({
  activeGames,
  onStop,
  onStopAll,
  isStopping,
}) => {
  if (activeGames.length === 0) return null;

  return (
    <div className="bg-black/95 border-b border-white/10 px-4 py-3 shadow-xl backdrop-blur-md transition-all">
      <div className="max-w-7xl mx-auto space-y-2.5">
        {/* Top Header if Multiple Sessions */}
        {activeGames.length > 1 && (
          <div className="flex items-center justify-between pb-1 text-xs">
            <div className="flex items-center space-x-2 text-zinc-400 font-mono">
              <Layers className="w-3.5 h-3.5 text-zinc-400" />
              <span>
                Simultaneous Emulation: <strong className="text-white">{activeGames.length} Quests Running</strong>
              </span>
            </div>
            {onStopAll && (
              <button
                onClick={onStopAll}
                disabled={isStopping}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/15 transition-all"
              >
                Stop All Sessions ({activeGames.length})
              </button>
            )}
          </div>
        )}

        {/* List of all active sessions */}
        <div className="space-y-2">
          {activeGames.map((game) => (
            <SingleActiveGameRow
              key={game.exec_name || game.app_id}
              game={game}
              onStop={onStop}
              isStopping={isStopping}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
