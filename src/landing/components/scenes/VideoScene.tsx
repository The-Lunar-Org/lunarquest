import React, { useEffect, useState } from "react";
import { Bookmark, CheckCircle2, Clock3, Pause, Play, ShieldCheck, Volume2, VolumeX } from "lucide-react";

const DURATION = 135;

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const rest = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${rest}`;
}

export const VideoScene: React.FC = () => {
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(true);
  const [awayShield, setAwayShield] = useState(true);
  const [elapsed, setElapsed] = useState(108);

  useEffect(() => {
    if (!playing) return;
    const interval = window.setInterval(() => {
      setElapsed((value) => Math.min(DURATION, value + 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [playing]);

  const progress = Math.min(100, (elapsed / DURATION) * 100);
  const completed = elapsed >= DURATION;

  useEffect(() => {
    if (completed && playing) setPlaying(false);
  }, [completed, playing]);

  const togglePlayback = () => {
    if (completed) {
      setElapsed(0);
      setPlaying(true);
      return;
    }
    setPlaying((value) => !value);
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#070707] text-zinc-200">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-white/[0.08] px-3">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[7px] uppercase tracking-[0.12em] text-zinc-400">Video quest</span>
          <span className="h-1 w-1 rounded-full bg-zinc-700" />
          <span className="font-mono text-[6.5px] text-zinc-500">discord.com/quest-home</span>
        </div>
        <button
          type="button"
          aria-pressed={awayShield}
          onClick={() => setAwayShield((value) => !value)}
          className={`flex items-center gap-1 rounded border px-2 py-1 font-mono text-[6.5px] font-semibold transition-colors ${
            awayShield
              ? "border-white/20 bg-white text-black"
              : "border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white"
          }`}
        >
          <ShieldCheck className="h-2.5 w-2.5" strokeWidth={1.5} />
          {awayShield ? "Away-shield active" : "Away-shield off"}
        </button>
      </div>

      <div className="grid min-h-0 flex-1 gap-2 p-2.5 sm:grid-cols-[1.2fr_0.8fr] sm:gap-3 sm:p-3">
        <div className="flex min-h-0 flex-col gap-1.5">
          <button
            type="button"
            aria-label={playing ? "Pause demo video" : "Play demo video"}
            onClick={togglePlayback}
            className="group relative min-h-0 flex-1 overflow-hidden border border-white/[0.1] bg-black text-left"
          >
            <div className="absolute inset-0 structural-grid-wide opacity-40" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(255,255,255,0.11),transparent_46%)]" />

            <div className="absolute left-2.5 top-2.5">
              <div className="font-mono text-[6.5px] uppercase tracking-[0.14em] text-zinc-500">Campaign film / 01</div>
              <div className="mt-1 text-[10px] font-medium tracking-[-0.02em] text-white sm:text-[11px]">
                Mission briefing
              </div>
            </div>

            <svg
              viewBox="0 0 240 150"
              className="absolute inset-0 h-full w-full opacity-70"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="120" cy="78" r="49" stroke="rgba(255,255,255,0.13)" strokeWidth="0.8" />
              <circle cx="120" cy="78" r="35" stroke="rgba(255,255,255,0.2)" strokeWidth="0.8" />
              <circle cx="120" cy="78" r="21" stroke="rgba(255,255,255,0.34)" strokeWidth="0.8" />
              <path d="M10 78h69M161 78h69M120 16v31M120 109v30" stroke="rgba(255,255,255,0.18)" strokeWidth="0.8" />
              <path d="M145 63 111 78l34 15V63Z" fill="white" fillOpacity="0.95" />
            </svg>

            <span
              className={`absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/60 text-white backdrop-blur-sm transition-all ${
                playing ? "opacity-0 group-hover:opacity-100" : "opacity-100"
              }`}
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />}
            </span>

            <div className="absolute bottom-2 left-2.5 right-2.5">
              <div className="mb-1 flex items-center justify-between font-mono text-[6.5px] text-zinc-500">
                <span>
                  {formatTime(elapsed)} / {formatTime(DURATION)}
                </span>
                <span className={`flex items-center gap-1 ${muted ? "text-white" : "text-zinc-400"}`}>
                  {muted ? <VolumeX className="h-2 w-2" /> : <Volume2 className="h-2 w-2" />}
                  {muted ? "MUTED" : "AUDIO ON"}
                </span>
              </div>
              <div className="h-[3px] bg-white/10">
                <div className="h-full bg-white transition-[width] duration-500" style={{ width: `${progress}%` }} />
              </div>
            </div>
          </button>

          <div className="flex shrink-0 items-center justify-between border border-white/[0.08] bg-white/[0.015] px-2 py-1.5">
            <span className="flex items-center gap-1.5 font-mono text-[6.5px] text-zinc-500">
              <Clock3 className="h-2 w-2" strokeWidth={1.5} />
              Playback 1.0x / authentic
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={togglePlayback}
                className="rounded border border-white/10 bg-white/[0.03] px-1.5 py-1 font-mono text-[6px] text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
              >
                {completed ? "Replay" : playing ? "Pause" : "Resume"}
              </button>
              <button
                type="button"
                onClick={() => setMuted((value) => !value)}
                className="rounded border border-white/10 bg-white/[0.03] px-1.5 py-1 font-mono text-[6px] text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
              >
                {muted ? "Unmute" : "Mute"}
              </button>
            </div>
          </div>
        </div>

        <div className="hidden min-h-0 flex-col gap-2 sm:flex">
          <div className="border border-white/[0.08] bg-white/[0.018] p-2">
            <div className="mb-1.5 flex items-center gap-1.5 border-b border-white/[0.06] pb-1.5">
              <Bookmark className="h-2.5 w-2.5 text-white" strokeWidth={1.5} />
              <span className="font-mono text-[6.5px] uppercase tracking-[0.1em] text-zinc-400">Bookmarklet</span>
            </div>
            <ol className="space-y-1.5 font-mono text-[6.5px] text-zinc-500">
              <li className="flex gap-1.5">
                <span className="text-zinc-400">01</span>
                <span>Show bookmark bar</span>
              </li>
              <li className="flex gap-1.5">
                <span className="text-zinc-400">02</span>
                <span>Paste script as URL</span>
              </li>
              <li className="flex gap-1.5">
                <span className="text-zinc-400">03</span>
                <span>Click on quest video</span>
              </li>
            </ol>
          </div>

          <div className="border border-white/[0.08] bg-white/[0.018] p-2">
            <div className="mb-1.5 font-mono text-[6.5px] uppercase tracking-[0.1em] text-zinc-500">Session log</div>
            <div className="space-y-1 font-mono text-[6.5px]">
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">Visibility</span>
                <span className={awayShield ? "text-emerald-300" : "text-zinc-400"}>
                  {awayShield ? "Patched" : "Original"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">Away pause</span>
                <span className={awayShield ? "text-emerald-300" : "text-zinc-400"}>
                  {awayShield ? "Blocked" : "Allowed"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">Audio</span>
                <span className="text-zinc-200">{muted ? "Muted" : "On"}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-1 flex-col border border-white/[0.08] bg-black p-2">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-1.5">
              <span className="font-mono text-[6.5px] uppercase tracking-[0.1em] text-zinc-500">Agent log</span>
              <span className="font-mono text-[6px] text-zinc-500">{playing ? "Live" : "Paused"}</span>
            </div>
            <div className="mt-2 space-y-2 font-mono text-[6.5px] leading-4">
              <div className="flex gap-2 text-zinc-500">
                <span className="shrink-0">00:00</span>
                <span>visibilitychange / intercepted</span>
              </div>
              <div className="flex gap-2 text-zinc-500">
                <span className="shrink-0">00:01</span>
                <span>HTMLMediaElement.pause / guarded</span>
              </div>
              <div className="flex gap-2 text-zinc-500">
                <span className="shrink-0">00:02</span>
                <span>playbackRate / 1.0x locked</span>
              </div>
              <div className="flex gap-2 text-zinc-500">
                <span className="shrink-0">{formatTime(elapsed)}</span>
                <span className="text-zinc-300">progress / {Math.round(progress)} percent</span>
              </div>
            </div>
            <div className="mt-auto flex items-center justify-between border-t border-white/[0.06] pt-1.5 font-mono text-[6px] text-zinc-500">
              <span>1.0x / authentic</span>
              <span className="text-zinc-300">No clock drift</span>
            </div>
          </div>

          <div
            className={`flex items-end ${
              completed ? "[&>div]:border-emerald-400/30 [&>div]:bg-emerald-400/[0.08] [&>div]:text-emerald-300" : ""
            }`}
          >
            <div className="flex w-full items-center justify-between border border-white/20 bg-white px-2 py-1.5 text-black">
              <span className="text-[6px] font-semibold">
                {completed ? "VIDEO THRESHOLD COMPLETE" : playing ? "VIDEO CONTINUES IN BACKGROUND" : "PLAYBACK PAUSED"}
              </span>
              <CheckCircle2 className="h-2.5 w-2.5" strokeWidth={1.5} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
