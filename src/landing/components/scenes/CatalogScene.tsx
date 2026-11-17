import React from "react";
import { Activity, Film, Laptop, Play, Radio, RefreshCw, Search, Terminal, Trophy } from "lucide-react";
import { LunarMark } from "../LunarMark";

const NAV = [
  { label: "Quests", icon: Laptop, active: true },
  { label: "Video", icon: Film },
  { label: "Board", icon: Trophy },
  { label: "IPC", icon: Radio },
  { label: "Runners", icon: Terminal },
  { label: "Stats", icon: Activity },
];

const GAMES = [
  { name: "Delta Force", code: "DF", category: "Tactical shooter", exec: "deltaforceclient.exe", reward: "700" },
  { name: "Roblox", code: "RB", category: "Metaverse", exec: "RobloxPlayerBeta.exe", reward: "700" },
  { name: "Genshin Impact", code: "GI", category: "Action RPG", exec: "GenshinImpact.exe", reward: "700" },
  { name: "Space Marine 2", code: "SM", category: "Action shooter", exec: "Warhammer 40000 Space Marine 2.exe", reward: "700" },
  { name: "VALORANT", code: "VA", category: "Tactical shooter", exec: "VALORANT-Win64-Shipping.exe", reward: "700" },
  { name: "THE FINALS", code: "TF", category: "Arena shooter", exec: "Discovery.exe", reward: "700" },
  { name: "Lethal Company", code: "LC", category: "Co-op horror", exec: "Lethal Company.exe", reward: "700" },
  { name: "Honkai: Star Rail", code: "HS", category: "Turn-based RPG", exec: "StarRail.exe", reward: "700" },
  { name: "Cyberpunk 2077", code: "CP", category: "Open-world RPG", exec: "Cyberpunk2077.exe", reward: "700" },
];

export const CatalogScene: React.FC = () => (
  <div className="flex h-full flex-col bg-[#070707] text-zinc-200">
    <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/[0.07] px-2.5">
      <div className="flex items-center gap-2">
        <LunarMark size={15} />
        <span className="hidden font-sans text-[8px] font-semibold tracking-[0.16em] text-white sm:inline">
          LUNARQUEST
        </span>
        <span className="border border-white/10 px-1 py-0.5 font-mono text-[6px] text-zinc-500">v1.3.0</span>
      </div>
      <div className="flex items-center gap-0.5 border border-white/[0.08] bg-white/[0.025] p-0.5">
        {NAV.map((item, index) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className={`flex items-center gap-1 px-1.5 py-1 sm:px-2 ${
                item.active ? "bg-white text-black" : "text-zinc-500"
              } ${index > 2 ? "hidden sm:flex" : "flex"}`}
            >
              <Icon className="h-2 w-2" strokeWidth={1.5} />
              <span className="hidden text-[7px] font-medium md:inline">{item.label}</span>
            </div>
          );
        })}
      </div>
      <div className="hidden items-center gap-1.5 border border-white/10 px-1.5 py-1 font-mono text-[6px] uppercase tracking-[0.1em] text-zinc-400 sm:flex">
        <span className="h-1 w-1 rounded-full bg-white" />
        Local
      </div>
    </div>

    <div className="flex min-h-0 flex-1 flex-col gap-2 p-2 sm:gap-2.5 sm:p-3">
      <div className="flex shrink-0 items-center justify-between gap-3 border border-white/[0.08] bg-white/[0.018] p-2 sm:p-2.5">
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-1.5 font-mono text-[6px] uppercase tracking-[0.14em] text-zinc-500">
            <span className="h-1 w-1 rounded-full bg-white" />
            Live discovery feed
            <span className="hidden text-zinc-500 sm:inline">/ synced</span>
          </div>
          <div className="truncate font-sans text-[10px] font-medium tracking-[-0.02em] text-white sm:text-[12px]">
            4 campaigns detected
          </div>
          <div className="mt-0.5 hidden text-[7px] text-zinc-500 sm:block">
            Run every active campaign in parallel. The timer is local.
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1 bg-white px-2 py-1.5 text-black">
          <Play className="h-2 w-2 fill-black" strokeWidth={1.5} />
          <span className="text-[7px] font-semibold">START ALL ACTIVE</span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 border border-white/[0.08] bg-black px-2 py-1.5">
          <Search className="h-2.5 w-2.5 shrink-0 text-zinc-500" strokeWidth={1.5} />
          <span className="truncate font-mono text-[7px] text-zinc-500">
            Search 25,296 games by title, client ID or executable
          </span>
        </div>
        <div className="hidden items-center gap-1 border border-white/[0.08] bg-white/[0.02] px-2 py-1.5 font-mono text-[6px] text-zinc-500 sm:flex">
          <RefreshCw className="h-2.5 w-2.5" strokeWidth={1.5} />
          SYNC
        </div>
        <div className="flex items-center gap-1 bg-white/[0.07] px-2 py-1.5 text-[7px] font-medium text-white">
          <span className="text-[10px] leading-none">+</span>
          CUSTOM
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between border-b border-white/[0.07] pb-1.5">
        <div className="flex items-center gap-1">
          <span className="bg-white px-2 py-1 text-[6px] font-semibold text-black">ACTIVE (4)</span>
          <span className="px-2 py-1 font-mono text-[6px] text-zinc-500">ALL GAMES</span>
          <span className="hidden px-2 py-1 font-mono text-[6px] text-zinc-500 sm:inline">POPULAR</span>
          <span className="hidden px-2 py-1 font-mono text-[6px] text-zinc-500 md:inline">MACOS</span>
        </div>
        <span className="font-mono text-[6px] text-zinc-500">25,296 INDEXED</span>
      </div>

      <div className="grid min-h-0 flex-1 auto-rows-fr grid-cols-1 gap-1.5 overflow-hidden sm:grid-cols-2 lg:grid-cols-3">
        {GAMES.map((game, index) => (
          <div
            key={game.name}
            className={`group/game min-h-[54px] flex-col justify-between gap-2 border border-white/[0.07] bg-white/[0.018] p-2 transition-colors hover:border-white/20 ${
              index <= 1 ? "flex" : index <= 3 ? "hidden sm:flex" : index <= 5 ? "hidden md:flex" : "hidden lg:flex"
            }`}
          >
            <div className="flex items-start gap-2">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center border border-white/10 bg-white/[0.055] font-mono text-[7px] font-semibold tracking-[0.04em] text-white">
                {game.code}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[8px] font-medium tracking-[-0.01em] text-zinc-100">{game.name}</div>
                <div className="mt-0.5 truncate font-mono text-[6px] text-zinc-500">{game.exec}</div>
              </div>
              <div className="hidden shrink-0 items-center gap-1 border border-white/10 px-1.5 py-1 font-mono text-[6px] text-zinc-400 xl:flex">
                {game.reward} ORBS
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-white/[0.05] pt-1.5">
              <span className="truncate font-mono text-[6px] uppercase tracking-[0.07em] text-zinc-500">
                {game.category} / 15:00
              </span>
              <span className="flex h-6 shrink-0 items-center gap-1 border border-white/10 bg-white/[0.03] px-1.5 text-[6px] text-white transition-colors group-hover/game:bg-white group-hover/game:text-black">
                <Play className="h-2.5 w-2.5 fill-current" strokeWidth={1.5} />
                START
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="hidden shrink-0 items-center justify-between border-t border-white/[0.06] pt-1.5 font-mono text-[6px] text-zinc-500 sm:flex">
        <span>HOST: DARWIN ARM64</span>
        <span>EXECUTABLE SCAN / READ-ONLY</span>
        <span>PAGE 01 / 842</span>
      </div>
    </div>
  </div>
);
