import React, { useState, useMemo } from "react";
import {
  Search,
  Play,
  Radio,
  Plus,
  RefreshCw,
  Sparkles,
  Filter,
  X,
  Terminal,
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  Gamepad2,
  AlertTriangle,
  Info,
  Square,
  MessageSquarePlus
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { GameEntry, GameExecutable } from "../types";
import { GameBadge } from "./GameBadge";

interface QuestCatalogProps {
  games: GameEntry[];
  onLaunchGame: (game: GameEntry, execName: string) => Promise<void>;
  onStopGame?: (execName: string) => Promise<void>;
  onSelectForIpc: (game: GameEntry) => void;
  activeExecNames: Set<string>;
  onFetchRemoteList: () => Promise<void>;
  isFetchingRemote: boolean;
  onAddCustomGame: (game: GameEntry) => void;
  openDiscordModal?: () => void;
  currentOs?: string;
}

function normalizeUserPlatform(osName?: string): "darwin" | "win32" | "linux" {
  if (!osName) return "darwin";
  const lower = osName.toLowerCase();
  if (lower.includes("win")) return "win32";
  if (lower.includes("linux")) return "linux";
  return "darwin";
}

function cleanExecName(raw: string): string {
  const stripped = raw.trim().replace(/^[><]+/, "");
  const parts = stripped.split(/[/\\]/);
  return parts[parts.length - 1] || stripped;
}

export const QuestCatalog: React.FC<QuestCatalogProps> = ({
  games,
  onLaunchGame,
  onStopGame,
  onSelectForIpc,
  activeExecNames,
  onFetchRemoteList,
  isFetchingRemote,
  onAddCustomGame,
  openDiscordModal,
  currentOs,
}) => {
  const userPlatform = normalizeUserPlatform(currentOs);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFilter, setSelectedFilter] = useState<"active" | "all" | "popular" | "darwin" | "win32" | "linux">("active");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 24;

  // Custom Game Form State
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customId, setCustomId] = useState("");
  const [customExec, setCustomExec] = useState("");

  // Inspect / Select Executables Modal State
  const [selectedGameForExecModal, setSelectedGameForExecModal] = useState<GameEntry | null>(null);

  // Active verified quest IDs (fallback seed)
  const activeQuestIds = useMemo(
    () => [
      "1314682894106497096", // Delta Force
      "1124351901702570034", // Asphalt Legends Unite
      "363445589247131668",  // Roblox
      "1461154307171811401", // ARKNIGHTS: ENDFIELD
      "1565580212664795249", // MapleStory Classic World
      "1256193574228496465", // Where Winds Meet
    ],
    []
  );

  const activeQuestGames = useMemo(() => {
    const seen = new Set<string>();
    return games.filter((g) => {
      const isQuest = g.isLiveQuest || activeQuestIds.includes(g.id);
      if (!isQuest || seen.has(g.id)) return false;
      seen.add(g.id);
      return true;
    });
  }, [games, activeQuestIds]);

  // Filter games based on search & category
  const filteredGames = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const seen = new Set<string>();
    const result = games.filter((game) => {
      if (seen.has(game.id)) return false;

      const matchesSearch =
        !q ||
        game.name.toLowerCase().includes(q) ||
        game.id.includes(q) ||
        (game.category && game.category.toLowerCase().includes(q)) ||
        (game.aliases && game.aliases.some((a) => a.toLowerCase().includes(q))) ||
        (game.executables && game.executables.some((e) => e.name.toLowerCase().includes(q)));

      if (!matchesSearch) return false;

      let matchesFilter = true;
      if (selectedFilter === "active") matchesFilter = Boolean(game.isLiveQuest || activeQuestIds.includes(game.id));
      else if (selectedFilter === "popular") matchesFilter = Boolean(game.isPopular);
      else if (selectedFilter === "darwin") matchesFilter = game.executables.some((e) => e.os === "darwin");
      else if (selectedFilter === "win32") matchesFilter = game.executables.some((e) => e.os === "win32");
      else if (selectedFilter === "linux") matchesFilter = game.executables.some((e) => e.os === "linux");

      if (matchesFilter) {
        seen.add(game.id);
        return true;
      }
      return false;
    });

    if (q) {
      result.sort((a, b) => {
        // Active verified quest campaigns (Delta Force, Asphalt, Roblox, Endfield) prioritized at top
        const aIsQuest = a.isLiveQuest || activeQuestIds.includes(a.id);
        const bIsQuest = b.isLiveQuest || activeQuestIds.includes(b.id);
        if (aIsQuest && !bIsQuest) return -1;
        if (!aIsQuest && bIsQuest) return 1;

        // Next: Popular curated games
        if (a.isPopular && !b.isPopular) return -1;
        if (!a.isPopular && b.isPopular) return 1;

        // Next: Exact title match
        const aExact = a.name.toLowerCase() === q;
        const bExact = b.name.toLowerCase() === q;
        if (aExact && !bExact) return -1;
        if (!aExact && bExact) return 1;

        // Next: Starts with
        const aStarts = a.name.toLowerCase().startsWith(q);
        const bStarts = b.name.toLowerCase().startsWith(q);
        if (aStarts && !bStarts) return -1;
        if (!aStarts && bStarts) return 1;

        return 0;
      });
    }

    return result;
  }, [games, searchQuery, selectedFilter, activeQuestIds]);

  // Handle Search Input Change
  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setCurrentPage(1);
  };

  // Handle Filter Change
  const handleFilterChange = (filter: "active" | "all" | "popular" | "darwin" | "win32" | "linux") => {
    setSelectedFilter(filter);
    setCurrentPage(1);
  };

  // Pagination calculations
  const totalPages = Math.max(1, Math.ceil(filteredGames.length / pageSize));
  const validPage = Math.min(currentPage, totalPages);
  const startIndex = (validPage - 1) * pageSize;
  const pageGames = filteredGames.slice(startIndex, startIndex + pageSize);

  // Helper to resolve the best executable for a game on the user's OS
  const getGameExecInfo = (game: GameEntry) => {
    const validExecs = (game.executables || []).filter(
      (e) => e && e.name && !e.name.includes(":") && !e.name.includes("*") && !e.name.includes("?")
    );

    const platformMatches = validExecs.filter((e) => e.os === userPlatform);
    const nativeBest = platformMatches.find((e) => !e.is_launcher) || platformMatches[0];

    if (nativeBest) {
      return {
        targetExec: nativeBest.name,
        displayExec: cleanExecName(nativeBest.name),
        isFallback: false,
        osTag: userPlatform,
        totalCount: validExecs.length,
      };
    }

    // Cross-platform fallback: prioritize format suitable for host OS
    const fallbackExec =
      userPlatform === "darwin"
        ? `${game.name}.app`
        : userPlatform === "win32"
        ? (validExecs.find((e) => e.os === "win32" && !e.is_launcher)?.name || validExecs.find((e) => e.os === "win32")?.name || `${game.name}.exe`)
        : (validExecs.find((e) => e.os === "linux" && !e.is_launcher)?.name || validExecs.find((e) => e.os === "linux")?.name || `${game.name.toLowerCase().replace(/\s+/g, "_")}`);
    const fallbackOs = userPlatform;

    return {
      targetExec: fallbackExec,
      displayExec: cleanExecName(fallbackExec),
      isFallback: true,
      osTag: fallbackOs,
      totalCount: validExecs.length,
    };
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName || !customId) return;

    const exec = customExec.trim() || `${customName.replace(/[^a-zA-Z0-9]/g, "")}.app`;
    const newGame: GameEntry = {
      id: customId.trim(),
      name: customName.trim(),
      category: "Custom Entry",
      questDurationMinutes: 15,
      isPopular: false,
      executables: [
        { name: exec, os: "darwin", is_launcher: false },
        { name: `${customName}.exe`, os: "win32", is_launcher: false },
        { name: customName.toLowerCase().replace(/\s+/g, "_"), os: "linux", is_launcher: false },
      ],
    };

    onAddCustomGame(newGame);
    setShowCustomModal(false);
    setCustomName("");
    setCustomId("");
    setCustomExec("");
  };

  const handleStartAllActive = async () => {
    for (const g of activeQuestGames) {
      const info = getGameExecInfo(g);
      if (!activeExecNames.has(info.targetExec)) {
        await onLaunchGame(g, info.targetExec);
      }
    }
  };

  return (
    <div className="space-y-5">
      {/* Active Quests Auto-Detected Hero Banner */}
      <div className="bg-[#09090b] border border-white/10 rounded-2xl p-5 shadow-2xl backdrop-blur-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-medium bg-white/10 text-white border border-white/15">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Live Discord Campaigns
              </span>
              <span className="text-[11px] text-zinc-400 font-mono">
                {activeQuestGames.length} Verified Active
              </span>
            </div>
            <h2 className="text-base font-bold text-white tracking-tight">
              {activeQuestGames.length > 0
                ? activeQuestGames.map((g) => g.name).slice(0, 4).join(" • ") +
                  (activeQuestGames.length > 4 ? ` • +${activeQuestGames.length - 4} more` : "")
                : "Active Discord Quests"}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5 max-w-xl">
              Synced with the Lunar Cloud Feed. Run all active quest games simultaneously to progress Discord Orbs in parallel without touching user tokens.
            </p>
          </div>

          <button
            onClick={handleStartAllActive}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-white hover:bg-zinc-200 text-black shadow-lg transition-all transform active:scale-98 shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-black text-black" />
            <span>Start All Active ({activeQuestGames.length})</span>
          </button>
        </div>
      </div>

      {/* Search & Actions Bar - Responsive */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
        {/* Sleek Search */}
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Search 25,000+ games by title, Client ID or executable..."
            className="w-full pl-9 pr-8 py-2 rounded-xl bg-black/60 border border-white/10 text-zinc-100 placeholder-zinc-500 text-xs focus:outline-none focus:border-white/30 transition-all font-mono"
          />
          {searchQuery && (
            <button
              onClick={() => handleSearchChange("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex items-center space-x-2 shrink-0 flex-wrap gap-y-2">
          <button
            onClick={onFetchRemoteList}
            disabled={isFetchingRemote}
            className="flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white/[0.04] hover:bg-white/10 border border-white/10 text-zinc-300 hover:text-white transition-all disabled:opacity-50 shrink-0"
            title="Sync latest detectable games library and cloud active quest feed"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-zinc-400 ${isFetchingRemote ? "animate-spin" : ""}`} />
            <span>{isFetchingRemote ? "Syncing..." : "Sync Library"}</span>
          </button>

          <button
            onClick={() => {
              if (openDiscordModal) {
                openDiscordModal();
              } else {
                const url = "https://discord.com/users/1571213717633237003";
                openUrl(url).catch(() => window.open(url, "_blank"));
              }
            }}
            className="flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white/[0.04] hover:bg-white/10 border border-white/10 text-zinc-300 hover:text-white transition-all shadow-sm shrink-0"
            title="Request a missing game or report an issue directly in-app"
          >
            <MessageSquarePlus className="w-3.5 h-3.5 text-zinc-400" />
            <span>Missing Game?</span>
          </button>

          <button
            onClick={() => setShowCustomModal(true)}
            className="flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white hover:bg-zinc-200 text-black font-semibold transition-all shadow-sm active:scale-98 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Custom Game</span>
          </button>
        </div>
      </div>

      {/* Filter Tabs & Counter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-white/10 pb-3 text-xs gap-2">
        <div className="flex items-center space-x-1 overflow-x-auto scrollbar-none">
          {[
            { key: "active", label: `Active Quests (${activeQuestGames.length})` },
            { key: "all", label: "All Games" },
            { key: "popular", label: "Popular Quests" },
            { key: "darwin", label: "macOS (.app)" },
            { key: "win32", label: "Windows (.exe)" },
            { key: "linux", label: "Linux" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => handleFilterChange(tab.key as any)}
              className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-all ${
                selectedFilter === tab.key
                  ? "bg-white text-black font-semibold shadow-sm"
                  : "text-zinc-400 hover:text-white hover:bg-white/5"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between sm:justify-end space-x-3 text-[11px] font-mono text-zinc-400">
          <span>
            Showing <strong className="text-zinc-200">{filteredGames.length > 0 ? startIndex + 1 : 0}–{Math.min(startIndex + pageSize, filteredGames.length)}</strong> of <strong className="text-white">{filteredGames.length.toLocaleString()}</strong> games
          </span>
          <span className="text-zinc-600 hidden sm:inline">&bull;</span>
          <span className="px-2 py-0.5 rounded bg-white/[0.04] text-[10px] uppercase text-zinc-300">
            Host: {userPlatform === "darwin" ? "macOS" : userPlatform === "win32" ? "Windows" : "Linux"}
          </span>
        </div>
      </div>

      {/* Game Cards Grid - Responsive 2 columns on medium, 3 on xl */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {pageGames.map((game) => {
          const { targetExec, displayExec, isFallback, osTag, totalCount } = getGameExecInfo(game);
          const isCurrentlyActive = activeExecNames.has(targetExec) || activeExecNames.has(displayExec);

          return (
            <div
              key={game.id}
              className={`rounded-xl p-4 transition-all duration-200 flex flex-col justify-between border ${
                isCurrentlyActive
                  ? "bg-[#0c121e] border-emerald-500/40 shadow-[0_0_15px_-3px_rgba(16,185,129,0.2)]"
                  : "bg-white/[0.02] hover:bg-white/[0.04] border-white/[0.06] hover:border-white/[0.12]"
              }`}
            >
              <div>
                {/* Header: App Icon, Title & Quest Badge */}
                <div className="flex items-start gap-2.5 mb-2.5">
                  {/* Game Icon Badge */}
                  <GameBadge name={game.name} iconUrl={game.iconUrl} appId={game.id} size={40} />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-1.5">
                      <h3
                        className="font-semibold text-white text-sm tracking-tight truncate leading-tight"
                        title={game.name}
                      >
                        {game.name}
                      </h3>
                      {game.questReward || game.isLiveQuest || activeQuestIds.includes(game.id) ? (
                        <span className="flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white/10 text-white border border-white/20 shrink-0 font-mono">
                          {game.questReward || "700 Orbs"}
                        </span>
                      ) : game.isPopular ? (
                        <span className="flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-white/5 text-zinc-400 border border-white/10 shrink-0 font-mono">
                          15m
                        </span>
                      ) : null}
                    </div>

                    {/* Category & ID */}
                    <div className="flex items-center space-x-1.5 mt-1 text-[10px] text-zinc-400 truncate">
                      <span className="px-1.5 py-0.5 rounded bg-white/[0.03] border border-white/[0.06] text-zinc-300 truncate max-w-[130px]">
                        {game.category || "Game"}
                      </span>
                      <span className="font-mono text-zinc-500 truncate">
                        ID: {game.id}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Target Executable Display */}
                <div className="mb-3.5 px-2.5 py-2 rounded-lg bg-black/60 border border-white/5 font-mono text-[11px] text-zinc-400 flex items-center justify-between">
                  <div className="flex items-center space-x-1.5 truncate">
                    <Terminal className="w-3 h-3 text-zinc-500 shrink-0" />
                    <span className="truncate text-zinc-300" title={targetExec}>
                      {displayExec}
                    </span>
                  </div>
                  <div className="flex items-center space-x-1 shrink-0 ml-1.5">
                    {isFallback && (
                      <span
                        className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20 uppercase"
                        title={`No native ${userPlatform} binary registered; using ${osTag} executable emulation`}
                      >
                        {osTag}
                      </span>
                    )}
                    {!isFallback && (
                      <span className="text-[9px] uppercase tracking-wider text-zinc-500">
                        {osTag === "darwin" ? "macOS" : osTag === "win32" ? "Win" : "Linux"}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons: 1-Click Launch, Executables Inspector & Direct IPC */}
              <div className="flex items-center space-x-1.5 pt-2 border-t border-white/[0.04]">
                <button
                  onClick={() =>
                    isCurrentlyActive
                      ? onStopGame?.(targetExec)
                      : onLaunchGame(game, targetExec)
                  }
                  className={`flex-1 flex items-center justify-center space-x-1.5 py-1.5 px-3 rounded-lg text-xs font-medium transition-all ${
                    isCurrentlyActive
                      ? "bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/35 active:scale-98"
                      : "bg-white/[0.06] hover:bg-white/[0.12] text-white border border-white/[0.08] hover:border-sky-400/30 active:scale-98"
                  }`}
                  title={isCurrentlyActive ? "Click to stop this running session" : "Start quest session"}
                >
                  {isCurrentlyActive ? (
                    <>
                      <Square className="w-3 h-3 fill-rose-300" />
                      <span>Stop Session</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 text-sky-400 fill-sky-400" />
                      <span>Start Quest</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => setSelectedGameForExecModal(game)}
                  className="p-1.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] text-zinc-400 hover:text-white transition-all relative"
                  title={`Inspect all ${totalCount} registered executables for ${game.name}`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  {totalCount > 1 && (
                    <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-sky-500/30 text-sky-300 border border-sky-400/40 text-[9px] flex items-center justify-center font-bold">
                      {totalCount}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => onSelectForIpc(game)}
                  className="p-1.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.06] text-zinc-400 hover:text-sky-300 transition-all"
                  title="Configure in Direct IPC Mode"
                >
                  <Radio className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-white/[0.06] text-xs">
          <div className="text-zinc-500 text-[11px] font-mono">
            Page {validPage} of {totalPages} &bull; {filteredGames.length.toLocaleString()} total games
          </div>

          <div className="flex items-center space-x-1.5">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={validPage <= 1}
              className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-300 disabled:opacity-30 disabled:pointer-events-none transition-all"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>

            {/* Jump Buttons */}
            <div className="flex items-center space-x-1">
              {validPage > 2 && (
                <button
                  onClick={() => setCurrentPage(1)}
                  className="px-2.5 py-1.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-300"
                >
                  1
                </button>
              )}
              {validPage > 3 && <span className="text-zinc-600 px-1">...</span>}

              {validPage > 1 && (
                <button
                  onClick={() => setCurrentPage(validPage - 1)}
                  className="px-2.5 py-1.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-300"
                >
                  {validPage - 1}
                </button>
              )}

              <span className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-500/30 font-semibold font-mono">
                {validPage}
              </span>

              {validPage < totalPages && (
                <button
                  onClick={() => setCurrentPage(validPage + 1)}
                  className="px-2.5 py-1.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-300"
                >
                  {validPage + 1}
                </button>
              )}

              {validPage < totalPages - 2 && <span className="text-zinc-600 px-1">...</span>}
              {validPage < totalPages - 1 && (
                <button
                  onClick={() => setCurrentPage(totalPages)}
                  className="px-2.5 py-1.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-300"
                >
                  {totalPages}
                </button>
              )}
            </div>

            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={validPage >= totalPages}
              className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-300 disabled:opacity-30 disabled:pointer-events-none transition-all"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Empty Search State */}
      {filteredGames.length === 0 && (
        <div className="text-center py-12 border border-dashed border-white/[0.08] rounded-2xl bg-white/[0.01]">
          <p className="text-sm text-zinc-400 mb-1">No matching games found.</p>
          <p className="text-xs text-zinc-500 mb-4">
            Try a different search term, click "Sync Full Library" to sync 25,000+ Discord games, or add a custom game.
          </p>
          <div className="flex items-center justify-center space-x-2">
            <button
              onClick={onFetchRemoteList}
              disabled={isFetchingRemote}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200 border border-white/[0.08]"
            >
              Sync Full Library
            </button>
            <button
              onClick={() => setShowCustomModal(true)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-500 text-black font-semibold"
            >
              Add Custom Game
            </button>
          </div>
        </div>
      )}

      {/* Executables Inspector Modal (Inspired by markterence/discord-quest-completer) */}
      {selectedGameForExecModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-[#0b0e17] border border-white/[0.1] rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between pb-3 border-b border-white/[0.06]">
              <div className="flex items-center space-x-3">
                <GameBadge
                  name={selectedGameForExecModal.name}
                  iconUrl={selectedGameForExecModal.iconUrl}
                  appId={selectedGameForExecModal.id}
                  size={36}
                />
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    {selectedGameForExecModal.name}
                  </h3>
                  <span className="font-mono text-zinc-500 text-[10px]">
                    Application ID: {selectedGameForExecModal.id}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setSelectedGameForExecModal(null)}
                className="text-zinc-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-zinc-400 space-y-2">
              <p>
                Discord detectable list registers the following executable targets for this game. You can select any executable to emulate in the OS process table:
              </p>
              {userPlatform === "darwin" && (
                <div className="flex items-center space-x-2 p-2 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-200 text-[11px]">
                  <Info className="w-4 h-4 shrink-0 text-sky-400" />
                  <span>
                    A small lightweight runner window opens while active. Discord on macOS detects games with an active window and PID.
                  </span>
                </div>
              )}
            </div>

            {/* List of Executables */}
            <div className="overflow-y-auto space-y-2 flex-1 pr-1">
              {(selectedGameForExecModal.executables || []).map((ex, idx) => {
                const isNative = ex.os === userPlatform;
                const isRunning = activeExecNames.has(ex.name) || activeExecNames.has(cleanExecName(ex.name));

                return (
                  <div
                    key={`${ex.name}-${idx}`}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                      isRunning
                        ? "bg-emerald-500/10 border-emerald-500/30"
                        : isNative
                        ? "bg-white/[0.03] border-white/[0.08] hover:border-white/[0.15]"
                        : "bg-white/[0.01] border-white/[0.04]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center space-x-2 mb-1">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] uppercase font-mono font-bold ${
                            ex.os === "darwin"
                              ? "bg-purple-500/20 text-purple-300"
                              : ex.os === "win32"
                              ? "bg-blue-500/20 text-blue-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {ex.os}
                        </span>
                        {isNative && (
                          <span className="text-[10px] text-emerald-400 font-medium">
                            Platform Native
                          </span>
                        )}
                        {ex.is_launcher && (
                          <span className="text-[10px] text-zinc-500">
                            (Launcher)
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-zinc-300 truncate" title={ex.name}>
                        {ex.name}
                      </div>
                    </div>

                    <div className="shrink-0">
                      <button
                        onClick={() => {
                          onLaunchGame(selectedGameForExecModal, ex.name);
                          setSelectedGameForExecModal(null);
                        }}
                        disabled={isRunning}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                          isRunning
                            ? "bg-emerald-500/20 text-emerald-300 cursor-default"
                            : "bg-sky-500 hover:bg-sky-400 text-black font-semibold active:scale-98"
                        }`}
                      >
                        {isRunning ? "Running" : "Launch"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-white/[0.06] flex justify-end">
              <button
                onClick={() => setSelectedGameForExecModal(null)}
                className="px-3.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Minimal Custom Game Modal */}
      {showCustomModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-[#0b0e17] border border-white/[0.1] rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
              <h3 className="text-sm font-semibold text-white">Add Custom Quest Game</h3>
              <button
                onClick={() => setShowCustomModal(false)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCustomSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-zinc-300 font-medium mb-1">Game Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Destiny 2 or Helldivers 2"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white/[0.03] border border-white/[0.08] text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-zinc-300 font-medium mb-1">Discord Application ID</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., 432980957394370572"
                  value={customId}
                  onChange={(e) => setCustomId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white/[0.03] border border-white/[0.08] text-white focus:outline-none focus:border-sky-500 font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="block text-zinc-300 font-medium mb-1">
                  Executable Name <span className="text-zinc-500 font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g., destiny2.exe or Destiny2.app"
                  value={customExec}
                  onChange={(e) => setCustomExec(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white/[0.03] border border-white/[0.08] text-white focus:outline-none focus:border-sky-500 font-mono text-[11px]"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setShowCustomModal(false)}
                  className="px-3 py-1.5 rounded-lg text-zinc-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-black font-semibold"
                >
                  Add Game
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
