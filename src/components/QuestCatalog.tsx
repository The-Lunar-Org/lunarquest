import React, { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Activity,
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Database,
  Film,
  Info,
  Layers,
  MessageSquarePlus,
  MonitorSmartphone,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Sparkles,
  Square,
  Terminal,
  X,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { ActiveGameRecord, GameConflict, GameEntry, InstalledGameCandidate, IpcFallbackRecord } from "../types";
import {
  displayExecName,
  nativeExecutables,
  normalizePlatform,
  osSupport,
  resolveLaunch,
  validExecutables,
} from "../lib/executables";
import { durationFor, formatDuration, gameKey } from "../lib/games";
import {
  formatQuestEnd,
  isQuestExpired,
  isVideoQuest,
  normalizeQuestTitle,
  questSourceLabel,
  questTaskTypeLabel,
} from "../lib/activeQuests";
import { toErrorMessage } from "../lib/errors";
import { GameBadge } from "./GameBadge";
import { Button } from "./ui/Button";
import { Dialog, DialogActions } from "./ui/Dialog";
import { Field, Input, Select } from "./ui/Input";
import { IconButton } from "./ui/IconButton";
import { Popover } from "./ui/Popover";
import { SearchInput } from "./ui/SearchInput";
import { SegmentedControl } from "./ui/SegmentedControl";

export interface QueueState {
  total: number;
  index: number;
  currentName: string;
  phase: "running" | "resting";
  cooldownSeconds?: number;
}

interface QuestCatalogProps {
  games: GameEntry[];
  activeQuests: GameEntry[];
  onRefreshActiveQuests: () => void;
  isRefreshingActive: boolean;
  onOpenVideoQuests: () => void;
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
  onSkipCooldown?: () => void;
  onStartIpcFallback: (game: GameEntry) => Promise<void>;
  onStopIpcFallback: () => Promise<void>;
  forceParallel: boolean;
  activeIpcFallback: IpcFallbackRecord | null;
  queue: QueueState | null;
  catalogLoaded?: boolean;
  catalogTotal?: number | null;
  onRequestFullCatalog?: () => Promise<void> | void;
  pinnedGameIds?: Set<string>;
  onTogglePin?: (game: GameEntry) => void;
  questDurationSeconds?: number;
  /** Wrapper-client guidance shown after a native quest starts on an arRPC-only setup. */
  compatibilityNotice?: {
    tone: "info" | "warning";
    title: string;
    detail: string;
  } | null;
  onDismissCompatibility?: () => void;
}

type CatalogFilter = "live" | "active" | "all" | "popular" | "darwin" | "win32" | "linux";

const AUTO_PLAYABLE_STORAGE_KEY = "lunarquest_autoplayable_only_v1";
const VIDEO_ONLY_STORAGE_KEY = "lunarquest_video_only_v1";

/** In-app Discord Activities (mini-games) are never surfaced by the desktop play engine. */
function isInAppActivity(game: GameEntry): boolean {
  const taskType = (game.taskType ?? "").toLowerCase();
  if (taskType === "activity" || taskType === "in-app" || taskType === "inapp") return true;
  if (taskType === "desktop" || taskType === "video") return false;
  return (game.executables?.length ?? 0) === 0;
}

function loadStoredFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

function formatSessionTime(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const seconds = Math.max(0, totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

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
const SessionTimer = memo(({ startedAt, durationSeconds }: { startedAt: number; durationSeconds: number }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const elapsed = Math.max(0, Math.floor(now / 1000) - startedAt);
  const total = Math.max(0, durationSeconds);
  const remaining = total > 0 ? Math.max(0, total - elapsed) : 0;
  const progress = total > 0 ? Math.min(100, Math.round((elapsed / total) * 100)) : 0;

  return (
    <div className="mb-2.5 flex items-center justify-between gap-2 rounded-[calc(var(--control-radius)-1px)] border border-[color-mix(in_srgb,var(--success)_28%,var(--border-subtle))] bg-[color-mix(in_srgb,var(--success)_5%,var(--surface-sunken))] px-2 py-1.5">
      <span className="flex items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.05em] text-[var(--text-primary)]">
        <SessionRing progress={progress} />
        {total > 0
          ? `${formatSessionTime(remaining)} left / ${formatSessionTime(total)}`
          : `${formatSessionTime(elapsed)} / continuous`}
      </span>
      <span className="font-mono text-[8.5px] tabular-nums text-[var(--text-tertiary)]">
        {total > 0 ? `${progress}%` : "manual"}
      </span>
    </div>
  );
});
SessionTimer.displayName = "SessionTimer";

/** Bottom hairline progress, isolated so its tick cannot re-render the card. */
const SessionProgressBar = memo(({ startedAt, durationSeconds }: { startedAt: number; durationSeconds: number }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const elapsed = Math.max(0, Math.floor(now / 1000) - startedAt);
  const total = Math.max(0, durationSeconds);
  const progress = total > 0 ? Math.min(100, Math.round((elapsed / total) * 100)) : 0;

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

/** Monochrome architectural badge: [ GAMEPLAY ] / [ VIDEO ] / [ NATIVE ] / [ IPC ]. */
const TagBadge: React.FC<{ children: React.ReactNode; tone?: "default" | "live" | "fallback" }> = ({
  children,
  tone = "default",
}) => (
  <span
    className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 font-mono text-[7.5px] font-medium uppercase tracking-[0.08em] ${
      tone === "live"
        ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--text-inverted)]"
        : tone === "fallback"
          ? "border-[color-mix(in_srgb,var(--text-primary)_32%,var(--border-subtle))] text-[var(--text-primary)]"
          : "border-[var(--border-subtle)] text-[var(--text-tertiary)]"
    }`}
  >
    {children}
  </span>
);

export const QuestCatalog: React.FC<QuestCatalogProps> = ({
  games,
  activeQuests,
  onRefreshActiveQuests,
  isRefreshingActive,
  onOpenVideoQuests,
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
  onSkipCooldown,
  onStartIpcFallback,
  onStopIpcFallback,
  forceParallel,
  activeIpcFallback,
  queue,
  catalogLoaded = true,
  catalogTotal,
  onRequestFullCatalog,
  pinnedGameIds,
  onTogglePin,
  questDurationSeconds = 17 * 60 + 30,
  compatibilityNotice = null,
  onDismissCompatibility,
}) => {
  const userPlatform = normalizePlatform(currentOs);
  const [searchQuery, setSearchQuery] = useState("");
  const [autoPlayableOnly, setAutoPlayableOnly] = useState<boolean>(() =>
    loadStoredFlag(AUTO_PLAYABLE_STORAGE_KEY)
  );
  const [videoOnly, setVideoOnly] = useState<boolean>(() => loadStoredFlag(VIDEO_ONLY_STORAGE_KEY));
  const [selectedFilter, setSelectedFilter] = useState<CatalogFilter>(() =>
    (pinnedGameIds?.size ?? 0) > 0 ? "active" : "live"
  );
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 24;
  const [selectedExecs, setSelectedExecs] = useState<Record<string, string>>({});
  const [manualModes, setManualModes] = useState<Record<string, "native" | "ipc">>({});
  const [pickerGameId, setPickerGameId] = useState<string | null>(null);
  const pickerAnchorRef = useRef<HTMLElement | null>(null);
  const conflictAnchorRef = useRef<HTMLDivElement>(null);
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

  const [internalAddGameOpen, setInternalAddGameOpen] = useState(false);
  const addDialogOpen = addGameOpen ?? internalAddGameOpen;
  const setAddDialogOpen = (open: boolean) => {
    setInternalAddGameOpen(open);
    onAddGameOpenChange?.(open);
  };

  const [customName, setCustomName] = useState("");
  const [customId, setCustomId] = useState("");
  const [customExec, setCustomExec] = useState("");
  const [customDuration, setCustomDuration] = useState("default");
  const [scanState, setScanState] = useState<"idle" | "scanning" | "ready" | "error">("idle");
  const [scanCandidates, setScanCandidates] = useState<InstalledGameCandidate[]>([]);
  const [scanError, setScanError] = useState("");
  const [selectedGameForExecModal, setSelectedGameForExecModal] = useState<GameEntry | null>(null);

  const pinnedGames = useMemo(() => {
    const byKey = new Map(games.map((game) => [gameKey(game), game]));
    const seen = new Set<string>();
    const result: GameEntry[] = [];
    for (const key of pinnedGameIds ?? []) {
      const game = byKey.get(key);
      if (!game) continue;
      const resolvedKey = gameKey(game);
      if (seen.has(resolvedKey)) continue;
      seen.add(resolvedKey);
      result.push(game);
    }
    return result;
  }, [games, pinnedGameIds]);

  const liveQuests = useMemo(
    () => activeQuests.filter((game) => !isQuestExpired(game.endsAt)),
    [activeQuests]
  );
  const liveKeySet = useMemo(() => new Set(liveQuests.map(gameKey)), [liveQuests]);
  const queueableLive = useMemo(() => liveQuests.filter((game) => !isVideoQuest(game)), [liveQuests]);
  const isLiveView = selectedFilter === "live";
  const queueTargets = isLiveView ? queueableLive : pinnedGames;

  const gamesById = useMemo(() => {
    const map = new Map<string, GameEntry>();
    for (const g of games) {
      if (g.id) map.set(g.id, g);
    }
    return map;
  }, [games]);

  const liveGameSummary = useMemo(() => {
    const unique = Array.from(
      new Set(liveQuests.map((g) => normalizeQuestTitle(g, gamesById).title))
    );
    if (unique.length === 0) return "No live campaigns";
    return unique.slice(0, 4).join(" / ") + (unique.length > 4 ? ` / +${unique.length - 4}` : "");
  }, [liveQuests, gamesById]);

  const pinnedGameSummary = useMemo(() => {
    const unique = Array.from(
      new Set(pinnedGames.map((g) => normalizeQuestTitle(g, gamesById).title))
    );
    if (unique.length === 0) return "Local quest queue";
    return unique.slice(0, 4).join(" / ") + (unique.length > 4 ? ` / +${unique.length - 4}` : "");
  }, [pinnedGames, gamesById]);

  // Any card with a live runner session is pinned to the top and survives every filter, so an
  // active quest can never vanish into "No matching games".
  const runningKeySet = useMemo(() => {
    const keys = new Set<string>();
    for (const game of games) {
      const ipcRunning = Boolean(activeIpcFallback && activeIpcFallback.app_id === game.id);
      const recordRunning = activeRecords.some(
        (record) =>
          String(record.app_id) === game.id ||
          record.game_name === game.name ||
          game.executables.some(
            (executable) =>
              executable.name === record.exec_name ||
              displayExecName(executable.name) === displayExecName(record.exec_name)
          )
      );
      if (ipcRunning || recordRunning) keys.add(gameKey(game));
    }
    return keys;
  }, [activeIpcFallback, activeRecords, games]);

  // Defer the expensive 10k-entry filter so keystrokes never block the main thread.
  const deferredQuery = useDeferredValue(searchQuery);

  const filteredGames = useMemo(() => {
    const query = deferredQuery.toLowerCase().trim();
    const seen = new Set<string>();
    const result = games.filter((game) => {
      const key = gameKey(game);
      if (seen.has(key)) return false;

      const matchesSearch =
        !query ||
        game.name.toLowerCase().includes(query) ||
        game.id.includes(query) ||
        (game.category && game.category.toLowerCase().includes(query)) ||
        (game.aliases && game.aliases.some((alias) => alias.toLowerCase().includes(query))) ||
        (game.executables && game.executables.some((executable) => executable.name.toLowerCase().includes(query)));

      if (!matchesSearch) return false;

      const isRunning = runningKeySet.has(key);

      // Optional one-click clean-up: hide manual Discord Activity mini-games.
      if (autoPlayableOnly && !isRunning && isInAppActivity(game)) return false;
      // Video-only toggle surfaces stream/watch quests.
      if (videoOnly && !isRunning && !isVideoQuest(game)) return false;

      let matchesFilter = true;
      if (!isRunning) {
        if (selectedFilter === "live") {
          matchesFilter = liveKeySet.has(key) && !isQuestExpired(game.endsAt);
        } else if (selectedFilter === "active") {
          matchesFilter = Boolean(pinnedGameIds?.has(key));
        } else if (selectedFilter === "popular") {
          matchesFilter = Boolean(game.isPopular);
        } else if (selectedFilter === "darwin") {
          matchesFilter = game.executables.some((executable) => executable.os === "darwin");
        } else if (selectedFilter === "win32") {
          matchesFilter = game.executables.some((executable) => executable.os === "win32");
        } else if (selectedFilter === "linux") {
          matchesFilter = game.executables.some((executable) => executable.os === "linux");
        }
      }

      if (matchesFilter) {
        seen.add(key);
        return true;
      }
      return false;
    });

    result.sort((a, b) => {
      const aRunning = runningKeySet.has(gameKey(a));
      const bRunning = runningKeySet.has(gameKey(b));
      if (aRunning !== bRunning) return aRunning ? -1 : 1;

      if (query) {
        const aQuest = Boolean(pinnedGameIds?.has(gameKey(a)));
        const bQuest = Boolean(pinnedGameIds?.has(gameKey(b)));
        if (aQuest && !bQuest) return -1;
        if (!aQuest && bQuest) return 1;
        if (a.isPopular && !b.isPopular) return -1;
        if (!a.isPopular && b.isPopular) return 1;
        const aExact = a.name.toLowerCase() === query;
        const bExact = b.name.toLowerCase() === query;
        if (aExact && !bExact) return -1;
        if (!aExact && bExact) return 1;
      }
      return 0;
    });

    return result;
  }, [games, deferredQuery, selectedFilter, pinnedGameIds, liveKeySet, runningKeySet, autoPlayableOnly, videoOnly]);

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

  const toggleStoredFlag = (
    key: string,
    value: boolean,
    setter: (next: boolean) => void
  ) => {
    setter(value);
    setCurrentPage(1);
    try {
      localStorage.setItem(key, String(value));
    } catch {
      // Persistence is best-effort.
    }
  };

  const handleCustomSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!customName.trim()) return;

    const slug = customName
      .trim()
      .replace(/[^a-zA-Z0-9._-]+/g, "_")
      .replace(/^[._]+|[._]+$/g, "") || "game";
    const defaultExec =
      userPlatform === "darwin" ? `${customName.trim()}.app` : userPlatform === "win32" ? `${slug}.exe` : slug;
    const exec = customExec.trim() || defaultExec;
    const lowerExec = exec.toLowerCase();
    const execOs = lowerExec.endsWith(".app")
      ? "darwin"
      : lowerExec.endsWith(".exe")
        ? "win32"
        : userPlatform === "win32"
          ? "win32"
          : userPlatform === "darwin"
            ? "darwin"
            : "linux";
    const durationSeconds =
      customDuration === "default" ? undefined : Number(customDuration);
    const newGame: GameEntry = {
      id: customId.trim() || `custom:${slug.toLowerCase()}`,
      name: customName.trim(),
      category: "Custom Entry",
      questDurationSeconds: durationSeconds,
      questDurationMinutes: durationSeconds ? durationSeconds / 60 : undefined,
      isPopular: false,
      isCustom: true,
      executables: [{ name: exec, os: execOs, is_launcher: false }],
    };

    onAddCustomGame(newGame);
    setAddDialogOpen(false);
    setCustomName("");
    setCustomId("");
    setCustomExec("");
    setCustomDuration("default");
    setScanCandidates([]);
    setScanState("idle");
    setScanError("");
  };

  const handleScanInstalled = async () => {
    setScanState("scanning");
    setScanError("");
    try {
      const candidates = await invoke<InstalledGameCandidate[]>("scan_installed_games");
      setScanCandidates(candidates);
      setScanState("ready");
      if (candidates.length === 0) {
        setScanError("No installed applications were found. Enter a path manually.");
      }
    } catch (error) {
      setScanState("error");
      setScanError(toErrorMessage(error));
    }
  };

  const handleStartAllActive = () => {
    onStartQueue(queueTargets);
  };

  const coverage = [
    { label: "macOS", count: games.filter((game) => game.executables.some((executable) => executable.os === "darwin")).length },
    { label: "Windows", count: games.filter((game) => game.executables.some((executable) => executable.os === "win32")).length },
    { label: "Linux", count: games.filter((game) => game.executables.some((executable) => executable.os === "linux")).length },
  ];
  const coverageMax = Math.max(1, ...coverage.map((entry) => entry.count));
  const activeExecs = Array.from(activeExecNames);
  const queuedGame = queue ? games.find((game) => game.name === queue.currentName) ?? null : null;
  const queueDurationLabel = formatDuration(durationFor(queuedGame, questDurationSeconds));

  const closePicker = () => {
    setPickerGameId(null);
    pickerAnchorRef.current = null;
  };

  const pickerGame = pickerGameId ? pageGames.find((game) => gameKey(game) === pickerGameId) ?? null : null;
  const pickerExplicitExec = pickerGame ? selectedExecs[pickerGame.id] : undefined;
  const pickerExplicitIpc = pickerGame ? manualModes[pickerGame.id] === "ipc" : false;

  return (
    <div className="flex flex-1 flex-col h-full overflow-hidden">
      <div className="shrink-0 flex flex-col gap-3 pb-3 border-b border-[var(--border-subtle)]">
        <header className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <span className="eyebrow">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                (isLiveView ? liveQuests.length : pinnedGames.length) > 0
                  ? "bg-[var(--success)]"
                  : "bg-[var(--text-tertiary)]"
              }`}
            />
            {isLiveView ? "Live Discord quests · zero token" : "Local quest queue"}
            <span className="eyebrow-rule" aria-hidden="true" />
            <span className="text-[var(--text-secondary)]">
              {catalogTotal ? `${catalogTotal.toLocaleString()} indexed` : "indexing…"}
            </span>
          </span>
          <h1 className="mt-2 max-w-3xl text-[20px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]">
            {isLiveView ? liveGameSummary : pinnedGameSummary}
          </h1>
          <p className="mt-1 max-w-2xl text-[11px] leading-5 text-[var(--text-secondary)]">
            {isLiveView
              ? "Live campaigns matched to verified executables. Nothing here reads, requests, or transmits your Discord token."
              : pinnedGames.length === 0
                ? "Pin any title to build a timeless local queue. Nothing here expires when the servers go away."
                : forceParallel
                  ? "Parallel mode launches every pinned quest at once (advanced testing)."
                  : "Sequential queue runs one pinned quest at a time — each for its own timer, then the next."}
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
            disabled={queueTargets.length === 0}
            onClick={handleStartAllActive}
          >
            {isLiveView
              ? `Queue all (${queueTargets.length})`
              : forceParallel
                ? `Start all (${queueTargets.length})`
                : `Start queue (${queueTargets.length})`}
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
          {queue.phase === "resting" && (queue.cooldownSeconds ?? 0) > 0 ? (
            <span className="flex shrink-0 items-center gap-2 font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
              <span>Safe transition cooldown: {queue.cooldownSeconds}s</span>
              {onSkipCooldown && (
                <button
                  type="button"
                  onClick={onSkipCooldown}
                  className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] px-2 py-0.5 text-[9px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  Skip wait
                </button>
              )}
            </span>
          ) : (
            <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
              {queue.phase === "resting" ? "waiting for next" : `running ${queueDurationLabel}`}
            </span>
          )}
        </div>
      )}

      {compatibilityNotice && (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-start gap-2.5 rounded-[var(--control-radius)] border px-3 py-2 ${
            compatibilityNotice.tone === "warning"
              ? "border-[color-mix(in_srgb,var(--warning)_45%,var(--border-subtle))] bg-[color-mix(in_srgb,var(--warning)_6%,var(--surface-raised))]"
              : "border-[var(--border-subtle)] bg-[var(--surface-sunken)]"
          }`}
        >
          {compatibilityNotice.tone === "warning" ? (
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
          ) : (
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" />
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[10.5px] font-medium text-[var(--text-primary)]">
              {compatibilityNotice.title}
            </div>
            <p className="mt-0.5 text-[10px] leading-5 text-[var(--text-secondary)]">
              {compatibilityNotice.detail}
            </p>
          </div>
          {onDismissCompatibility && (
            <IconButton label="Dismiss client compatibility note" onClick={onDismissCompatibility} className="h-6 w-6 shrink-0">
              <X className="h-3.5 w-3.5" />
            </IconButton>
          )}
        </div>
      )}

      {showConflictWarning && (
        <div className="relative" data-conflict-pill ref={conflictAnchorRef}>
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
              <ChevronRight
                className={`h-3 w-3 transition-transform ${conflictExpanded ? "rotate-90" : ""}`}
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
            <Popover
              anchor={conflictAnchorRef.current}
              open
              onClose={() => setConflictExpanded(false)}
              ariaLabel="Competing processes"
            >
              <div className="p-3">
                <div className="section-label">Competing processes</div>
                <div className="mt-2 space-y-1.5">
                  {conflicts.map((conflict) => (
                    <div
                      className="flex items-center justify-between gap-3 rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2.5 py-1.5"
                      key={`${conflict.game_name}-${conflict.executable}`}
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
            </Popover>
          )}
        </div>
      )}

      {isLiveView && (
        <div className="flex items-start gap-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2 text-[10px] leading-5 text-[var(--text-secondary)]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" aria-hidden="true" />
          <span>
            <strong className="font-medium text-[var(--text-primary)]">Step 1:</strong> Click{" "}
            <span className="font-mono text-[9.5px] text-[var(--text-primary)]">
              Play Now / Accept Quest → Desktop
            </span>{" "}
            in Discord. <span className="mx-1 text-[var(--border-strong)]" aria-hidden="true">·</span>
            <strong className="font-medium text-[var(--text-primary)]">Step 2:</strong> Click{" "}
            <span className="font-mono text-[9.5px] text-[var(--text-primary)]">Start quest</span> below.
          </span>
        </div>
      )}

      <div className="flex flex-col gap-2 xl:flex-row xl:items-center">
        <SearchInput
          value={searchQuery}
          onChange={handleSearchChange}
          placeholder="Search live quests, 25,296 titles, or App ID..."
          wrapperClassName="min-w-[260px] flex-1"
          inputClassName="font-mono"
          ariaLabel="Search games"
        />
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isRefreshingActive ? "animate-spin" : ""}`} />}
            disabled={isRefreshingActive}
            onClick={onRefreshActiveQuests}
          >
            {isRefreshingActive ? "Refreshing" : "Refresh"}
          </Button>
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
        <div className="flex flex-wrap items-center gap-2 overflow-x-auto pb-1">
          <SegmentedControl
            ariaLabel="Filter games"
            value={selectedFilter}
            onChange={handleFilterChange}
            options={[
              { value: "live", label: `Active (${liveQuests.length})` },
              { value: "active", label: `Queue (${pinnedGames.length})` },
              { value: "all", label: `All (${catalogTotal ? catalogTotal.toLocaleString() : "…"})` },
              { value: "popular", label: "Popular" },
              { value: "darwin", label: "macOS" },
              { value: "win32", label: "Windows" },
              { value: "linux", label: "Linux" },
            ]}
          />
          <button
            type="button"
            aria-pressed={autoPlayableOnly}
            onClick={() =>
              toggleStoredFlag(AUTO_PLAYABLE_STORAGE_KEY, !autoPlayableOnly, setAutoPlayableOnly)
            }
            title="Hide in-app Discord Activity mini-games; show only quests LunarQuest can automate"
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.06em] transition-colors ${
              autoPlayableOnly
                ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--text-inverted)]"
                : "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-tertiary)] hover:border-[var(--border-strong)] hover:text-[var(--text-secondary)]"
            }`}
          >
            <MonitorSmartphone className="h-3 w-3" />
            <span>Auto-playable</span>
            {autoPlayableOnly && <Check className="h-3.5 w-3.5 text-current" />}
          </button>
          <button
            type="button"
            aria-pressed={videoOnly}
            onClick={() => toggleStoredFlag(VIDEO_ONLY_STORAGE_KEY, !videoOnly, setVideoOnly)}
            title="Show only video / stream watch quests"
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.06em] transition-colors ${
              videoOnly
                ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--text-inverted)]"
                : "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-tertiary)] hover:border-[var(--border-strong)] hover:text-[var(--text-secondary)]"
            }`}
          >
            <Film className="h-3 w-3" />
            Video
          </button>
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
    </div>

    <div className="flex-1 overflow-y-auto pt-4 pb-8 pr-1 space-y-4">
      {pageGames.length > 0 ? (
        <div className="quest-catalog-grid grid grid-cols-1 gap-2.5 md:grid-cols-2 min-[1500px]:grid-cols-3">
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
                  label: "IPC only",
                  tone: "fallback" as const,
                  detail: "Direct Discord IPC · no process",
                  strategy,
                }
              : osSupport(game, userPlatform);
            const totalCount = validExecutables(game).length;
            const isIpcFallback = strategy.kind === "ipc-fallback";
            const targetExec = strategy.kind === "native" ? strategy.execName : "";
            const displayExec = strategy.kind === "native" ? displayExecName(strategy.execName) : "Direct Discord IPC";
            const isIpcActive = Boolean(activeIpcFallback && activeIpcFallback.app_id === game.id);
            const isCurrentlyActive = isIpcFallback
              ? isIpcActive
              : activeExecNames.has(targetExec) || activeExecNames.has(displayExec);
            const isPinned = Boolean(pinnedGameIds?.has(gameKey(game)));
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
            const sessionDurationSeconds = isIpcFallback
              ? activeIpcFallback?.duration_seconds ?? questDurationSeconds
              : activeRecord?.duration_seconds ?? durationFor(game, questDurationSeconds);
            const pickerOpen = pickerGameId === game.id;
            const isVideo = isVideoQuest(game);
            const normalized = normalizeQuestTitle(game, gamesById);
            const taskPill = questTaskTypeLabel(game);

            return (
              <article
                key={gameKey(game)}
                style={{ animationDelay: `${Math.min(index, 8) * 22}ms` }}
                data-spotlight
                className={`catalog-card quest-card relative flex min-w-0 flex-col justify-between rounded-[var(--control-radius)] border p-3 ${
                  isCurrentlyActive
                    ? "is-running border-[color-mix(in_srgb,var(--success)_28%,var(--border-subtle))] bg-[color-mix(in_srgb,var(--success)_4%,var(--surface-raised))]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-raised)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <GameBadge
                    name={normalized.title}
                    iconUrl={game.iconUrl}
                    appId={game.id}
                    size={40}
                    className="relative shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <h2 className="truncate text-[12px] font-semibold leading-tight text-[var(--text-primary)]">
                          {normalized.title}
                        </h2>
                        <TagBadge>{taskPill}</TagBadge>
                        <TagBadge tone={support.tone === "native" ? "live" : "fallback"}>
                          {isIpcFallback ? "IPC" : "Native"}
                        </TagBadge>
                        {normalized.isRegional && <TagBadge>JP / Regional</TagBadge>}
                      </div>
                      <span className="inline-flex min-w-0 max-w-[44%] shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-1.5 py-0.5 font-mono text-[8.5px] uppercase text-[var(--text-secondary)]">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--text-tertiary)]" />
                        <span className="min-w-0 truncate" title={game.questReward || undefined}>
                          {game.questReward ||
                            (isPinned
                              ? formatDuration(durationFor(game, questDurationSeconds))
                              : game.isPopular
                                ? "Catalog"
                                : "Custom")}
                        </span>
                      </span>
                    </div>
                    {/* Promotional / campaign copy lives here as a muted subtitle. */}
                    <div className="mt-0.5 flex min-w-0 items-center justify-between gap-1 text-[10px]">
                      <span className="truncate text-[var(--text-secondary)]">
                        {normalized.subtitle || game.category || "Discord detectable"}
                      </span>
                      {isVideo && (
                        <span className="flex shrink-0 items-center gap-1 font-mono text-[8px] uppercase tracking-[0.05em] text-[var(--text-tertiary)]">
                          <Film className="h-3 w-3" />
                          Stream task
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5 text-[9.5px] text-[var(--text-tertiary)]">
                      <span className="truncate font-mono">ID {game.id}</span>
                      {formatQuestEnd(game.endsAt) && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-1.5 py-0.5 font-mono text-[8px] uppercase text-[var(--text-secondary)]">
                          {formatQuestEnd(game.endsAt)}
                        </span>
                      )}
                      {isLiveView && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[8px] uppercase text-[var(--text-tertiary)]">
                          {questSourceLabel(game.source)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {isVideo && (
                  <div className="my-2.5 flex flex-col gap-2">
                    <div className="flex items-center gap-2 rounded-[calc(var(--control-radius)-1px)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-1.5 font-mono text-[9.5px] text-[var(--text-secondary)]">
                      <Film className="h-3 w-3 shrink-0 text-[var(--text-tertiary)]" />
                      Video / Stream task
                    </div>
                    <Button
                      compact
                      variant="secondary"
                      className="w-full"
                      icon={<Film className="h-3 w-3" />}
                      onClick={onOpenVideoQuests}
                    >
                      Open Video Quests
                    </Button>
                  </div>
                )}

                <div className={isVideo ? "hidden" : "relative my-2.5"}>
                  <button
                    type="button"
                    aria-expanded={pickerOpen}
                    aria-haspopup="listbox"
                    onClick={(event) => {
                      if (pickerOpen) {
                        closePicker();
                      } else {
                        pickerAnchorRef.current = event.currentTarget;
                        setPickerGameId(game.id);
                      }
                    }}
                    className="flex w-full min-w-0 items-center justify-between gap-2 rounded-[calc(var(--control-radius)-1px)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-1.5 text-left transition-colors hover:border-[var(--border-strong)]"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 font-mono text-[10px] text-[var(--text-secondary)]">
                      {isIpcFallback ? (
                        <Radio className="h-3 w-3 shrink-0 text-[var(--text-tertiary)]" />
                      ) : (
                        <Terminal className="h-3 w-3 shrink-0 text-[var(--text-tertiary)]" />
                      )}
                      <span className="truncate select-text" title={targetExec || support.detail}>
                        {displayExec}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[8px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
                      {selectedExec || manualIpc ? "Manual" : "Auto"} · Change
                    </span>
                  </button>
                </div>

                {sessionStartedAt && (
                  <SessionTimer startedAt={sessionStartedAt} durationSeconds={sessionDurationSeconds} />
                )}

                <div className={isVideo ? "hidden" : "flex items-center gap-1.5"}>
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
                  <Button
                    compact
                    variant="ghost"
                    onClick={() => onTogglePin?.(game)}
                    className={isPinned ? "text-[var(--text-primary)]" : undefined}
                    icon={
                      isPinned ? (
                        <BookmarkCheck className="h-3.5 w-3.5" />
                      ) : (
                        <Bookmark className="h-3.5 w-3.5" />
                      )
                    }
                  >
                    {isPinned ? "Queued" : "Queue"}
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
                    label={`Open ${game.name} in LARP Studio`}
                    tooltip="Open in LARP Studio"
                    onClick={() => onSelectForIpc(game)}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                  </IconButton>
                </div>

                {sessionStartedAt && (
                  <SessionProgressBar startedAt={sessionStartedAt} durationSeconds={sessionDurationSeconds} />
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-[var(--window-radius)] border border-dashed border-[var(--border-strong)] px-6 py-14 text-center">
          <div className="text-[13px] font-medium text-[var(--text-primary)]">
            {isLiveView ? "No active quests right now" : "No matching games"}
          </div>
          <p className="mx-auto mt-1 max-w-md text-[11px] leading-5 text-[var(--text-secondary)]">
            {isLiveView
              ? "Refresh the live feed, or browse the full catalog and pin a title to your local queue. Nothing here depends on a Discord token."
              : "Try another search, synchronize the Discord library, or add a local custom game entry."}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            {isLiveView ? (
              <>
                <Button onClick={onRefreshActiveQuests} disabled={isRefreshingActive}>
                  Refresh active quests
                </Button>
                <Button variant="primary" onClick={() => handleFilterChange("all")}>
                  Browse all titles
                </Button>
              </>
            ) : (
              <>
                <Button onClick={() => void onFetchRemoteList()} disabled={isFetchingRemote}>
                  Sync library
                </Button>
                <Button variant="primary" onClick={() => setAddDialogOpen(true)}>
                  Add custom game
                </Button>
              </>
            )}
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
            <div
              className="mt-1 text-[11px] text-[var(--text-secondary)]"
              role="status"
              aria-live="polite"
              aria-atomic="true"
            >
              {filteredGames.length.toLocaleString()} matching titles /{" "}
              {catalogTotal ? `${catalogTotal.toLocaleString()} locally indexed` : "indexing the library…"}
            </div>
          </div>
          <span className="flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isFetchingRemote ? "bg-[var(--text-primary)] animate-pulse" : "live-dot bg-[var(--success)]"
              }`}
            />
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
              {catalogTotal ? catalogTotal.toLocaleString() : "…"}
            </div>
            <div className="mt-1 text-[9px] text-[var(--text-tertiary)]">
              Detectable entries indexed on this host
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2 font-mono text-[8px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
              <span>{pinnedGames.length} pinned</span>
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
                    <span className="font-mono text-[7px] uppercase text-[var(--text-primary)]">running</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>
    </div>

      <Popover
        anchor={pickerAnchorRef.current}
        open={Boolean(pickerGame)}
        onClose={closePicker}
        ariaLabel={`Launch target for ${pickerGame?.name ?? ""}`}
        maxWidth={420}
      >
        {pickerGame && (
          <div role="listbox" aria-label={`Launch target for ${pickerGame.name}`} className="p-1.5">
            <button
              type="button"
              role="option"
              aria-selected={!pickerExplicitExec && !pickerExplicitIpc}
              onClick={() => {
                setSelectedExecs((previous) => {
                  const next = { ...previous };
                  delete next[pickerGame.id];
                  return next;
                });
                setManualModes((previous) => {
                  const next = { ...previous };
                  delete next[pickerGame.id];
                  return next;
                });
                closePicker();
              }}
              className="flex w-full items-center gap-2 rounded px-1.5 py-1.5 text-left font-mono text-[9px] transition-colors hover:bg-[var(--surface-hover)] text-[var(--text-primary)]"
            >
              <Sparkles className="h-3 w-3 shrink-0 text-[var(--text-tertiary)]" />
              <span className="min-w-0 flex-1 truncate">
                Auto (smart)
                <span className="text-[var(--text-tertiary)]">
                  {" · "}
                  {resolveLaunch(pickerGame, userPlatform).kind === "native" ? "Process + IPC" : "IPC only"}
                </span>
              </span>
              {!pickerExplicitExec && !pickerExplicitIpc && <Check className="h-3 w-3 shrink-0" />}
            </button>
            {nativeExecutables(pickerGame, userPlatform).length > 0 && (
              <div className="px-1.5 pb-1 pt-1 font-mono text-[7.5px] uppercase tracking-[0.09em] text-[var(--text-tertiary)]">
                Discord manifest · process + IPC
              </div>
            )}
            {nativeExecutables(pickerGame, userPlatform).map((executable) => {
              const active = manualModes[pickerGame.id] !== "ipc" && pickerExplicitExec === executable.name;
              return (
                <button
                  key={executable.name}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    setSelectedExecs((previous) => ({ ...previous, [pickerGame.id]: executable.name }));
                    setManualModes((previous) => ({ ...previous, [pickerGame.id]: "native" }));
                    closePicker();
                  }}
                  className="flex w-full items-center gap-2 rounded px-1.5 py-1.5 text-left font-mono text-[9px] transition-colors hover:bg-[var(--surface-hover)] text-[var(--text-secondary)]"
                >
                  <span className="min-w-0 flex-1 truncate" title={executable.name}>
                    {executable.name}
                  </span>
                  <span className="shrink-0 font-mono text-[7.5px] uppercase text-[var(--text-tertiary)]">
                    {executable.is_launcher ? "Launcher" : "Process + IPC"}
                  </span>
                  {active && <Check className="h-3 w-3 shrink-0" />}
                </button>
              );
            })}
            <button
              type="button"
              role="option"
              aria-selected={pickerExplicitIpc}
              onClick={() => {
                setManualModes((previous) => ({ ...previous, [pickerGame.id]: "ipc" }));
                setSelectedExecs((previous) => {
                  const next = { ...previous };
                  delete next[pickerGame.id];
                  return next;
                });
                closePicker();
              }}
              className="flex w-full items-center gap-2 rounded px-1.5 py-1.5 text-left font-mono text-[9px] transition-colors hover:bg-[var(--surface-hover)] text-[var(--text-secondary)]"
            >
              <Radio className="h-3 w-3 shrink-0" />
              <span className="min-w-0 flex-1 truncate">
                IPC only<span className="text-[var(--text-tertiary)]"> · no process</span>
              </span>
              {pickerExplicitIpc && <Check className="h-3 w-3 shrink-0" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedGameForExecModal(pickerGame);
                closePicker();
              }}
              className="mt-1 flex w-full items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-1.5 pb-1 pt-2 text-left font-mono text-[8.5px] text-[var(--text-tertiary)] transition-colors hover:text-[var(--text-primary)]"
            >
              Inspect all {validExecutables(pickerGame).length} executables
              <Layers className="h-3 w-3 shrink-0" />
            </button>
          </div>
        )}
      </Popover>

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
                const execRunning = isNative
                  ? activeExecNames.has(executable.name) ||
                    activeExecNames.has(displayExecName(executable.name))
                  : Boolean(ipcActive);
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
                          <span className="font-mono text-[8.5px] uppercase text-[var(--text-primary)]">Native</span>
                        ) : canIpcFallback ? (
                          <span className="font-mono text-[8.5px] uppercase text-[var(--text-tertiary)]">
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
                      variant={execRunning ? "ghost" : isNative ? "primary" : "secondary"}
                      disabled={execRunning}
                      onClick={() => {
                        if (isNative) {
                          void onLaunchGame(selectedGameForExecModal, executable.name);
                        } else {
                          void onStartIpcFallback(selectedGameForExecModal);
                        }
                        setSelectedGameForExecModal(null);
                      }}
                    >
                      {execRunning ? "Running" : isNative ? "Launch" : "Launch via IPC"}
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
        size="md"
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
          <Field label="Discord application ID" hint="Optional — needed for Rich Presence">
            <Input
              value={customId}
              onChange={(event) => setCustomId(event.target.value)}
              placeholder="432980957394370572"
              className="font-mono"
            />
          </Field>
          <Field label="Executable path" hint="Relative path or file name">
            <Input
              value={customExec}
              onChange={(event) => setCustomExec(event.target.value)}
              placeholder="GTA6/Binaries/Win64/GTA6.exe"
              className="font-mono"
            />
          </Field>
          <Field label="Quest duration" hint="Per-game override">
            <Select value={customDuration} onChange={(event) => setCustomDuration(event.target.value)}>
              <option value="default">Use app setting</option>
              <option value="600">10 minutes</option>
              <option value="900">15 minutes</option>
              <option value="1800">30 minutes</option>
              <option value="3600">60 minutes</option>
              <option value="0">Unlimited until stopped</option>
            </Select>
          </Field>

          <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[10.5px] font-medium text-[var(--text-primary)]">Scan installed games</div>
                <p className="mt-0.5 text-[9.5px] text-[var(--text-tertiary)]">
                  Pick a local application to fill the executable name.
                </p>
              </div>
              <Button
                compact
                type="button"
                icon={<RefreshCw className={`h-3.5 w-3.5 ${scanState === "scanning" ? "animate-spin" : ""}`} />}
                disabled={scanState === "scanning"}
                onClick={() => void handleScanInstalled()}
              >
                {scanState === "scanning" ? "Scanning" : "Scan"}
              </Button>
            </div>

            {scanError && (
              <p className="mt-2 text-[9.5px] leading-4 text-[var(--text-tertiary)]">{scanError}</p>
            )}

            {scanCandidates.length > 0 && (
              <div className="mt-2 max-h-36 overflow-y-auto rounded border border-[var(--border-subtle)] bg-[var(--surface-raised)]">
                {scanCandidates.slice(0, 40).map((candidate) => (
                  <button
                    key={`${candidate.path}-${candidate.name}`}
                    type="button"
                    onClick={() => {
                      const fileName = candidate.path.split(/[\\/]/).filter(Boolean).pop() || candidate.name;
                      setCustomExec(fileName);
                      if (!customName.trim()) setCustomName(candidate.name);
                    }}
                    className="flex w-full items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-2 py-1.5 text-left last:border-b-0 hover:bg-[var(--surface-hover)]"
                  >
                    <span className="min-w-0 truncate text-[10px] text-[var(--text-primary)]">{candidate.name}</span>
                    <span className="min-w-0 max-w-[55%] truncate font-mono text-[8px] text-[var(--text-tertiary)]">
                      {candidate.path}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <p className="text-[9.5px] leading-4 text-[var(--text-tertiary)]">
            Importing a full catalog file lives in Settings → General. Custom entries and pins are stored locally and
            survive server shutdowns.
          </p>
        </form>
      </Dialog>
    </div>
  );
};
