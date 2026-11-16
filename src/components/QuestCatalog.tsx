import React, { useState } from "react";
import { Search, Play, Radio, Plus, RefreshCw, Sparkles, Filter, Check, Terminal, ExternalLink } from "lucide-react";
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
    <div className="space-y-6">
      {/* Top Banner / Controls */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        {/* Search */}
        <div className="relative flex-1 max-w-lg">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search verified quest games, title or Application ID..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900/90 border border-white/10 text-slate-100 placeholder-slate-500 text-sm focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all shadow-inner"
          />
        </div>

        {/* Action Buttons */}
        <div className="flex items-center space-x-2.5">
          <button
            onClick={onFetchRemoteList}
            disabled={isFetchingRemote}
            className="flex items-center space-x-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-slate-800/80 hover:bg-slate-700/80 border border-white/10 text-slate-200 transition-all shadow-sm disabled:opacity-50"
            title="Sync latest detectable application catalog from Discord"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetchingRemote ? "animate-spin text-cyan-400" : "text-indigo-400"}`} />
            <span>{isFetchingRemote ? "Syncing..." : "Sync Discord Directory"}</span>
          </button>

          <button
            onClick={() => setShowCustomModal(true)}
            className="flex items-center space-x-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white transition-all shadow-md shadow-indigo-600/30"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Custom Game</span>
          </button>
        </div>
      </div>

      {/* Platform & Category Filters */}
      <div className="flex items-center space-x-2 overflow-x-auto pb-1 text-xs">
        <span className="text-slate-400 flex items-center gap-1 font-mono uppercase tracking-wider text-[11px] mr-1">
          <Filter className="w-3 h-3" /> Filter:
        </span>
        {[
          { key: "all", label: "All Titles" },
          { key: "popular", label: "Popular Quests" },
          { key: "darwin", label: "macOS Bundles (.app)" },
          { key: "win32", label: "Windows (.exe)" },
          { key: "linux", label: "Linux Binaries" },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setSelectedFilter(tab.key as any)}
            className={`px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-all ${
              selectedFilter === tab.key
                ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/40"
                : "bg-slate-900/60 text-slate-400 hover:text-slate-200 border border-white/5"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Game Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredGames.map((game) => {
          // Choose appropriate executable for the current platform (darwin preferred on macOS)
          const macExec = game.executables.find((e) => e.os === "darwin");
          const winExec = game.executables.find((e) => e.os === "win32");
          const defaultExec = macExec?.name || winExec?.name || game.executables[0]?.name || `${game.name}.app`;
          const isCurrentlyActive = activeExecNames.has(defaultExec);

          return (
            <div
              key={game.id}
              className={`rounded-2xl p-5 transition-all duration-300 relative group flex flex-col justify-between ${
                isCurrentlyActive
                  ? "bg-slate-900/90 border border-emerald-500/50 shadow-[0_0_20px_rgba(16,185,129,0.15)]"
                  : "bg-slate-900/60 hover:bg-slate-900/90 border border-white/10 hover:border-indigo-500/30 shadow-lg hover:shadow-indigo-500/10"
              }`}
            >
              <div>
                {/* Header: Title & Badges */}
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h3 className="font-bold text-white text-base tracking-tight group-hover:text-cyan-300 transition-colors line-clamp-1">
                    {game.name}
                  </h3>
                  {game.isPopular && (
                    <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20 shrink-0">
                      <Sparkles className="w-2.5 h-2.5" /> Quest Ready
                    </span>
                  )}
                </div>

                {/* Subtitle / Category & ID */}
                <div className="flex flex-wrap items-center gap-2 mb-4 text-xs text-slate-400">
                  <span className="px-2 py-0.5 rounded bg-slate-800 border border-white/5 text-slate-300 text-[11px]">
                    {game.category || "General Game"}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    ID: {game.id}
                  </span>
                </div>

                {/* Target Executable Display */}
                <div className="mb-5 p-2.5 rounded-xl bg-slate-950/70 border border-white/5 font-mono text-xs text-slate-400 flex items-center justify-between">
                  <div className="flex items-center space-x-2 truncate">
                    <Terminal className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <span className="truncate text-slate-300">{defaultExec}</span>
                  </div>
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 shrink-0 ml-2">
                    {macExec ? "macOS" : "Windows"}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center space-x-2 pt-2 border-t border-white/5">
                <button
                  onClick={() => onLaunchGame(game, defaultExec)}
                  disabled={isCurrentlyActive}
                  className={`flex-1 flex items-center justify-center space-x-1.5 py-2 px-3 rounded-xl text-xs font-semibold transition-all ${
                    isCurrentlyActive
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 cursor-default"
                      : "bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30 active:scale-95"
                  }`}
                >
                  {isCurrentlyActive ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Running</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Emulate Game</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => onSelectForIpc(game)}
                  className="px-3 py-2 rounded-xl text-xs font-medium bg-slate-800/80 hover:bg-slate-700/80 border border-white/10 hover:border-cyan-500/40 text-slate-300 hover:text-white transition-all flex items-center space-x-1"
                  title="Configure in Direct Discord IPC Mode"
                >
                  <Radio className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="hidden sm:inline">IPC</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Custom Game Modal */}
      {showCustomModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-white/10 rounded-2xl p-6 max-w-md w-full shadow-2xl relative">
            <h3 className="text-lg font-bold text-white mb-1">Add Custom Quest Game</h3>
            <p className="text-xs text-slate-400 mb-4">
              Enter any Discord Application ID and game title to simulate it locally on your computer.
            </p>

            <form onSubmit={handleCustomSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Game Name <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g. Lethal Company"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-sm text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Discord Application ID <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customId}
                  onChange={(e) => setCustomId(e.target.value)}
                  placeholder="e.g. 1169018448832016484"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-sm text-white font-mono focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Executable / Bundle Name (Optional)
                </label>
                <input
                  type="text"
                  value={customExec}
                  onChange={(e) => setCustomExec(e.target.value)}
                  placeholder="e.g. Lethal Company.app"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/10 text-sm text-white font-mono focus:outline-none focus:border-indigo-500"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Leave empty to auto-generate from the game name.
                </p>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowCustomModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30"
                >
                  Save & Add
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
