import React, { memo, useDeferredValue, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Check,
  ChevronDown,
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
  Square,
  Terminal,
  X,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { ActiveGameRecord, GameConflict, GameEntry, IpcFallbackRecord } from "../types";
import {
  displayExecName,
  nativeExecutables,
  normalizePlatform,
  osSupport,
  resolveLaunch,
  validExecutables,
} from "../lib/executables";
import { GameBadge } from "./GameBadge";
import { Button } from "./ui/Button";
import { Dialog, DialogActions } from "./ui/Dialog";
import { Field, Input } from "./ui/Input";
import { IconButton } from "./ui/IconButton";
import { SearchInput } from "./ui/SearchInput";
import { SegmentedControl } from "./ui/SegmentedControl";

export interface QueueState {
  total: number;
  index: number;
  currentName: string;
  phase: "running" | "resting";
}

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
  activeRecords?: ActiveGameRecord[];
  onStartQueue: (games: GameEntry[]) => void;
  onStopQueue: () => void;
  onStartIpcFallback: (game: GameEntry) => Promise<void>;
  onStopIpcFallback: () => Promise<void>;
  forceParallel: boolean;
  activeIpcFallback: IpcFallbackRecord | null;
  queue: QueueState | null;
  catalogLoaded?: boolean;
  onRequestFullCatalog?: () => Promise<void> | void;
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

function cleanExecName(raw: string): string {
  return displayExecName(raw);
}

function formatSessionTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const seconds = Math.max(0, totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function gameAccent(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) % 360;
  return `hsla(${hash}, 30%, 48%, 0.38)`;
}

const QuestOrb: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={className}>
    <path d="M8 1.4 14 4.8v6.4L8 14.6 2 11.2V4.8L8 1.4Z" stroke="currentColor" strokeWidth="1" />
    <path d="M8 4.4 11.3 6.3v3.4L8 11.6 4.7 9.7V6.3L8 4.4Z" stroke="currentColor" strokeWidth="0.8" />
    <circle cx="8" cy="8" r="1" fill="currentColor" />
  </svg>
);

const SessionRing: React.FC<{ progress: number }> = ({ progress }) => {
  const circumference = 2 * Math.PI * 6;
  const offset = circumference - (Math.min(100, Math.max(0, progress)) / 100) * circumference;
  return (
    <svg viewBox="0 0 16 16" className="h-4 w-4 -rotate-90" aria-hidden="true">
      <circle cx="8" cy="8" r="6" fill="none" stroke="var(--border-strong)" strokeWidth="1.4" />
      <circle
        cx="8"
        cy="8"
        r="6"
        fill="none"
        stroke="var(--success)"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        className="transition-[stroke-dashoffset] duration-500"
      />
    </svg>
  );
};

/** Leaf timer: a 1s tick only re-renders this badge, never the catalog grid. */
const SessionTimer = memo(({ startedAt }: { startedAt: number }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const elapsed = Math.max(0, Math.floor(now / 1000) - startedAt);
  const remaining = Math.max(0, 900 - elapsed);
  const progress = Math.min(100, Math.round((elapsed / 900) * 100));

  return (
    <div className="mb-2 flex items-center justify-between gap-2 rounded-[calc(var(--control-radius)-1px)] border border-[color-mix(in_srgb,var(--success)_28%,var(--border-subtle))] bg-[color-mix(in_srgb,var(--success)_5%,var(--surface-sunken))] px-2 py-1.5">
      <span className="flex items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.05em] text-[var(--success)]">
        <SessionRing progress={progress} />
        {formatSessionTime(remaining)} / 15:00
      </span>
      <span className="font-mono text-[8.5px] tabular-nums text-[var(--text-tertiary)]">
        {progress}%
      </span>
    </div>
  );
});
SessionTimer.displayName = "SessionTimer";

/** Bottom hairline progress, isolated so its tick cannot re-render the card. */
const SessionProgressBar = memo(({ startedAt }: { startedAt: number }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const elapsed = Math.max(0, Math.floor(now / 1000) - startedAt);
  const progress = Math.min(100, Math.round((elapsed / 900) * 100));

  return (
    <span className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden rounded-b-[var(--control-radius)] bg-[var(--surface-active)]">
      <span
        className="block h-full w-full origin-left bg-[var(--success)] transition-transform duration-700"
        style={{ transform: `scaleX(${progress / 100})` }}
      />
    </span>
  );
});
SessionProgressBar.displayName = "SessionProgressBar";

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
  activeRecords = [],
  onStartQueue,
  onStopQueue,
  onStartIpcFallback,
  onStopIpcFallback,
  forceParallel,
  activeIpcFallback,
  queue,
  catalogLoaded = true,
  onRequestFullCatalog,
}) => {
  const userPlatform = normalizePlatform(currentOs);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFilter, setSelectedFilter] = useState<CatalogFilter>("active");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 24;
  const [selectedExecs, setSelectedExecs] = useState<Record<string, string>>({});
  const [manualModes, setManualModes] = useState<Record<string, "native" | "ipc">>({});
  const [execPickerGameId, setExecPickerGameId] = useState<string | null>(null);
  const [conflictExpanded, setConflictExpanded] = useState(false);
  const [dismissedConflictKey, setDismissedConflictKey] = useState("");
  const conflictKey = conflicts.map((conflict) => conflict.game_name).join("|");
  const showConflictWarning = conflicts.length > 0 && dismissedConflictKey !== conflictKey;

  // Pull the full registry only when the user leaves the curated/live views or starts searching.
  useEffect(() => {
    if (catalogLoaded || !onRequestFullCatalog) return;
    const needsFullCatalog =
      searchQuery.trim().length > 0 ||
      selectedFilter === "all" ||
      selectedFilter === "darwin" ||
      selectedFilter === "win32" ||
      selectedFilter === "linux";
    if (needsFullCatalog) void onRequestFullCatalog();
  }, [catalogLoaded, onRequestFullCatalog, searchQuery, selectedFilter]);

  useEffect(() => {
    if (!execPickerGameId) return;
    const closePicker = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const picker = target.closest<HTMLElement>("[data-exec-picker]");
      if (!picker || picker.dataset.execPicker !== execPickerGameId) {
        setExecPickerGameId(null);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExecPickerGameId(null);
    };
    document.addEventListener("pointerdown", closePicker);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closePicker);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [execPickerGameId]);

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

  // Defer the expensive 10k-entry filter so keystrokes never block the main thread.
  const deferredQuery = useDeferredValue(searchQuery);

  const filteredGames = useMemo(() => {
    const query = deferredQuery.toLowerCase().trim();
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
  }, [games, deferredQuery, selectedFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredGames.length / pageSize));
  const validPage = Math.min(currentPage, totalPages);
  const startIndex = (validPage - 1) * pageSize;
  const pageGames = filteredGames.slice(startIndex, startIndex + pageSize);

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

  const handleStartAllActive = () => {
    onStartQueue(activeQuestGames);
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
            {forceParallel
              ? "Parallel mode launches every native quest at once (advanced testing)."
              : "Sequential queue runs one quest at a time — 15:30 each, then the next automatically."}
          </p>
        </div>
        {queue ? (
          <Button
            variant="danger"
            icon={<Square className="h-3.5 w-3.5 fill-current" />}
            onClick={onStopQueue}
          >
            Stop queue
          </Button>
        ) : (
          <Button
            variant="primary"
            icon={<Play className="h-3.5 w-3.5 fill-current" />}
            disabled={activeQuestGames.length === 0}
            onClick={handleStartAllActive}
          >
            {forceParallel
              ? `Start all (${activeQuestGames.length})`
              : `Start queue (${activeQuestGames.length})`}
          </Button>
        )}
      </header>

      {queue && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2">
          <span className="flex min-w-0 items-center gap-2 font-mono text-[10px] text-[var(--text-secondary)]">
            <span className="live-dot h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--success)]" />
            <span className="shrink-0 uppercase tracking-[0.08em]">
              {forceParallel ? "Parallel" : "Sequential"} · {queue.index + 1}/{queue.total}
            </span>
            <span className="truncate text-[var(--text-tertiary)]">{queue.currentName}</span>
          </span>
          <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
            {queue.phase === "resting" ? "waiting for next" : "running 15:30"}
          </span>
        </div>
      )}

      {showConflictWarning && (
        <div className="relative" data-conflict-pill>
          <div
            className="conflict-pill flex min-w-0 items-center gap-2.5 rounded-[var(--control-radius)] border px-3 py-1.5"
            role="status"
            aria-live="polite"
          >
            <span className="flex min-w-0 flex-1 items-center gap-2 text-[10.5px] text-[var(--text-secondary)]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
              <span className="truncate">
                <span className="font-medium text-[var(--text-primary)]">{conflicts[0].game_name}</span>
                {conflicts.length > 1 && (
                  <span className="text-[var(--text-tertiary)]"> (+{conflicts.length - 1} more)</span>
                )}{" "}
                may take priority while running.
              </span>
            </span>
            <button
              type="button"
              aria-expanded={conflictExpanded}
              onClick={() => setConflictExpanded((value) => !value)}
              className="conflict-pill-action"
            >
              Inspect
              <ChevronDown
                className={`h-3 w-3 transition-transform ${conflictExpanded ? "rotate-180" : ""}`}
              />
            </button>
            <IconButton
              label="Dismiss game warning"
              onClick={() => {
                setConflictExpanded(false);
                setDismissedConflictKey(conflictKey);
              }}
              className="h-6 w-6 shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </IconButton>
          </div>
          {conflictExpanded && (
            <div className="conflict-popover absolute left-0 right-0 top-[calc(100%+6px)] z-30 rounded-[var(--control-radius)] border border-[var(--border-strong)] bg-[var(--surface-raised)] p-3 shadow-[0_18px_45px_rgba(0,0,0,0.35)]">
              <div className="section-label">Competing processes</div>
              <div className="mt-2 space-y-1.5">
                {conflicts.map((conflict) => (
                  <div
                    key={`${conflict.game_name}-${conflict.executable}`}
                    className="flex items-center justify-between gap-3 rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2.5 py-1.5"
                  >
                    <span className="min-w-0 truncate text-[10px] text-[var(--text-primary)]">
                      {conflict.game_name}
                    </span>
                    <span className="shrink-0 truncate font-mono text-[8.5px] text-[var(--text-tertiary)]">
                      {conflict.executable}
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[9.5px] leading-5 text-[var(--text-tertiary)]">
                These are verified game install paths, not system or sandbox processes. Close or unfocus the game if
                Discord stops counting quest time.
              </p>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <SearchInput
          value={searchQuery}
          onChange={handleSearchChange}
          placeholder="Search quests, titles, or App ID..."
          wrapperClassName="min-w-[260px] flex-1"
          inputClassName="font-mono"
          ariaLabel="Search games"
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
            const selectedExec = selectedExecs[game.id];
            const nativeOptions = nativeExecutables(game, userPlatform);
            const nativeStrategy = resolveLaunch(game, userPlatform, selectedExec);
            const manualIpc = manualModes[game.id] === "ipc" && nativeStrategy.kind === "native";
            const strategy = manualIpc
              ? ({ kind: "ipc-fallback", reason: "manual" } as const)
              : nativeStrategy;
            const support = manualIpc
              ? {
                  label: "IPC fallback",
                  tone: "fallback" as const,
                  detail: "Direct Discord IPC · manual mode",
                  strategy,
                }
              : osSupport(game, userPlatform);
            const totalCount = validExecutables(game).length;
            const isIpcFallback = strategy.kind === "ipc-fallback";
            const targetExec = strategy.kind === "native" ? strategy.execName : "";
            const displayExec = strategy.kind === "native" ? displayExecName(strategy.execName) : "Direct Discord IPC";
            const selectedExecName =
              nativeStrategy.kind === "native" ? nativeStrategy.execName : nativeOptions[0]?.name;
            const isIpcActive = Boolean(activeIpcFallback && activeIpcFallback.app_id === game.id);
            const isCurrentlyActive = isIpcFallback
              ? isIpcActive
              : activeExecNames.has(targetExec) || activeExecNames.has(displayExec);
            const isQuest = game.isLiveQuest || ACTIVE_QUEST_IDS.includes(game.id);
            const activeRecord = activeRecords.find(
              (record) =>
                record.exec_name === targetExec ||
                displayExecName(record.exec_name) === displayExec ||
                record.game_name === game.name
            );
            const sessionStartedAt = isIpcFallback
              ? isIpcActive
                ? activeIpcFallback?.started_at
                : undefined
              : activeRecord?.launched_at;
            const pickerOpen = execPickerGameId === game.id;

            return (
              <article
                key={game.id}
                style={{ animationDelay: `${Math.min(index, 8) * 22}ms` }}
                data-spotlight
                className={`catalog-card quest-card relative flex min-w-0 flex-col justify-between rounded-[var(--control-radius)] border p-3 ${
                  pickerOpen ? "z-20" : ""
                } ${
                  isCurrentlyActive
                    ? "is-running border-[color-mix(in_srgb,var(--success)_45%,var(--border-subtle))] bg-[color-mix(in_srgb,var(--success)_6%,var(--surface-raised))]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-raised)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <div className="relative shrink-0">
                    <span
                      className="pointer-events-none absolute -inset-1.5 rounded-full blur-md"
                      style={{ background: gameAccent(game.name) }}
                      aria-hidden="true"
                    />
                    <GameBadge
                      name={game.name}
                      iconUrl={game.iconUrl}
                      appId={game.id}
                      size={40}
                      className="relative"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="truncate text-[12px] font-semibold leading-tight text-[var(--text-primary)]">
                        {game.name}
                      </h2>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-1.5 py-0.5 font-mono text-[8.5px] uppercase text-[var(--text-secondary)]">
                        <QuestOrb className="h-2.5 w-2.5 text-[var(--text-tertiary)]" />
                        {game.questReward || (isQuest ? "700 Orbs" : game.isPopular ? "15 min" : "Catalog")}
                      </span>
                    </div>
                    <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5 text-[9.5px] text-[var(--text-tertiary)]">
                      <span className="max-w-[45%] truncate rounded border border-[var(--border-subtle)] px-1.5 py-0.5">
                        {game.category || "Game"}
                      </span>
                      <span className="truncate font-mono">ID {game.id}</span>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[8.5px] uppercase ${
                          support.tone === "native"
                            ? "border-[color-mix(in_srgb,var(--success)_45%,var(--border-subtle))] text-[var(--success)]"
                            : support.tone === "fallback"
                              ? "border-[color-mix(in_srgb,var(--warning)_45%,var(--border-subtle))] text-[var(--warning)]"
                              : "border-[var(--border-subtle)] text-[var(--text-tertiary)]"
                        }`}
                      >
                        <span
                          className={`h-1 w-1 shrink-0 rounded-full ${
                            support.tone === "native"
                              ? "bg-[var(--success)]"
                              : support.tone === "fallback"
                                ? "bg-[var(--warning)]"
                                : "bg-[var(--text-tertiary)]"
                          }`}
                        />
                        {support.label}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="relative my-2.5" data-exec-picker={game.id}>
                  <button
                    type="button"
                    aria-expanded={pickerOpen}
                    aria-haspopup="listbox"
                    onClick={() => setExecPickerGameId(pickerOpen ? null : game.id)}
                    className="flex w-full min-w-0 items-center justify-between gap-2 rounded-[calc(var(--control-radius)-1px)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-1.5 text-left transition-colors hover:border-[var(--border-strong)]"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 font-mono text-[10px] text-[var(--text-secondary)]">
                      {isIpcFallback ? (
                        <Radio className="h-3 w-3 shrink-0 text-[var(--warning)]" />
                      ) : (
                        <Terminal className="h-3 w-3 shrink-0 text-[var(--text-tertiary)]" />
                      )}
                      <span className="truncate select-text" title={targetExec || support.detail}>
                        {displayExec}
                      </span>
                    </span>
                    <ChevronDown
                      className={`h-3 w-3 shrink-0 text-[var(--text-tertiary)] transition-transform ${
                        pickerOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {pickerOpen && (
                    <div
                      role="listbox"
                      aria-label={`Launch target for ${game.name}`}
                      className="quest-exec-popover absolute left-0 right-0 top-[calc(100%+4px)] z-30 max-h-64 overflow-y-auto rounded-[var(--control-radius)] border border-[var(--border-strong)] bg-[var(--surface-raised)] p-1.5 shadow-[0_18px_45px_rgba(0,0,0,0.38)]"
                    >
                      {nativeOptions.length > 0 && (
                        <div className="px-1.5 pb-1 pt-1 font-mono text-[7.5px] uppercase tracking-[0.09em] text-[var(--text-tertiary)]">
                          Discord manifest
                        </div>
                      )}
                      {nativeOptions.map((executable) => {
                        const active = !manualIpc && executable.name === selectedExecName;
                        return (
                          <button
                            key={executable.name}
                            type="button"
                            role="option"
                            aria-selected={active}
                            onClick={() => {
                              setSelectedExecs((previous) => ({ ...previous, [game.id]: executable.name }));
                              setManualModes((previous) => ({ ...previous, [game.id]: "native" }));
                              setExecPickerGameId(null);
                            }}
                            className={`flex w-full items-center gap-2 rounded px-1.5 py-1.5 text-left font-mono text-[9px] transition-colors hover:bg-[var(--surface-hover)] ${
                              active ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
                            }`}
                          >
                            <span className="min-w-0 flex-1 truncate" title={executable.name}>
                              {executable.name}
                            </span>
                            <span className="shrink-0 font-mono text-[7.5px] uppercase text-[var(--text-tertiary)]">
                              {executable.is_launcher ? "Launcher" : "Native"}
                            </span>
                            {active && <Check className="h-3 w-3 shrink-0 text-[var(--success)]" />}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        role="option"
                        aria-selected={manualIpc || nativeStrategy.kind === "ipc-fallback"}
                        onClick={() => {
                          setManualModes((previous) => ({ ...previous, [game.id]: "ipc" }));
                          setExecPickerGameId(null);
                        }}
                        className={`flex w-full items-center gap-2 rounded px-1.5 py-1.5 text-left font-mono text-[9px] transition-colors hover:bg-[var(--surface-hover)] ${
                          manualIpc || nativeStrategy.kind === "ipc-fallback"
                            ? "text-[var(--warning)]"
                            : "text-[var(--text-secondary)]"
                        }`}
                      >
                        <Radio className="h-3 w-3 shrink-0" />
                        <span className="min-w-0 flex-1 truncate">Direct Discord IPC</span>
                        {(manualIpc || nativeStrategy.kind === "ipc-fallback") && (
                          <Check className="h-3 w-3 shrink-0" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedGameForExecModal(game);
                          setExecPickerGameId(null);
                        }}
                        className="mt-1 flex w-full items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-1.5 pb-1 pt-2 text-left font-mono text-[8.5px] text-[var(--text-tertiary)] transition-colors hover:text-[var(--text-primary)]"
                      >
                        Inspect all {totalCount} executables
                        <Layers className="h-3 w-3 shrink-0" />
                      </button>
                    </div>
                  )}
                </div>

                {sessionStartedAt && <SessionTimer startedAt={sessionStartedAt} />}

                <div className="flex items-center gap-1.5">
                  {isIpcFallback ? (
                    <Button
                      compact
                      variant={isIpcActive ? "danger" : "secondary"}
                      className="flex-1"
                      icon={
                        isIpcActive ? (
                          <Square className="h-3 w-3 fill-current" />
                        ) : (
                          <Radio className="h-3 w-3" />
                        )
                      }
                      onClick={() => {
                        void (isIpcActive ? onStopIpcFallback() : onStartIpcFallback(game));
                      }}
                    >
                      {isIpcActive ? "Stop IPC" : "Start via IPC"}
                    </Button>
                  ) : (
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
                  )}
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

                {sessionStartedAt && <SessionProgressBar startedAt={sessionStartedAt} />}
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
                const canIpcFallback =
                  !isNative && executable.os === "win32" && userPlatform !== "win32";
                const ipcActive =
                  canIpcFallback && activeIpcFallback?.app_id === selectedGameForExecModal.id;
                const isRunning = isNative
                  ? activeExecNames.has(executable.name) || activeExecNames.has(cleanExecName(executable.name))
                  : ipcActive;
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
                        {isNative ? (
                          <span className="font-mono text-[8.5px] uppercase text-[var(--success)]">Native</span>
                        ) : canIpcFallback ? (
                          <span className="font-mono text-[8.5px] uppercase text-[var(--warning)]">
                            IPC fallback
                          </span>
                        ) : null}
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
                      variant={isRunning ? "ghost" : isNative ? "primary" : "secondary"}
                      disabled={isRunning}
                      onClick={() => {
                        if (isNative) {
                          void onLaunchGame(selectedGameForExecModal, executable.name);
                        } else {
                          void onStartIpcFallback(selectedGameForExecModal);
                        }
                        setSelectedGameForExecModal(null);
                      }}
                    >
                      {isRunning ? "Running" : isNative ? "Launch" : "Launch via IPC"}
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
