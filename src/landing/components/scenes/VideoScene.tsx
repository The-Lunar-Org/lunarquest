import React from "react";
import { Bookmark, CheckCircle2, Clock3, Play, ShieldCheck, VolumeX } from "lucide-react";

export const VideoScene: React.FC = () => (
  <div className="flex h-full flex-col bg-[#070707] text-zinc-200">
    <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/[0.07] px-3">
      <div className="flex items-center gap-2">
        <span className="font-mono text-[7px] uppercase tracking-[0.12em] text-zinc-400">Video quest</span>
        <span className="h-1 w-1 rounded-full bg-zinc-700" />
        <span className="font-mono text-[6px] text-zinc-500">discord.com/quest-home</span>
      </div>
      <div className="flex items-center gap-1 border border-white/20 bg-white px-1.5 py-1 font-mono text-[6px] font-semibold text-black">
        <ShieldCheck className="h-2 w-2" strokeWidth={1.5} />
        AWAY-SHIELD ACTIVE
      </div>
    </div>

    <div className="grid min-h-0 flex-1 gap-2 p-2.5 sm:grid-cols-[1.2fr_0.8fr] sm:gap-3 sm:p-3">
      <div className="flex min-h-0 flex-col gap-1.5">
        <div className="relative min-h-0 flex-1 overflow-hidden border border-white/[0.1] bg-black">
          <div className="absolute inset-0 structural-grid-wide opacity-40" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(255,255,255,0.11),transparent_46%)]" />

          <div className="absolute left-2.5 top-2.5">
            <div className="font-mono text-[6px] uppercase tracking-[0.14em] text-zinc-500">CAMPAIGN FILM / 01</div>
            <div className="mt-1 text-[9px] font-medium tracking-[-0.02em] text-white sm:text-[11px]">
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

          <div className="absolute bottom-2 left-2.5 right-2.5">
            <div className="mb-1 flex items-center justify-between font-mono text-[6px] text-zinc-500">
              <span>01:48 / 02:15</span>
              <span className="flex items-center gap-1 text-white">
                <VolumeX className="h-2 w-2" strokeWidth={1.5} />
                MUTED
              </span>
            </div>
            <div className="h-[2px] bg-white/10">
              <div className="h-full w-[80%] bg-white" />
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center justify-between border border-white/[0.08] bg-white/[0.015] px-2 py-1.5">
          <span className="flex items-center gap-1.5 font-mono text-[6px] text-zinc-500">
            <Clock3 className="h-2 w-2" strokeWidth={1.5} />
            PLAYBACK 1.0X / AUTHENTIC
          </span>
          <span className="font-mono text-[6px] text-zinc-400">NO 4X / NO 16X</span>
        </div>
      </div>

      <div className="hidden min-h-0 flex-col gap-2 sm:flex">
        <div className="border border-white/[0.08] bg-white/[0.018] p-2">
          <div className="mb-1.5 flex items-center gap-1.5 border-b border-white/[0.06] pb-1.5">
            <Bookmark className="h-2.5 w-2.5 text-white" strokeWidth={1.5} />
            <span className="font-mono text-[6px] uppercase tracking-[0.1em] text-zinc-400">BOOKMARKLET</span>
          </div>
          <ol className="space-y-1.5 font-mono text-[6px] text-zinc-500">
            <li className="flex gap-1.5">
              <span className="text-zinc-400">01</span>
              <span>SHOW BOOKMARK BAR</span>
            </li>
            <li className="flex gap-1.5">
              <span className="text-zinc-400">02</span>
              <span>PASTE SCRIPT AS URL</span>
            </li>
            <li className="flex gap-1.5">
              <span className="text-zinc-400">03</span>
              <span>CLICK ON QUEST VIDEO</span>
            </li>
          </ol>
        </div>

        <div className="border border-white/[0.08] bg-white/[0.018] p-2">
          <div className="mb-1.5 font-mono text-[6px] uppercase tracking-[0.1em] text-zinc-500">SESSION LOG</div>
          <div className="space-y-1 font-mono text-[6px]">
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">VISIBILITY</span>
              <span className="text-zinc-200">PATCHED</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">AWAY PAUSE</span>
              <span className="text-zinc-200">BLOCKED</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">AUDIO</span>
              <span className="text-zinc-200">MUTED</span>
            </div>
          </div>
        </div>

        <div className="flex flex-1 flex-col border border-white/[0.08] bg-black p-2">
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-1.5">
            <span className="font-mono text-[6px] uppercase tracking-[0.1em] text-zinc-500">AGENT LOG</span>
            <span className="font-mono text-[6px] text-zinc-500">LIVE</span>
          </div>
          <div className="mt-2 space-y-2 font-mono text-[6px] leading-4">
            <div className="flex gap-2 text-zinc-500">
              <span className="shrink-0 text-zinc-500">00:00</span>
              <span>visibilitychange / intercepted</span>
            </div>
            <div className="flex gap-2 text-zinc-500">
              <span className="shrink-0 text-zinc-500">00:01</span>
              <span>HTMLMediaElement.pause / guarded</span>
            </div>
            <div className="flex gap-2 text-zinc-500">
              <span className="shrink-0 text-zinc-500">00:02</span>
              <span>playbackRate / 1.0x locked</span>
            </div>
            <div className="flex gap-2 text-zinc-500">
              <span className="shrink-0 text-zinc-500">00:03</span>
              <span>video.muted / true</span>
            </div>
            <div className="flex gap-2 text-zinc-500">
              <span className="shrink-0 text-zinc-500">01:48</span>
              <span className="text-zinc-300">progress / 80 percent</span>
            </div>
          </div>
          <div className="mt-auto flex items-center justify-between border-t border-white/[0.06] pt-1.5 font-mono text-[6px] text-zinc-500">
            <span>1.0X / AUTHENTIC</span>
            <span className="text-zinc-300">NO CLOCK DRIFT</span>
          </div>
        </div>

        <div className="flex items-end">
          <div className="flex w-full items-center justify-between border border-white/20 bg-white px-2 py-1.5 text-black">
            <span className="text-[6px] font-semibold">VIDEO CONTINUES IN BACKGROUND</span>
            <CheckCircle2 className="h-2.5 w-2.5" strokeWidth={1.5} />
          </div>
        </div>
      </div>
    </div>
  </div>
);
