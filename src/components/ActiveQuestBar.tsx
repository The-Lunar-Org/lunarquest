import React, { useEffect, useState } from "react";
import { Play, Square, Timer, CheckCircle, Flame, ExternalLink } from "lucide-react";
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

      // Trigger celebration when reaching 15 minutes
      if (elapsed >= targetSeconds && !hasCelebrated) {
        setHasCelebrated(true);
        confetti({
          particleCount: 120,
          spread: 70,
          origin: { y: 0.6 },
          colors: ["#38bdf8", "#818cf8", "#c084fc", "#10b981"],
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

  const remainingSeconds = Math.max(0, targetSeconds - elapsedSeconds);

  return (
    <div className="bg-gradient-to-r from-indigo-950/80 via-slate-900/90 to-purple-950/80 border-b border-indigo-500/30 px-4 py-3 shadow-xl backdrop-blur-md">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-3">
        {/* Left: Active Game Details */}
        <div className="flex items-center space-x-3 w-full md:w-auto">
          <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/40 text-cyan-400">
            <Play className="w-5 h-5 fill-cyan-400 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-xs uppercase tracking-wider font-semibold text-emerald-400 flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                Emulation Active
              </span>
              <span className="text-xs text-slate-400 font-mono">
                PID App ID: {activeGame.app_id} · Runner PID: {activeGame.runner_pid}
              </span>
            </div>
            <h4 className="text-sm sm:text-base font-bold text-white tracking-wide truncate max-w-xs sm:max-w-md">
              {activeGame.game_name}
            </h4>
          </div>
        </div>

        {/* Center: Quest Timer & Progress */}
        <div className="flex items-center space-x-4 w-full md:w-auto justify-center">
          <div className="flex flex-col items-center sm:items-start min-w-[200px]">
            <div className="flex items-center justify-between w-full text-xs font-mono mb-1">
              <span className="flex items-center gap-1 text-slate-300">
                <Timer className="w-3.5 h-3.5 text-indigo-400" />
                Quest Progress: {formatTime(elapsedSeconds)} / 15:00
              </span>
              <span className={`font-bold ${progressPercent >= 100 ? "text-emerald-400" : "text-cyan-400"}`}>
                {progressPercent}%
              </span>
            </div>
            {/* Progress Bar */}
            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden border border-white/10">
              <div
                className={`h-full transition-all duration-500 rounded-full ${
                  progressPercent >= 100
                    ? "bg-gradient-to-r from-emerald-500 to-teal-400 shadow-[0_0_10px_#10b981]"
                    : "bg-gradient-to-r from-indigo-500 via-purple-500 to-cyan-400 shadow-[0_0_10px_#6366f1]"
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            {progressPercent >= 100 && (
              <span className="text-[11px] text-emerald-400 font-medium mt-1 flex items-center gap-1">
                <CheckCircle className="w-3 h-3" /> Quest 15-Minute Threshold Met! Complete in Discord.
              </span>
            )}
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center space-x-3 w-full md:w-auto justify-end">
          <button
            onClick={() => onStop(activeGame.exec_name)}
            disabled={isStopping}
            className="flex items-center justify-center space-x-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-rose-600/90 hover:bg-rose-500 text-white transition-all shadow-md shadow-rose-600/30 active:scale-95 disabled:opacity-50"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>{isStopping ? "Stopping..." : "Stop Simulation"}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
