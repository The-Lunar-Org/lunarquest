import React, { useEffect, useState } from "react";
import { Play, Square, Timer, CheckCircle2 } from "lucide-react";
import confetti from "canvas-confetti";
import { ActiveGameRecord } from "../types";

interface ActiveQuestBarProps {
  activeGame: ActiveGameRecord | null;
  onStop: (execName: string) => Promise<void>;
  isStopping: boolean;
}

export const ActiveQuestBar: React.FC<ActiveQuestBarProps> = ({
  activeGame,
  onStop,
  isStopping,
}) => {
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const targetSeconds = 15 * 60; // Standard 15 minutes Discord quest requirement
  const [hasCelebrated, setHasCelebrated] = useState<boolean>(false);

  useEffect(() => {
    if (!activeGame) {
      setElapsedSeconds(0);
      setHasCelebrated(false);
      return;
    }

    const interval = setInterval(() => {
      const now = Math.floor(Date.now() / 1000);
      const elapsed = Math.max(0, now - activeGame.launched_at);
      setElapsedSeconds(elapsed);

      // Trigger celebration once when reaching 15 minutes
      if (elapsed >= targetSeconds && !hasCelebrated) {
        setHasCelebrated(true);
        confetti({
          particleCount: 80,
          spread: 60,
          origin: { y: 0.6 },
          colors: ["#38bdf8", "#818cf8", "#10b981"],
        });
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [activeGame, hasCelebrated]);

  if (!activeGame) return null;

  const progressPercent = Math.min(100, Math.round((elapsedSeconds / targetSeconds) * 100));
  const formatTime = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const isCompleted = progressPercent >= 100;

  return (
    <div className="bg-[#0b0e17]/95 border-b border-sky-500/20 px-4 py-2.5 shadow-lg backdrop-blur-md transition-all">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Left: Active Game Details */}
        <div className="flex items-center space-x-3 w-full md:w-auto">
          <div className="flex items-center justify-center w-8.5 h-8.5 rounded-lg bg-sky-500/10 border border-sky-400/25 text-sky-400 shrink-0">
            <Play className="w-4 h-4 fill-sky-400 animate-pulse" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center space-x-2">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-emerald-400 flex items-center gap-1 font-mono">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                Active Session
              </span>
              <span className="text-[11px] text-zinc-400 font-mono">
                PID: {activeGame.runner_pid || "sys"}
              </span>
            </div>
            <h4 className="text-xs sm:text-sm font-semibold text-white tracking-tight truncate max-w-xs sm:max-w-md">
              {activeGame.game_name}
            </h4>
          </div>
        </div>

        {/* Center: Quest Timer & Progress */}
        <div className="flex items-center space-x-4 w-full md:w-auto justify-center">
          <div className="flex flex-col items-center sm:items-start min-w-[220px]">
            <div className="flex items-center justify-between w-full text-xs font-mono mb-1 text-zinc-300">
              <span className="flex items-center gap-1.5 text-[11px]">
                <Timer className="w-3.5 h-3.5 text-sky-400" />
                <span>{formatTime(elapsedSeconds)} / 15:00</span>
              </span>
              <span className={`text-[11px] font-semibold ${isCompleted ? "text-emerald-400" : "text-sky-400"}`}>
                {progressPercent}%
              </span>
            </div>
            {/* Minimal Progress Bar */}
            <div className="w-full h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
              <div
                className={`h-full transition-all duration-500 rounded-full ${
                  isCompleted
                    ? "bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.5)]"
                    : "bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.4)]"
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          {isCompleted && (
            <div className="hidden lg:flex items-center space-x-1 text-xs text-emerald-400 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Quest Ready!</span>
            </div>
          )}
        </div>

        {/* Right: Instant Stop Action */}
        <div className="flex items-center space-x-2 w-full md:w-auto justify-end">
          <button
            onClick={() => onStop(activeGame.exec_name)}
            disabled={isStopping}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/25 transition-all disabled:opacity-50"
            title="Terminate this game emulation session"
          >
            <Square className="w-3 h-3 fill-rose-300" />
            <span>{isStopping ? "Stopping..." : "Stop Session"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
