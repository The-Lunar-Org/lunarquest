import React, { useEffect, useMemo, useState } from "react";
import {
  Gamepad2,
  Play,
  Search,
  Settings2,
  Square,
  Timer,
  X,
} from "lucide-react";
import { LunarMark } from "../LunarMark";

type Filter = "all" | "active" | "popular" | "macos";

interface DemoGame {
  id: string;
  name: string;
  code: string;
  category: string;
  exec: string;
  platform: "macOS" | "Windows";
  reward: number;
  active: boolean;
  popular: boolean;
}

const GAMES: DemoGame[] = [
  {
    id: "delta",
    name: "Delta Force",
    code: "DF",
    category: "Tactical shooter",
    exec: "deltaforceclient.exe",
    platform: "Windows",
    reward: 700,
    active: true,
    popular: true,
  },
  {
    id: "roblox",
    name: "Roblox",
    code: "RB",
    category: "Metaverse",
    exec: "RobloxPlayerBeta.exe",
    platform: "Windows",
    reward: 700,
    active: true,
    popular: false,
  },
  {
    id: "genshin",
    name: "Genshin Impact",
    code: "GI",
    category: "Action RPG",
    exec: "GenshinImpact.exe",
    platform: "Windows",
    reward: 700,
    active: true,
    popular: true,
  },
  {
    id: "space-marine",
    name: "Space Marine 2",
    code: "SM2",
    category: "Action shooter",
    exec: "Space Marine 2.app",
    platform: "macOS",
    reward: 700,
    active: true,
    popular: true,
  },
  {
    id: "valorant",
    name: "VALORANT",
    code: "VA",
    category: "Tactical shooter",
    exec: "VALORANT-Win64-Shipping.exe",
    platform: "Windows",
    reward: 700,
    active: false,
    popular: true,
  },
  {
    id: "finals",
    name: "THE FINALS",
    code: "TF",
    category: "Arena shooter",
    exec: "Discovery.exe",
    platform: "Windows",
    reward: 700,
    active: false,
    popular: false,
  },
  {
    id: "lethal",
    name: "Lethal Company",
    code: "LC",
    category: "Co-op horror",
    exec: "Lethal Company.app",
    platform: "macOS",
    reward: 700,
    active: false,
    popular: true,
  },
  {
    id: "star-rail",
    name: "Honkai: Star Rail",
    code: "HSR",
    category: "Turn-based RPG",
    exec: "StarRail.exe",
    platform: "Windows",
    reward: 700,
    active: false,
    popular: false,
  },
];

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "popular", label: "Popular" },
  { id: "macos", label: "macOS" },
];

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const rest = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${rest}`;
}

export const CatalogScene: React.FC = () => {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState(GAMES[0].id);
  const [running, setRunning] = useState<Record<string, number>>({});
  const [now, setNow] = useState(() => Date.now());
  const activeIds = Object.keys(running);
  const selected = GAMES.find((game) => game.id === selectedId) ?? GAMES[0];

  useEffect(() => {
    if (activeIds.length === 0) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [activeIds.length]);

  const games = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return GAMES.filter((game) => {
      const matchesQuery =
        !needle ||
        game.name.toLowerCase().includes(needle) ||
        game.exec.toLowerCase().includes(needle) ||
        game.category.toLowerCase().includes(needle);
      const matchesFilter =
        filter === "all" ||
        (filter === "active" && game.active) ||
        (filter === "popular" && game.popular) ||
        (filter === "macos" && game.platform === "macOS");
      return matchesQuery && matchesFilter;
    });
  }, [filter, query]);

  const toggleSession = (gameId: string) => {
    setRunning((current) => {
      const next = { ...current };
      if (next[gameId]) {
        delete next[gameId];
      } else {
        next[gameId] = Date.now();
      }
      return next;
    });
    setSelectedId(gameId);
    setNow(Date.now());
  };

  const startAllActive = () => {
    const stamp = Date.now();
    setRunning((current) => {
      const next = { ...current };
      for (const game of GAMES) {
        if (game.active && !next[game.id]) next[game.id] = stamp;
      }
      return next;
    });
    setNow(stamp);
  };

  const selectedStartedAt = running[selected.id];
  const selectedElapsed = selectedStartedAt ? Math.max(0, Math.floor((now - selectedStartedAt) / 1000)) : 0;
  const selectedProgress = Math.min(100, Math.round((selectedElapsed / 900) * 100));

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#070707] text-zinc-200">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-white/[0.08] px-3">
        <div className="flex min-w-0 items-center gap-2">
          <LunarMark size={16} />
          <span className="hidden text-[10px] font-semibold tracking-[0.01em] text-white sm:inline">
            LunarQuest
          </span>
          <span className="rounded border border-white/[0.1] px-1.5 py-0.5 font-mono text-[7px] uppercase tracking-[0.08em] text-zinc-500">
            v1.3.1
          </span>
          <span className="hidden font-mono text-[7px] uppercase tracking-[0.1em] text-zinc-500 md:inline">
            / Quests
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={startAllActive}
            className="flex h-6 items-center gap-1.5 rounded-[4px] border border-white/[0.12] bg-white/[0.04] px-2 text-[8px] font-medium text-zinc-200 transition-colors hover:border-white/25 hover:bg-white/[0.08]"
          >
            <Play className="h-2.5 w-2.5 fill-current" strokeWidth={1.5} />
            Start all active
          </button>
          <span className="flex h-6 items-center gap-1.5 rounded border border-emerald-400/20 bg-emerald-400/[0.06] px-2 font-mono text-[7px] uppercase tracking-[0.08em] text-emerald-300">
            <span className={`relative h-1 w-1 rounded-full bg-emerald-400 ${activeIds.length > 0 ? "pulse-dot" : ""}`} />
            {activeIds.length > 0 ? `${activeIds.length} active` : "Local"}
          </span>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 md:grid-cols-[136px_minmax(0,1fr)] lg:grid-cols-[148px_minmax(0,1fr)_196px]">
        <div className="hidden min-h-0 flex-col border-r border-white/[0.07] bg-white/[0.008] p-2 md:flex">
          <div className="px-1 pb-1.5 pt-1 font-mono text-[6.5px] uppercase tracking-[0.12em] text-zinc-600">
            Library
          </div>
          <div className="space-y-0.5">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={filter === item.id}
                onClick={() => setFilter(item.id)}
                className={`flex h-6 w-full items-center justify-between rounded-[3px] px-1.5 text-left text-[8px] transition-colors ${
                  filter === item.id
                    ? "bg-white/[0.08] text-white"
                    : "text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-200"
                }`}
              >
                <span>{item.label}</span>
                <span className="font-mono text-[6px] text-zinc-600">
                  {item.id === "active"
                    ? GAMES.filter((game) => game.active).length
                    : item.id === "popular"
                      ? GAMES.filter((game) => game.popular).length
                      : GAMES.filter((game) => item.id !== "macos" || game.platform === "macOS").length}
                </span>
              </button>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between px-1 pb-1.5 font-mono text-[6.5px] uppercase tracking-[0.12em] text-zinc-600">
            <span>Sessions</span>
            <span>{activeIds.length}</span>
          </div>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto">
            {activeIds.length === 0 ? (
              <div className="rounded border border-dashed border-white/[0.08] p-2 text-[7px] leading-4 text-zinc-600">
                Select a game and start a session.
              </div>
            ) : (
              activeIds.map((id) => {
                const game = GAMES.find((entry) => entry.id === id);
                if (!game) return null;
                const elapsed = Math.max(0, Math.floor((now - running[id]) / 1000));
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSelectedId(id)}
                    className="w-full rounded border border-white/[0.07] bg-white/[0.025] px-1.5 py-1 text-left transition-colors hover:border-white/20"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-[7.5px] text-zinc-200">{game.name}</span>
                      <span className="font-mono text-[6px] text-emerald-300">{formatTime(elapsed)}</span>
                    </div>
                    <div className="mt-1 h-px bg-white/10">
                      <div
                        className="h-full bg-emerald-400 transition-[width] duration-500"
                        style={{ width: `${Math.min(100, (elapsed / 900) * 100)}%` }}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="mt-2 flex items-center gap-1 border-t border-white/[0.06] pt-2 font-mono text-[6.5px] uppercase tracking-[0.08em] text-zinc-600">
            <Settings2 className="h-2.5 w-2.5" />
            Settings
          </div>
        </div>

        <div className="flex min-h-0 min-w-0 flex-col p-2 sm:p-2.5">
          <div className="flex min-w-0 items-end justify-between gap-2">
            <div>
              <div className="font-mono text-[6.5px] uppercase tracking-[0.12em] text-zinc-500">
                Live catalog / 25,296 indexed
              </div>
              <h3 className="mt-0.5 text-[13px] font-semibold tracking-[-0.02em] text-white">Quest catalog</h3>
            </div>
            <span className="hidden font-mono text-[6.5px] uppercase tracking-[0.08em] text-zinc-600 sm:inline">
              local state / interactive
            </span>
          </div>

          <div className="relative mt-2">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-zinc-600" strokeWidth={1.5} />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search titles, executables, or categories"
              aria-label="Search demo catalog"
              className="h-7 w-full rounded-[3px] border border-white/[0.08] bg-black/60 pl-7 pr-7 font-mono text-[7.5px] text-zinc-200 outline-none transition-colors placeholder:text-zinc-600 focus:border-white/25"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery("")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            )}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 border-b border-white/[0.07] pb-1.5">
            <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
              {FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={filter === item.id}
                  onClick={() => setFilter(item.id)}
                  className={`shrink-0 rounded-[3px] px-2 py-1 font-mono text-[6.5px] uppercase tracking-[0.06em] transition-colors ${
                    filter === item.id
                      ? "bg-white text-black"
                      : "text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-200"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <span className="shrink-0 font-mono text-[6px] text-zinc-600">{games.length} results</span>
          </div>

          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto pt-1.5">
            {games.length === 0 ? (
              <div className="flex h-full min-h-24 flex-col items-center justify-center border border-dashed border-white/[0.08] text-center">
                <Gamepad2 className="h-4 w-4 text-zinc-600" strokeWidth={1.5} />
                <div className="mt-2 text-[8px] text-zinc-300">No games match this view.</div>
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                  }}
                  className="mt-2 font-mono text-[6.5px] uppercase tracking-[0.08em] text-zinc-500 underline-offset-2 hover:text-white hover:underline"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              games.map((game) => {
                const startedAt = running[game.id];
                const elapsed = startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;
                const isSelected = selected.id === game.id;
                return (
                  <div
                    key={game.id}
                    className={`group flex min-h-[42px] items-center gap-2 rounded-[3px] border px-2 py-1.5 transition-all ${
                      isSelected
                        ? "border-white/20 bg-white/[0.055]"
                        : "border-white/[0.06] bg-white/[0.012] hover:border-white/[0.14] hover:bg-white/[0.03]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(game.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[3px] border border-white/[0.1] bg-white/[0.04] font-mono text-[7px] font-semibold text-white">
                        {game.code}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-[8.5px] font-medium text-zinc-100">{game.name}</span>
                          {game.active && (
                            <span className="shrink-0 rounded border border-emerald-400/20 px-1 py-px font-mono text-[5.5px] uppercase text-emerald-300">
                              live
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block truncate font-mono text-[6.5px] text-zinc-500">
                          {game.category} · {game.exec}
                        </span>
                      </span>
                      <span className="hidden shrink-0 font-mono text-[6.5px] text-zinc-500 sm:inline">
                        {game.reward} orbs
                      </span>
                    </button>
                    {startedAt && (
                      <span className="hidden shrink-0 items-center gap-1 font-mono text-[6.5px] text-emerald-300 lg:flex">
                        <Timer className="h-2.5 w-2.5" />
                        {formatTime(elapsed)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleSession(game.id)}
                      className={`flex h-6 shrink-0 items-center gap-1 rounded border px-1.5 text-[6.5px] font-medium transition-all ${
                        startedAt
                          ? "border-rose-400/25 bg-rose-400/[0.08] text-rose-300 hover:bg-rose-400/[0.14]"
                          : "border-white/15 bg-white/[0.05] text-zinc-200 hover:border-white/30 hover:bg-white/[0.1]"
                      }`}
                    >
                      {startedAt ? (
                        <>
                          <Square className="h-2 w-2 fill-current" strokeWidth={1.5} />
                          Stop
                        </>
                      ) : (
                        <>
                          <Play className="h-2 w-2 fill-current" strokeWidth={1.5} />
                          Start
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className="mt-1.5 flex shrink-0 items-center justify-between border-t border-white/[0.06] pt-1.5 font-mono text-[6px] uppercase tracking-[0.07em] text-zinc-600">
            <span aria-live="polite">{activeIds.length} sessions / local only</span>
            <span className="hidden sm:inline">process scan / read-only</span>
            <span>page 01</span>
          </div>
        </div>

        <div className="hidden min-h-0 flex-col border-l border-white/[0.07] bg-white/[0.008] p-2 lg:flex">
          <div className="font-mono text-[6.5px] uppercase tracking-[0.12em] text-zinc-600">Selected target</div>
          <div className="mt-2 flex items-center gap-2 border-b border-white/[0.06] pb-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-white/15 bg-white/[0.06] font-mono text-[9px] font-semibold text-white">
              {selected.code}
            </span>
            <div className="min-w-0">
              <div className="truncate text-[9px] font-medium text-white">{selected.name}</div>
              <div className="mt-0.5 truncate font-mono text-[6.5px] text-zinc-500">{selected.category}</div>
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <div>
              <div className="font-mono text-[6px] uppercase tracking-[0.1em] text-zinc-600">Executable</div>
              <div className="mt-1 break-all rounded border border-white/[0.08] bg-black p-1.5 font-mono text-[6.5px] leading-4 text-zinc-300">
                {selected.exec}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-px border border-white/[0.07] bg-white/[0.07]">
              <div className="bg-[#0a0a0a] p-1.5">
                <div className="font-mono text-[6px] text-zinc-600">Platform</div>
                <div className="mt-1 font-mono text-[7px] text-zinc-300">{selected.platform}</div>
              </div>
              <div className="bg-[#0a0a0a] p-1.5">
                <div className="font-mono text-[6px] text-zinc-600">Reward</div>
                <div className="mt-1 font-mono text-[7px] text-zinc-300">{selected.reward} orbs</div>
              </div>
            </div>
          </div>

          <div className="mt-3 rounded border border-white/[0.08] bg-black p-2">
            <div className="flex items-center justify-between font-mono text-[6px] uppercase tracking-[0.08em]">
              <span className="text-zinc-600">Session</span>
              <span className={selectedStartedAt ? "text-emerald-300" : "text-zinc-500"}>
                {selectedStartedAt ? "active" : "ready"}
              </span>
            </div>
            <div className="mt-2 font-mono text-[18px] tabular-nums tracking-[-0.05em] text-white">
              {formatTime(selectedElapsed)}
            </div>
            <div className="mt-1 h-[3px] overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-white transition-[width] duration-500"
                style={{ width: `${selectedProgress}%` }}
              />
            </div>
            <div className="mt-1 flex items-center justify-between font-mono text-[6px] text-zinc-600">
              <span>15:00 threshold</span>
              <span>{selectedProgress}%</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => toggleSession(selected.id)}
            className={`mt-3 flex h-8 items-center justify-center gap-1.5 rounded-[3px] border text-[8px] font-semibold transition-all ${
              selectedStartedAt
                ? "border-rose-400/30 bg-rose-400/[0.1] text-rose-300 hover:bg-rose-400/[0.16]"
                : "border-white bg-white text-black hover:bg-zinc-200"
            }`}
          >
            {selectedStartedAt ? (
              <>
                <Square className="h-2.5 w-2.5 fill-current" />
                Stop session
              </>
            ) : (
              <>
                <Play className="h-2.5 w-2.5 fill-current" />
                Start quest
              </>
            )}
          </button>
          <p className="mt-2 text-[6.5px] leading-4 text-zinc-600">
            Interactive demo. No executable is launched and no presence is written.
          </p>
        </div>
      </div>
    </div>
  );
};
