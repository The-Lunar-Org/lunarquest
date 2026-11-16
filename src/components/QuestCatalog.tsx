import React, { useState } from "react";
import { Search, Play, Radio, Plus, RefreshCw, Sparkles, Filter, X, Terminal, Check } from "lucide-react";
import { GameEntry } from "../types";

interface QuestCatalogProps {
  games: GameEntry[];
  onLaunchGame: (game: GameEntry, execName: string) => Promise<void>;
  onSelectForIpc: (game: GameEntry) => void;
  activeExecNames: Set<string>;
  onFetchRemoteList: () => Promise<void>;
  isFetchingRemote: boolean;
  onAddCustomGame: (game: GameEntry) => void;
}

export const QuestCatalog: React.FC<QuestCatalogProps> = ({
  games,
  onLaunchGame,
  onSelectForIpc,
  activeExecNames,
  onFetchRemoteList,
  isFetchingRemote,
  onAddCustomGame,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFilter, setSelectedFilter] = useState<"all" | "popular" | "darwin" | "win32" | "linux">("all");
  const [showCustomModal, setShowCustomModal] = useState(false);

  // Custom Game Form State
  const [customName, setCustomName] = useState("");
  const [customId, setCustomId] = useState("");
  const [customExec, setCustomExec] = useState("");

  const filteredGames = games.filter((game) => {
    const matchesSearch =
      game.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      game.id.includes(searchQuery) ||
      (game.category && game.category.toLowerCase().includes(searchQuery.toLowerCase()));

    if (!matchesSearch) return false;

    if (selectedFilter === "popular") return game.isPopular;
    if (selectedFilter === "darwin") return game.executables.some((e) => e.os === "darwin");
    if (selectedFilter === "win32") return game.executables.some((e) => e.os === "win32");
    if (selectedFilter === "linux") return game.executables.some((e) => e.os === "linux");
    return true;
  });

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
        { name: exec, os: "darwin" },
        { name: `${customName}.exe`, os: "win32" },
        { name: customName.toLowerCase().replace(/\s+/g, "_"), os: "linux" },
      ],
    };

    onAddCustomGame(newGame);
    setShowCustomModal(false);
    setCustomName("");
    setCustomId("");
    setCustomExec("");
  };

  return (
    <div className="space-y-5">
      {/* Search & Actions Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Sleek Search */}
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search quest games, title or Client ID..."
            className="w-full pl-9 pr-8 py-2 rounded-xl bg-white/[0.03] border border-white/[0.08] text-zinc-100 placeholder-zinc-500 text-xs focus:outline-none focus:border-sky-500/50 focus:bg-white/[0.05] transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex items-center space-x-2 shrink-0">
          <button
            onClick={onFetchRemoteList}
            disabled={isFetchingRemote}
            className="flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.08] text-zinc-300 hover:text-white transition-all disabled:opacity-50"
            title="Sync latest detectable games directory from Discord"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-sky-400 ${isFetchingRemote ? "animate-spin" : ""}`} />
            <span>{isFetchingRemote ? "Syncing..." : "Sync Directory"}</span>
          </button>

          <button
            onClick={() => setShowCustomModal(true)}
            className="flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-sky-500 hover:bg-sky-400 text-black font-semibold transition-all shadow-sm active:scale-98"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Custom Game</span>
          </button>
        </div>
      </div>

      {/* Filter Tabs & Counter */}
      <div className="flex items-center justify-between border-b border-white/[0.06] pb-3 text-xs">
        <div className="flex items-center space-x-1 overflow-x-auto">
          {[
            { key: "all", label: "All Titles" },
            { key: "popular", label: "Popular Quests" },
            { key: "darwin", label: "macOS (.app)" },
            { key: "win32", label: "Windows (.exe)" },
            { key: "linux", label: "Linux" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setSelectedFilter(tab.key as any)}
              className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-all ${
                selectedFilter === tab.key
                  ? "bg-white/[0.08] text-white border border-white/[0.1]"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.02]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="text-[11px] font-mono text-zinc-500 hidden sm:inline">
          {filteredGames.length} {filteredGames.length === 1 ? "game" : "games"}
        </span>
      </div>

      {/* Game Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {filteredGames.map((game) => {
          const macExec = game.executables.find((e) => e.os === "darwin");
          const winExec = game.executables.find((e) => e.os === "win32");
          const defaultExec = macExec?.name || winExec?.name || game.executables[0]?.name || `${game.name}.app`;
          const isCurrentlyActive = activeExecNames.has(defaultExec);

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
                {/* Header: Title & Quest Badge */}
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h3 className="font-semibold text-white text-sm tracking-tight truncate">
                    {game.name}
                  </h3>
                  {game.isPopular && (
                    <span className="flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-300 border border-sky-500/20 shrink-0">
                      <Sparkles className="w-2.5 h-2.5" /> 15m
                    </span>
                  )}
                </div>

                {/* Subtitle / Category & ID */}
                <div className="flex items-center space-x-2 mb-3 text-[11px] text-zinc-400">
                  <span className="px-1.5 py-0.5 rounded bg-white/[0.03] border border-white/[0.06] text-zinc-300 font-mono text-[10px]">
                    {game.category || "Game"}
                  </span>
                  <span className="font-mono text-zinc-500 text-[10px] truncate">
                    ID: {game.id}
                  </span>
                </div>

                {/* Target Executable Display */}
                <div className="mb-4 px-2.5 py-2 rounded-lg bg-black/40 border border-white/[0.04] font-mono text-[11px] text-zinc-400 flex items-center justify-between">
                  <div className="flex items-center space-x-1.5 truncate">
                    <Terminal className="w-3 h-3 text-sky-400 shrink-0" />
                    <span className="truncate text-zinc-300">{defaultExec}</span>
                  </div>
                  <span className="text-[9px] uppercase tracking-wider text-zinc-500 shrink-0 ml-1.5">
                    {macExec ? "macOS" : "Win"}
                  </span>
                </div>
              </div>

              {/* Action Buttons: 1-Click Launch & Direct IPC */}
              <div className="flex items-center space-x-2 pt-2 border-t border-white/[0.04]">
                <button
                  onClick={() => onLaunchGame(game, defaultExec)}
                  disabled={isCurrentlyActive}
                  className={`flex-1 flex items-center justify-center space-x-1.5 py-1.5 px-3 rounded-lg text-xs font-medium transition-all ${
                    isCurrentlyActive
                      ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 cursor-default"
                      : "bg-white/[0.06] hover:bg-white/[0.12] text-white border border-white/[0.08] hover:border-sky-400/30 active:scale-98"
                  }`}
                >
                  {isCurrentlyActive ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Active</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 text-sky-400 fill-sky-400" />
                      <span>Start Quest</span>
                    </>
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

      {/* Empty Search State */}
      {filteredGames.length === 0 && (
        <div className="text-center py-12 border border-dashed border-white/[0.08] rounded-2xl bg-white/[0.01]">
          <p className="text-sm text-zinc-400 mb-1">No matching games found.</p>
          <p className="text-xs text-zinc-500 mb-4">
            Try a different search term or add a custom game entry.
          </p>
          <button
            onClick={() => setShowCustomModal(true)}
            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-500 text-black font-semibold"
          >
            Add Custom Game
          </button>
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
                  placeholder="e.g., Destiny 2"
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
