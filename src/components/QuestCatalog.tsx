import React, { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Database,
  Info,
  Layers,
  MessageSquarePlus,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Square,
  Terminal,
  X,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { GameConflict, GameEntry } from "../types";
import { GameBadge } from "./GameBadge";
import { Button } from "./ui/Button";
import { Dialog, DialogActions } from "./ui/Dialog";
import { Field, Input } from "./ui/Input";
import { IconButton } from "./ui/IconButton";
import { SegmentedControl } from "./ui/SegmentedControl";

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
  addGameOpen?: boolean;
  onAddGameOpenChange?: (open: boolean) => void;
  conflicts: GameConflict[];
}

type CatalogFilter = "active" | "all" | "popular" | "darwin" | "win32" | "linux";

const ACTIVE_QUEST_IDS = [
  "1314682894106497096",
  "1124351901702570034",
  "363445589247131668",
  "1461154307171811401",
  "1565580212664795249",
  "1256193574228496465",
];

function normalizeUserPlatform(osName?: string): "darwin" | "win32" | "linux" {
  if (!osName) return "darwin";
  const lower = osName.toLowerCase();
  if (lower.includes("mac") || lower.includes("darwin")) return "darwin";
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
  addGameOpen,
  onAddGameOpenChange,
  conflicts = [],
}) => {
  const userPlatform = normalizeUserPlatform(currentOs);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFilter, setSelectedFilter] = useState<CatalogFilter>("active");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 24;
  const [selectedExecs, setSelectedExecs] = useState<Record<string, string>>({});

  const [internalAddGameOpen, setInternalAddGameOpen] = useState(false);
  const addDialogOpen = addGameOpen ?? internalAddGameOpen;
  const setAddDialogOpen = (open: boolean) => {
    setInternalAddGameOpen(open);
    onAddGameOpenChange?.(open);
  };

  const [customName, setCustomName] = useState("");
  const [customId, setCustomId] = useState("");
  const [customExec, setCustomExec] = useState("");
  const [selectedGameForExecModal, setSelectedGameForExecModal] = useState<GameEntry | null>(null);

  const activeQuestGames = useMemo(() => {
    const seen = new Set<string>();
    return games.filter((game) => {
      const isQuest = game.isLiveQuest || ACTIVE_QUEST_IDS.includes(game.id);
      if (!isQuest || seen.has(game.id)) return false;
      seen.add(game.id);
      return true;
    });
  }, [games]);

  const filteredGames = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    const seen = new Set<string>();
    const result = games.filter((game) => {
      if (seen.has(game.id)) return false;

      const matchesSearch =
        !query ||
        game.name.toLowerCase().includes(query) ||
        game.id.includes(query) ||
        (game.category && game.category.toLowerCase().includes(query)) ||
        (game.aliases && game.aliases.some((alias) => alias.toLowerCase().includes(query))) ||
        (game.executables && game.executables.some((executable) => executable.name.toLowerCase().includes(query)));

      if (!matchesSearch) return false;

      let matchesFilter = true;
      if (selectedFilter === "active") {
        matchesFilter = Boolean(game.isLiveQuest || ACTIVE_QUEST_IDS.includes(game.id));
      } else if (selectedFilter === "popular") {
        matchesFilter = Boolean(game.isPopular);
      } else if (selectedFilter === "darwin") {
        matchesFilter = game.executables.some((executable) => executable.os === "darwin");
      } else if (selectedFilter === "win32") {
        matchesFilter = game.executables.some((executable) => executable.os === "win32");
      } else if (selectedFilter === "linux") {
        matchesFilter = game.executables.some((executable) => executable.os === "linux");
      }

      if (matchesFilter) {
        seen.add(game.id);
        return true;
      }
      return false;
    });

    if (query) {
      result.sort((a, b) => {
        const aQuest = a.isLiveQuest || ACTIVE_QUEST_IDS.includes(a.id);
        const bQuest = b.isLiveQuest || ACTIVE_QUEST_IDS.includes(b.id);
        if (aQuest && !bQuest) return -1;
        if (!aQuest && bQuest) return 1;
        if (a.isPopular && !b.isPopular) return -1;
        if (!a.isPopular && b.isPopular) return 1;
        const aExact = a.name.toLowerCase() === query;
        const bExact = b.name.toLowerCase() === query;
        if (aExact && !bExact) return -1;
        if (!aExact && bExact) return 1;
        return 0;
      });
    }

    return result;
  }, [games, searchQuery, selectedFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredGames.length / pageSize));
  const validPage = Math.min(currentPage, totalPages);
  const startIndex = (validPage - 1) * pageSize;
  const pageGames = filteredGames.slice(startIndex, startIndex + pageSize);

  const getNativeExecutables = (game: GameEntry) => {
    const valid = (game.executables || []).filter(
      (executable) =>
        executable.name &&
        !executable.name.includes(":") &&
        !executable.name.includes("*") &&
        !executable.name.includes("?")
    );
    const native = valid.filter((executable) => executable.os === userPlatform);
    // Prefer real game binaries over store launchers; launchers are listed last.
    return [
      ...native.filter((executable) => !executable.is_launcher),
      ...native.filter((executable) => executable.is_launcher),
    ];
  };

  const getGameExecInfo = (game: GameEntry, preferred?: string) => {
    const validExecutables = (game.executables || []).filter(
      (executable) =>
        executable.name &&
        !executable.name.includes(":") &&
        !executable.name.includes("*") &&
        !executable.name.includes("?")
    );
    const platformMatches = validExecutables.filter((executable) => executable.os === userPlatform);
    const nativeBest =
      (preferred && platformMatches.find((executable) => executable.name === preferred)) ||
      platformMatches.find((executable) => !executable.is_launcher) ||
      platformMatches[0];

    if (nativeBest) {
      return {
        targetExec: nativeBest.name,
        displayExec: cleanExecName(nativeBest.name),
        isFallback: false,
        osTag: userPlatform,
        totalCount: validExecutables.length,
      };
    }

    const fallbackExec =
      userPlatform === "darwin"
        ? `${game.name}.app`
        : userPlatform === "win32"
          ? validExecutables.find((executable) => executable.os === "win32" && !executable.is_launcher)?.name ||
            validExecutables.find((executable) => executable.os === "win32")?.name ||
            `${game.name}.exe`
          : validExecutables.find((executable) => executable.os === "linux" && !executable.is_launcher)?.name ||
            validExecutables.find((executable) => executable.os === "linux")?.name ||
            game.name.toLowerCase().replace(/\s+/g, "_");

    return {
      targetExec: fallbackExec,
      displayExec: cleanExecName(fallbackExec),
      isFallback: true,
      osTag: userPlatform,
      totalCount: validExecutables.length,
    };
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setCurrentPage(1);
  };

  const handleFilterChange = (filter: CatalogFilter) => {
    setSelectedFilter(filter);
    setCurrentPage(1);
  };

  const handleCustomSubmit = (event: React.FormEvent) => {
    event.preventDefault();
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
    setAddDialogOpen(false);
    setCustomName("");
    setCustomId("");
    setCustomExec("");
  };

  const handleStartAllActive = async () => {
    for (const game of activeQuestGames) {
      const info = getGameExecInfo(game);
      if (!activeExecNames.has(info.targetExec)) {
        await onLaunchGame(game, info.targetExec);
      }
    }
  };

  const coverage = [
    { label: "macOS", count: games.filter((game) => game.executables.some((executable) => executable.os === "darwin")).length },
    { label: "Windows", count: games.filter((game) => game.executables.some((executable) => executable.os === "win32")).length },
    { label: "Linux", count: games.filter((game) => game.executables.some((executable) => executable.os === "linux")).length },
  ];
  const coverageMax = Math.max(1, ...coverage.map((entry) => entry.count));
  const activeExecs = Array.from(activeExecNames);

  return (
    <div className="flex flex-1 flex-col gap-4">
      <header className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-[var(--text-tertiary)]">
              <span className="live-dot h-1.5 w-1.5 rounded-full bg-[var(--success)]" />
              Live Discord campaigns
            </span>
            <span className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-tertiary)]">
              {activeQuestGames.length} verified
            </span>
          </div>
          <h1 className="mt-2 max-w-3xl text-[20px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]">
            {activeQuestGames.length > 0
              ? activeQuestGames
                  .slice(0, 4)
                  .map((game) => game.name)
                  .join(" / ") + (activeQuestGames.length > 4 ? ` / +${activeQuestGames.length - 4}` : "")
              : "Quest catalog"}
          </h1>
          <p className="mt-1 max-w-2xl text-[11px] leading-5 text-[var(--text-secondary)]">
            Run verified campaigns concurrently. Presence is written locally without reading Discord credentials.
          </p>
        </div>
        <Button
          variant="primary"
          icon={<Play className="h-3.5 w-3.5 fill-current" />}
          disabled={activeQuestGames.length === 0}
          onClick={() => void handleStartAllActive()}
        >
          Start all active
        </Button>
      </header>

      {conflicts.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-[var(--control-radius)] border border-[color-mix(in_srgb,var(--warning)_35%,var(--border-subtle))] bg-[color-mix(in_srgb,var(--warning)_6%,var(--surface-raised))] px-3 py-2.5">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
          <div className="min-w-0 text-[10.5px] leading-5 text-[var(--text-secondary)]">
            <span className="font-medium text-[var(--text-primary)]">Another game may be taking priority.</span>{" "}
            {conflicts.map((conflict) => conflict.game_name).filter((name, index, all) => all.indexOf(name) === index).join(", ")}{" "}
            appears to be running. Discord prioritizes a foreground game over background Quest runners — close or
            unfocus it if your progress stays at 0%.
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <Input
          value={searchQuery}
          onChange={(event) => handleSearchChange(event.target.value)}
          placeholder="Search title, application ID, category, or executable..."
          leadingIcon={<Search className="h-3.5 w-3.5" />}
          trailing={
            searchQuery ? (
              <IconButton label="Clear search" onClick={() => handleSearchChange("")} className="h-6 w-6">
                <X className="h-3.5 w-3.5" />
              </IconButton>
            ) : undefined
          }
          className="min-w-0 flex-1 font-mono"
          aria-label="Search games"
        />
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isFetchingRemote ? "animate-spin" : ""}`} />}
            disabled={isFetchingRemote}
            onClick={() => void onFetchRemoteList()}
          >
            {isFetchingRemote ? "Syncing" : "Sync library"}
          </Button>
          <Button
            icon={<MessageSquarePlus className="h-3.5 w-3.5" />}
            onClick={() => {
              if (openDiscordModal) {
                openDiscordModal();
              } else {
                const url = "https://discord.com/users/1571213717633237003";
                openUrl(url).catch(() => window.open(url, "_blank"));
              }
            }}
          >
            Missing game
          </Button>
          <Button
            variant="primary"
            icon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => setAddDialogOpen(true)}
          >
            Custom game
          </Button>
        </div>
      </div>

      {conflicts.length > 0 && (
        <div className="surface-card flex flex-wrap items-start gap-2.5 rounded-[var(--control-radius)] border-[color-mix(in_srgb,var(--warning)_26%,var(--border-subtle))] p-3">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
          <div className="min-w-0 flex-1">
            <div className="text-[10.5px] font-medium text-[var(--text-primary)]">
              {conflicts.length} game process{conflicts.length === 1 ? "" : "es"} already detected
            </div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {conflicts.slice(0, 4).map((conflict) => (
                <span
                  key={`${conflict.executable}-${conflict.game_name}`}
                  className="rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-1.5 py-0.5 font-mono text-[8px] text-[var(--text-tertiary)]"
                >
                  {conflict.executable}
                  {conflict.is_foreground ? " / foreground" : ""}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2 border-b border-[var(--border-subtle)] pb-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="overflow-x-auto pb-1">
          <SegmentedControl
            ariaLabel="Filter games"
            value={selectedFilter}
            onChange={handleFilterChange}
            options={[
              { value: "active", label: `Active (${activeQuestGames.length})` },
              { value: "all", label: "All" },
              { value: "popular", label: "Popular" },
              { value: "darwin", label: "macOS" },
              { value: "win32", label: "Windows" },
              { value: "linux", label: "Linux" },
            ]}
          />
        </div>
        <div className="flex shrink-0 items-center gap-2 font-mono text-[10px] text-[var(--text-tertiary)]">
          <span>
            {filteredGames.length > 0 ? startIndex + 1 : 0}–{Math.min(startIndex + pageSize, filteredGames.length)} of{" "}
            {filteredGames.length.toLocaleString()}
          </span>
          <span className="text-[var(--border-strong)]">/</span>
          <span className="uppercase">
            {userPlatform === "darwin" ? "macOS" : userPlatform === "win32" ? "Windows" : "Linux"}
          </span>
        </div>
      </div>

      {pageGames.length > 0 ? (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 min-[1500px]:grid-cols-3">
          {pageGames.map((game, index) => {
            const nativeOptions = getNativeExecutables(game);
            const selectedExec = selectedExecs[game.id];
            const { targetExec, displayExec, isFallback, osTag, totalCount } = getGameExecInfo(game, selectedExec);
            const isCurrentlyActive = activeExecNames.has(targetExec) || activeExecNames.has(displayExec);
            const isQuest = game.isLiveQuest || ACTIVE_QUEST_IDS.includes(game.id);

            return (
              <article
                key={game.id}
                style={{ animationDelay: `${Math.min(index, 8) * 22}ms` }}
                data-spotlight
                className={`catalog-card flex min-w-0 flex-col justify-between rounded-[var(--control-radius)] border p-3 ${
                  isCurrentlyActive
                    ? "border-[color-mix(in_srgb,var(--success)_45%,var(--border-subtle))] bg-[color-mix(in_srgb,var(--success)_6%,var(--surface-raised))]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-raised)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <GameBadge name={game.name} iconUrl={game.iconUrl} appId={game.id} size={34} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="truncate text-[12px] font-semibold leading-tight text-[var(--text-primary)]">
                        {game.name}
                      </h2>
                      <span className="shrink-0 rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[8.5px] uppercase text-[var(--text-tertiary)]">
                        {game.questReward || (isQuest ? "700 Orbs" : game.isPopular ? "15 min" : "Catalog")}
                      </span>
                    </div>
                    <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[9.5px] text-[var(--text-tertiary)]">
                      <span className="max-w-[45%] truncate rounded border border-[var(--border-subtle)] px-1.5 py-0.5">
                        {game.category || "Game"}
                      </span>
                      <span className="truncate font-mono">ID {game.id}</span>
                    </div>
                  </div>
                </div>

                {nativeOptions.length > 1 && (
                  <select
                    value={selectedExec || nativeOptions[0].name}
                    onChange={(event) =>
                      setSelectedExecs((previous) => ({ ...previous, [game.id]: event.target.value }))
                    }
                    className="mt-2 w-full min-w-0 appearance-none rounded-[calc(var(--control-radius)-1px)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-1.5 font-mono text-[9.5px] text-[var(--text-secondary)] focus:border-[var(--border-strong)] focus:outline-none"
                    aria-label={`Executable for ${game.name}`}
                  >
                    {nativeOptions.map((executable) => (
                      <option key={executable.name} value={executable.name}>
                        {executable.name}
                      </option>
                    ))}
                  </select>
                )}

                <div className="my-2.5 flex min-w-0 items-center justify-between gap-2 rounded-[calc(var(--control-radius)-1px)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-1.5">
                  <span className="flex min-w-0 items-center gap-1.5 font-mono text-[10px] text-[var(--text-secondary)]">
                    <Terminal className="h-3 w-3 shrink-0 text-[var(--text-tertiary)]" />
                    <span className="truncate select-text" title={targetExec}>
                      {displayExec}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 font-mono text-[8.5px] uppercase ${
                      isFallback ? "text-[var(--warning)]" : "text-[var(--text-tertiary)]"
                    }`}
                  >
                    {isFallback ? `${osTag} fallback` : osTag === "darwin" ? "macOS" : osTag === "win32" ? "Windows" : "Linux"}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    compact
                    variant={isCurrentlyActive ? "danger" : "secondary"}
                    className="flex-1"
                    icon={
                      isCurrentlyActive ? (
                        <Square className="h-3 w-3 fill-current" />
                      ) : (
                        <Play className="h-3 w-3" />
                      )
                    }
                    onClick={() =>
                      isCurrentlyActive ? void onStopGame?.(targetExec) : void onLaunchGame(game, targetExec)
                    }
                  >
                    {isCurrentlyActive ? "Stop session" : "Start quest"}
                  </Button>
                  <IconButton
                    label={`Inspect ${totalCount} executables for ${game.name}`}
                    tooltip={`${totalCount} registered executables`}
                    onClick={() => setSelectedGameForExecModal(game)}
                    className="relative"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    {totalCount > 1 && (
                      <span className="absolute -right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-raised)] px-0.5 font-mono text-[8px] text-[var(--text-secondary)]">
                        {totalCount}
                      </span>
                    )}
                  </IconButton>
                  <IconButton
                    label={`Configure ${game.name} in Direct IPC`}
                    tooltip="Configure Direct IPC"
                    onClick={() => onSelectForIpc(game)}
                  >
                    <Radio className="h-3.5 w-3.5" />
                  </IconButton>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-[var(--window-radius)] border border-dashed border-[var(--border-strong)] px-6 py-14 text-center">
          <div className="text-[13px] font-medium text-[var(--text-primary)]">No matching games</div>
          <p className="mx-auto mt-1 max-w-md text-[11px] leading-5 text-[var(--text-secondary)]">
            Try another search, synchronize the Discord library, or add a local custom game entry.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Button onClick={() => void onFetchRemoteList()} disabled={isFetchingRemote}>
              Sync library
            </Button>
            <Button variant="primary" onClick={() => setAddDialogOpen(true)}>
              Add custom game
            </Button>
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
          <span className="font-mono text-[10px] text-[var(--text-tertiary)]">
            Page {validPage} of {totalPages}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              compact
              variant="ghost"
              disabled={validPage <= 1}
              onClick={() => setCurrentPage(Math.max(1, validPage - 1))}
              icon={<ChevronLeft className="h-3.5 w-3.5" />}
            >
              Previous
            </Button>
            <span className="min-w-8 text-center font-mono text-[10px] text-[var(--text-secondary)]">
              {validPage}
            </span>
            <Button
              compact
              variant="ghost"
              disabled={validPage >= totalPages}
              onClick={() => setCurrentPage(Math.min(totalPages, validPage + 1))}
              trailingIcon={<ChevronRight className="h-3.5 w-3.5" />}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <section
        className="surface-card mt-auto flex min-h-[188px] flex-1 flex-col overflow-hidden rounded-[var(--window-radius)]"
        data-spotlight
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
          <div>
            <div className="section-label">Catalog posture</div>
            <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
              {filteredGames.length.toLocaleString()} matching titles / {games.length.toLocaleString()} locally indexed
            </div>
          </div>
          <span className="flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
            <span className={`h-1.5 w-1.5 rounded-full ${isFetchingRemote ? "bg-[var(--warning)] animate-pulse" : "live-dot bg-[var(--success)]"}`} />
            {isFetchingRemote ? "Synchronizing" : "Library ready"}
          </span>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-[var(--border-subtle)] lg:grid-cols-[0.8fr_1.15fr_1.25fr] lg:divide-x lg:divide-y-0">
          <div className="flex flex-col justify-between p-4">
            <div className="flex items-start justify-between gap-2">
              <span className="section-label">Indexed library</span>
              <Database className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
            </div>
            <div className="mt-2 font-mono text-[28px] leading-none tracking-[-0.05em] text-[var(--text-primary)]">
              {games.length.toLocaleString()}
            </div>
            <div className="mt-1 text-[9px] text-[var(--text-tertiary)]">
              Detectable entries available to this host
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2 font-mono text-[8px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
              <span>{activeQuestGames.length} live campaigns</span>
              <span>{validPage} / {totalPages}</span>
            </div>
          </div>

          <div className="min-h-0 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="section-label">Platform coverage</span>
              <span className="font-mono text-[8px] text-[var(--text-tertiary)]">executables</span>
            </div>
            <div className="mt-3 space-y-2.5">
              {coverage.map((entry) => (
                <div key={entry.label}>
                  <div className="flex items-center justify-between gap-2 font-mono text-[8.5px] text-[var(--text-secondary)]">
                    <span>{entry.label}</span>
                    <span className="tabular-nums text-[var(--text-tertiary)]">{entry.count.toLocaleString()}</span>
                  </div>
                  <div className="mt-1 h-[3px] overflow-hidden rounded-full bg-[var(--surface-sunken)]">
                    <div
                      className="h-full rounded-full bg-[var(--text-secondary)] transition-[width] duration-500"
                      style={{ width: `${Math.max(2, Math.round((entry.count / coverageMax) * 100))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex min-h-0 flex-col p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="section-label">Active execution</span>
              <span className="flex items-center gap-1 font-mono text-[8px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
                <Activity className="h-3 w-3" />
                {activeExecs.length} sessions
              </span>
            </div>
            <div className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto">
              {activeExecs.length === 0 ? (
                <div className="flex h-full min-h-14 flex-col justify-center rounded border border-dashed border-[var(--border-subtle)] px-3 py-2 text-[9px] leading-5 text-[var(--text-tertiary)]">
                  No runner sessions are active. Start a quest from the catalog above.
                </div>
              ) : (
                activeExecs.slice(0, 5).map((execName) => (
                  <div
                    key={execName}
                    className="flex items-center justify-between gap-3 rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2.5 py-1.5"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 font-mono text-[8.5px] text-[var(--text-secondary)]">
                      <span className="live-dot h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--success)]" />
                      <span className="truncate">{execName}</span>
                    </span>
                    <span className="font-mono text-[7px] uppercase text-[var(--success)]">running</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      <Dialog
        open={Boolean(selectedGameForExecModal)}
        onOpenChange={(open) => {
          if (!open) setSelectedGameForExecModal(null);
        }}
        title={selectedGameForExecModal?.name ?? "Executables"}
        description={
          selectedGameForExecModal
            ? `Application ID ${selectedGameForExecModal.id}`
            : undefined
        }
        icon={selectedGameForExecModal ? <GameBadge name={selectedGameForExecModal.name} iconUrl={selectedGameForExecModal.iconUrl} appId={selectedGameForExecModal.id} size={28} /> : <Layers className="h-4 w-4" />}
        size="md"
        footer={
          <DialogActions
            primary={<Button onClick={() => setSelectedGameForExecModal(null)}>Close</Button>}
          />
        }
      >
        {selectedGameForExecModal && (
          <div className="space-y-3">
            <div className="flex items-start gap-2.5 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3 text-[10.5px] leading-5 text-[var(--text-secondary)]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-tertiary)]" />
              <span>
                Discord registers these executable targets for the game. Launching a matching process and window is
                sufficient for quest detection.
              </span>
            </div>

            <div className="space-y-1.5">
              {(selectedGameForExecModal.executables || []).map((executable, index) => {
                const isNative = executable.os === userPlatform;
                const isRunning =
                  activeExecNames.has(executable.name) || activeExecNames.has(cleanExecName(executable.name));
                return (
                  <div
                    key={`${executable.name}-${index}`}
                    className="flex items-center gap-3 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[8.5px] uppercase text-[var(--text-tertiary)]">
                          {executable.os}
                        </span>
                        {isNative && (
                          <span className="font-mono text-[8.5px] uppercase text-[var(--success)]">Native</span>
                        )}
                        {executable.is_launcher && (
                          <span className="font-mono text-[8.5px] text-[var(--text-tertiary)]">Launcher</span>
                        )}
                      </div>
                      <div className="mt-1 truncate font-mono text-[10.5px] text-[var(--text-secondary)] select-text">
                        {executable.name}
                      </div>
                    </div>
                    <Button
                      compact
                      variant={isRunning ? "ghost" : "primary"}
                      disabled={isRunning}
                      onClick={() => {
                        void onLaunchGame(selectedGameForExecModal, executable.name);
                        setSelectedGameForExecModal(null);
                      }}
                    >
                      {isRunning ? "Running" : "Launch"}
                    </Button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Dialog>

      <Dialog
        open={addDialogOpen}
        onOpenChange={setAddDialogOpen}
        title="Add custom game"
        description="Create a local catalog entry for a game missing from the Discord directory."
        icon={<Plus className="h-4 w-4" />}
        size="sm"
        footer={
          <DialogActions
            secondary={
              <Button variant="ghost" onClick={() => setAddDialogOpen(false)}>
                Cancel
              </Button>
            }
            primary={
              <Button variant="primary" type="submit" form="custom-game-form">
                Add game
              </Button>
            }
          />
        }
      >
        <form id="custom-game-form" onSubmit={handleCustomSubmit} className="space-y-4">
          <Field label="Game name" required>
            <Input
              required
              initialFocus
              value={customName}
              onChange={(event) => setCustomName(event.target.value)}
              placeholder="Destiny 2"
            />
          </Field>
          <Field label="Discord application ID" required hint="Numeric snowflake">
            <Input
              required
              value={customId}
              onChange={(event) => setCustomId(event.target.value)}
              placeholder="432980957394370572"
              className="font-mono"
            />
          </Field>
          <Field label="Executable" hint="Optional">
            <Input
              value={customExec}
              onChange={(event) => setCustomExec(event.target.value)}
              placeholder="destiny2.exe"
              className="font-mono"
            />
          </Field>
        </form>
      </Dialog>
    </div>
  );
};
