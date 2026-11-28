import React, { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Activity,
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  Check,
  CheckCircle2,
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
  isAntiCheatProtected,
  launchExecutables,
  normalizePlatform,
  osSupport,
  resolveLaunch,
  validExecutables,
} from "../lib/executables";
import { durationFor, formatDuration, gameKey } from "../lib/games";
import {
  formatQuestCountdown,
  formatQuestEnd,
  isQuestEndingSoon,
  isQuestExpired,
  isVideoQuest,
  normalizedTitle,
  normalizeQuestTitle,
  parseQuestEnd,
  questCompletionKey,
} from "../lib/activeQuests";
import { resolveGameIcon } from "../lib/icons";
import { toErrorMessage } from "../lib/errors";
import { GameBadge } from "./GameBadge";
import { Button } from "./ui/Button";
import { Dialog, DialogActions } from "./ui/Dialog";
import { Field, Input, Select } from "./ui/Input";
import { IconButton } from "./ui/IconButton";
import { Popover } from "./ui/Popover";
import { SearchInput } from "./ui/SearchInput";
import { SegmentedControl } from "./ui/SegmentedControl";
import { usePlatform } from "../platform/PlatformProvider";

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
  /** Unix ms timestamp of the last successful live-feed sync. */
  lastSyncedAt?: number | null;
  /** Completion keys derived from manual records, timers, and the local ledger. */
  completedQuestKeys?: Set<string>;
  onToggleQuestComplete?: (game: GameEntry) => void;
  /** Wrapper-client guidance shown after a native quest starts on an arRPC-only setup. */
  compatibilityNotice?: {
    tone: "info" | "warning";
    title: string;
    detail: string;
  } | null;
  onDismissCompatibility?: () => void;
}

type CatalogFilter = "live" | "active" | "all" | "popular" | "darwin" | "win32" | "linux";
type LifecycleFilter = "all" | "active" | "ending" | "completed";

const AUTO_PLAYABLE_STORAGE_KEY = "lunarquest_autoplayable_only_v1";
const VIDEO_ONLY_STORAGE_KEY = "lunarquest_video_only_v1";
const EMPTY_KEY_SET: ReadonlySet<string> = new Set<string>();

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
    const interval = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      setNow(Date.now());
    }, 1000);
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
    const interval = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      setNow(Date.now());
    }, 1000);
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
  questDurationSeconds = 15 * 60,
  lastSyncedAt = null,
  completedQuestKeys,
  onToggleQuestComplete,
  compatibilityNotice = null,
  onDismissCompatibility,
}) => {
  const userPlatform = normalizePlatform(currentOs);
  const { layout } = usePlatform();
  const [showFullCatalog, setShowFullCatalog] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [autoPlayableOnly, setAutoPlayableOnly] = useState<boolean>(() =>
    loadStoredFlag(AUTO_PLAYABLE_STORAGE_KEY)
  );
  const [videoOnly, setVideoOnly] = useState<boolean>(() => loadStoredFlag(VIDEO_ONLY_STORAGE_KEY));
  const [selectedFilter, setSelectedFilter] = useState<CatalogFilter>(() =>
    (pinnedGameIds?.size ?? 0) > 0 ? "active" : "live"
  );
  const [lifecycleFilter, setLifecycleFilter] = useState<LifecycleFilter>("all");
  // Re-evaluate 72-hour badges and prune expired campaigns even when the feed is unchanged.
  const [clock, setClock] = useState(() => Date.now());
  const [presenceClock, setPresenceClock] = useState(() => Date.now());
  useEffect(() => {
    const interval = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      setClock(Date.now());
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);
  const hasActiveSession = Boolean(activeIpcFallback || activeRecords.length > 0);
  useEffect(() => {
    if (!hasActiveSession) return;
    const interval = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      setPresenceClock(Date.now());
    }, 1_000);
    return () => window.clearInterval(interval);
  }, [hasActiveSession]);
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

  const completionKeys = completedQuestKeys ?? EMPTY_KEY_SET;
  const liveQuests = useMemo(
    () => activeQuests.filter((game) => !isQuestExpired(game.endsAt)),
    // `clock` intentionally invalidates the memo every minute so expired quests are pruned.
    [activeQuests, clock]
  );
  const completedLive = useMemo(
    () => liveQuests.filter((game) => completionKeys.has(questCompletionKey(game))),
    [liveQuests, completionKeys]
  );
  const endingSoonLive = useMemo(
    () =>
      liveQuests.filter(
        (game) => !completionKeys.has(questCompletionKey(game)) && isQuestEndingSoon(game.endsAt)
      ),
    [liveQuests, completionKeys]
  );
  const activeLive = useMemo(
    () => liveQuests.filter((game) => !completionKeys.has(questCompletionKey(game))),
    [liveQuests, completionKeys]
  );
  const liveKeySet = useMemo(() => new Set(liveQuests.map(gameKey)), [liveQuests]);
  const completedKeySet = useMemo(() => new Set(completedLive.map(gameKey)), [completedLive]);
  const endingSoonKeySet = useMemo(() => new Set(endingSoonLive.map(gameKey)), [endingSoonLive]);
  const activeKeySet = useMemo(() => new Set(activeLive.map(gameKey)), [activeLive]);
  const queueableLive = useMemo(
    () => liveQuests.filter((game) => !completionKeys.has(questCompletionKey(game)) && !isVideoQuest(game)),
    [liveQuests, completionKeys]
  );
  const isLiveView = selectedFilter === "live";
  const queueTargets = isLiveView ? queueableLive : pinnedGames;
  const showLifecycleFilters = isLiveView;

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
  // active quest can never vanish into "No matching games". Matching is anchored on the canonical
  // Discord application id first, then exact/display executable names, then the normalized title.
  const runningKeySet = useMemo(() => {
    const keys = new Set<string>();
    for (const game of games) {
      const ipcRunning = Boolean(activeIpcFallback && String(activeIpcFallback.app_id) === game.id);
      const gameTitle = normalizedTitle(game.name);
      const recordRunning = activeRecords.some(
        (record) =>
          String(record.app_id) === game.id ||
          record.game_name === game.name ||
          (gameTitle.length > 1 && normalizedTitle(record.game_name) === gameTitle) ||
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

  // Precompute one lowercase haystack per game. The filter used to lowercase the name, id,
  // category, every alias, and every executable for all 10k entries on every keystroke.
  const searchIndex = useMemo(() => {
    const index = new Map<string, string>();
    for (const game of games) {
      const key = gameKey(game);
      if (index.has(key)) continue;
      const parts: string[] = [game.name, game.id, game.category || ""];
      if (game.aliases) parts.push(...game.aliases);
      if (game.executables) parts.push(...game.executables.map((executable) => executable.name));
      index.set(key, parts.join("\n").toLowerCase());
    }
    return index;
  }, [games]);

  const filteredGames = useMemo(() => {
    const query = deferredQuery.toLowerCase().trim();
    const seen = new Set<string>();
    const result = games.filter((game) => {
      const key = gameKey(game);
      if (seen.has(key)) return false;

      const matchesSearch = !query || (searchIndex.get(key) || "").includes(query);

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
          if (matchesFilter && lifecycleFilter === "completed") {
            matchesFilter = completedKeySet.has(key);
          } else if (matchesFilter && lifecycleFilter === "ending") {
            matchesFilter = endingSoonKeySet.has(key);
          } else if (matchesFilter && lifecycleFilter === "active") {
            matchesFilter = activeKeySet.has(key);
          }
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

      // Live view: uncompleted campaigns expire-soonest-first; completed cards settle last.
      if (isLiveView) {
        const aDone = completedKeySet.has(gameKey(a));
        const bDone = completedKeySet.has(gameKey(b));
        if (aDone !== bDone) return aDone ? 1 : -1;
        const aEnd = parseQuestEnd(a.endsAt) ?? Number.MAX_SAFE_INTEGER;
        const bEnd = parseQuestEnd(b.endsAt) ?? Number.MAX_SAFE_INTEGER;
        if (aEnd !== bEnd) return aEnd - bEnd;
      }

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
  }, [
    games,
    deferredQuery,
    selectedFilter,
    lifecycleFilter,
    pinnedGameIds,
    liveKeySet,
    completedKeySet,
    endingSoonKeySet,
    activeKeySet,
    runningKeySet,
    completedKeySet,
    isLiveView,
    autoPlayableOnly,
    videoOnly,
  ]);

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

  const queuedGame = queue ? games.find((game) => game.name === queue.currentName) ?? null : null;
  const queueDurationLabel = formatDuration(durationFor(queuedGame, questDurationSeconds));

  const closePicker = () => {
    setPickerGameId(null);
    pickerAnchorRef.current = null;
  };

  const pickerGame = pickerGameId ? pageGames.find((game) => gameKey(game) === pickerGameId) ?? null : null;
  const pickerExplicitExec = pickerGame ? selectedExecs[pickerGame.id] : undefined;
  const pickerExplicitIpc = pickerGame ? manualModes[pickerGame.id] === "ipc" : false;

  /* ------------------------------------------------------------------ */
  /* Orbit deck — the beta catalog layout. Full features stay in the     */
  /* "Browse catalog" view below; this is the default Orbit surface.     */
  /* ------------------------------------------------------------------ */
  const orbitStatus = (game: GameEntry) => {
    const strategy = resolveLaunch(game, userPlatform, selectedExecs[game.id]);
    const ipcActive = Boolean(
      activeIpcFallback && String(activeIpcFallback.app_id) === game.id
    );
    const record = activeRecords.find(
      (entry) =>
        String(entry.app_id) === game.id ||
        entry.game_name === game.name ||
        (strategy.kind === "native" && entry.exec_name === strategy.execName)
    );
    const active =
      ipcActive ||
      Boolean(record) ||
      (strategy.kind === "native" && activeExecNames.has(strategy.execName));
    return { strategy, ipcActive, record, active };
  };

  const orbitToggle = (game: GameEntry) => {
    if (isVideoQuest(game)) {
      onOpenVideoQuests();
      return;
    }
    const { strategy, active, ipcActive, record } = orbitStatus(game);
    if (active) {
      if (ipcActive) {
        void onStopIpcFallback();
        return;
      }
      if (record?.exec_name && onStopGame) {
        void onStopGame(record.exec_name);
        return;
      }
    }
    if (strategy.kind === "ipc-fallback") {
      void onStartIpcFallback(game);
      return;
    }
    void onLaunchGame(game, strategy.execName);
  };

  const scrollWorkspaceTop = () => {
    const el = document.getElementById("main-workspace");
    el?.scrollTo({ top: 0, behavior: "auto" });
  };

  const openFullCatalog = () => {
    setShowFullCatalog(true);
    window.requestAnimationFrame(() => window.requestAnimationFrame(scrollWorkspaceTop));
  };

  const returnToDeck = () => {
    setShowFullCatalog(false);
    window.requestAnimationFrame(() => window.requestAnimationFrame(scrollWorkspaceTop));
  };

  const startNativeFromCatalog = async (game: GameEntry, execName: string) => {
    await onLaunchGame(game, execName);
    if (layout === "orbit") returnToDeck();
  };

  const startIpcFromCatalog = async (game: GameEntry) => {
    await onStartIpcFallback(game);
    if (layout === "orbit") returnToDeck();
  };

  const orbitActiveRecord = activeRecords.find((record) => record.launched_at) ?? null;
  const orbitActiveGame = activeIpcFallback
    ? games.find((game) => String(game.id) === activeIpcFallback.app_id) ?? null
    : orbitActiveRecord
      ? games.find((game) => String(game.id) === String(orbitActiveRecord.app_id)) ?? null
      : null;
  const orbitActiveName =
    activeIpcFallback?.game_name ?? orbitActiveRecord?.game_name ?? null;
  const orbitActiveAppId = activeIpcFallback?.app_id ?? orbitActiveRecord?.app_id ?? null;
  const orbitActiveLiveEntry = orbitActiveName
    ? liveQuests.find(
        (game) =>
          (orbitActiveAppId != null && String(game.id) === String(orbitActiveAppId)) ||
          normalizedTitle(game.name) === normalizedTitle(orbitActiveName)
      ) ?? null
    : null;
  const orbitActiveEntry: GameEntry | null =
    orbitActiveLiveEntry ??
    orbitActiveGame ??
    (orbitActiveRecord
      ? {
          id: String(orbitActiveRecord.app_id),
          name: orbitActiveRecord.game_name,
          executables: [{ name: orbitActiveRecord.exec_name, os: "win32", is_launcher: false }],
          category: "Active session",
        }
      : activeIpcFallback
        ? {
            id: String(activeIpcFallback.app_id),
            name: activeIpcFallback.game_name,
            executables: [],
            category: "Direct IPC",
          }
        : null);

  const orbitFeatured =
    orbitActiveEntry ?? activeLive[0] ?? queueableLive[0] ?? pinnedGames[0] ?? null;
  const orbitFeaturedTitle = orbitFeatured
    ? normalizeQuestTitle(orbitFeatured, gamesById)
    : null;
  const orbitFeaturedStatus = orbitFeatured ? orbitStatus(orbitFeatured) : null;
  const orbitFeaturedIcon = orbitFeatured ? resolveGameIcon(orbitFeatured) : undefined;
  const orbitFeaturedPinned = orbitFeatured
    ? Boolean(pinnedGameIds?.has(gameKey(orbitFeatured)))
    : false;

  const orbitMinis = (liveQuests.length > 0 ? liveQuests : pinnedGames)
    .filter(
      (game) =>
        (!orbitFeatured || gameKey(game) !== gameKey(orbitFeatured)) &&
        !completionKeys.has(questCompletionKey(game))
    )
    .slice(0, 2);

  const orbitPresenceIcon =
    (orbitActiveEntry ? resolveGameIcon(orbitActiveEntry) : undefined) ??
    (orbitActiveGame ? resolveGameIcon(orbitActiveGame) : undefined);
  const orbitPresenceInitials = orbitActiveName
    ? orbitActiveName
        .replace(/[^A-Za-z0-9 ]/g, " ")
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0])
        .join("")
        .toUpperCase() || "LQ"
    : "LQ";
  const orbitStartedRaw = Number(
    activeIpcFallback?.started_at ?? orbitActiveRecord?.launched_at ?? 0
  );
  const orbitStartedAt =
    Number.isFinite(orbitStartedRaw) && orbitStartedRaw > 1e12
      ? Math.floor(orbitStartedRaw / 1000)
      : orbitStartedRaw;
  const orbitElapsed = orbitStartedAt
    ? Math.max(0, Math.floor(presenceClock / 1000) - orbitStartedAt)
    : 0;
  const orbitSyncLabel = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : "—";
  const orbitPlatformLabel =
    userPlatform === "darwin" ? "macOS" : userPlatform === "win32" ? "Windows" : "Linux";
  const orbitActiveCount = activeRecords.length + (activeIpcFallback ? 1 : 0);
  const orbitFeaturedLive = orbitFeatured
    ? liveQuests.some((game) => gameKey(game) === gameKey(orbitFeatured))
    : false;
  const orbitFeaturedLabel = orbitFeaturedStatus?.active
    ? "In session"
    : orbitFeaturedLive
      ? "Live now"
      : orbitFeaturedPinned
        ? "Pinned"
        : "Catalog";
  const orbitFeaturedArt = orbitFeaturedIcon?.replace(
    /([?&])size=\d+/i,
    "$1size=512"
  );
  const orbitQueueItems = queue
    ? [{ name: queue.currentName, meta: `${queue.index + 1}/${queue.total}` }]
    : pinnedGames.slice(0, 3).map((game) => ({
        name: normalizeQuestTitle(game, gamesById).title,
        meta: "Pinned",
      }));

  const orbitDeck = (
    <div className={`orbit-deck${orbitMinis.length === 0 ? " orbit-deck--single" : ""}`}>
      <header className="orbit-deck-head">
        <div className="orbit-deck-heading">
          <div className="orbit-deck-eyebrow">
            <span className={`orbit-deck-dot${liveQuests.length > 0 ? " is-live" : ""}`} />
            <span>Live library</span>
            <span className="orbit-deck-sep">·</span>
            <span>
              {liveQuests.length} live · {completedLive.length} completed
            </span>
          </div>
          <h1>Live quests</h1>
          <p>
            Active Discord campaigns ready to automate.{" "}
            {liveQuests.length === 0
              ? "Sync the live feed or browse the full catalog to get started."
              : `${liveQuests.length} campaign${liveQuests.length === 1 ? "" : "s"} live right now.`}
          </p>
        </div>
        <div className="orbit-deck-actions">
          <span className="orbit-deck-sync">
            {orbitSyncLabel === "—" ? "Not synced" : `Synced ${orbitSyncLabel}`}
          </span>
          <Button
            compact
            variant="secondary"
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isRefreshingActive ? "animate-spin" : ""}`} />}
            onClick={onRefreshActiveQuests}
            disabled={isRefreshingActive}
          >
            Refresh
          </Button>
          <Button
            compact
            variant="secondary"
            icon={<Layers className="h-3.5 w-3.5" />}
            onClick={openFullCatalog}
          >
            Browse catalog
          </Button>
          {queue ? (
            <Button
              compact
              variant="danger"
              icon={<Square className="h-3.5 w-3.5 fill-current" />}
              onClick={onStopQueue}
            >
              Stop queue
            </Button>
          ) : (
            <Button
              compact
              variant="primary"
              icon={<Play className="h-3.5 w-3.5" />}
              onClick={handleStartAllActive}
              disabled={queueTargets.length === 0}
              title={
                queueTargets.length === 0
                  ? orbitFeaturedStatus?.active
                    ? "The only live quest is already running."
                    : "No uncompleted live quests to queue."
                  : undefined
              }
            >
              Queue all ({queueTargets.length})
            </Button>
          )}
        </div>
      </header>

      <div className="orbit-deck-grid">
        {orbitFeatured && orbitFeaturedTitle ? (
          <article
            className={`orbit-feature${orbitFeaturedStatus?.active ? " is-active" : ""}`}
            style={
              orbitFeaturedIcon
                ? ({ "--orbit-art": `url(${orbitFeaturedArt})` } as React.CSSProperties)
                : undefined
            }
          >
            <div className="orbit-feature-bg" aria-hidden="true" />
            <div className="orbit-feature-art" aria-hidden="true" />
            <div className="orbit-feature-content">
              <div className="orbit-feature-top">
                <span
                  className={`orbit-live-chip${
                    orbitFeaturedStatus?.active || orbitFeaturedLive ? "" : " is-muted"
                  }`}
                >
                  <span className="orbit-live-dot" />
                  {orbitFeaturedLabel}
                </span>
                <span className="orbit-deck-chip">
                  {orbitFeaturedTitle.subtitle ||
                    orbitFeatured.category ||
                    "Discord quest"}
                </span>
                {onTogglePin && (
                  <button
                    type="button"
                    className={`orbit-pin${orbitFeaturedPinned ? " is-pinned" : ""}`}
                    onClick={() => onTogglePin(orbitFeatured)}
                    aria-label={orbitFeaturedPinned ? "Unpin quest" : "Pin quest"}
                    title={orbitFeaturedPinned ? "Unpin quest" : "Pin quest"}
                  >
                    {orbitFeaturedPinned ? (
                      <BookmarkCheck className="h-3.5 w-3.5" />
                    ) : (
                      <Bookmark className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </div>

              <div className="orbit-feature-main">
                {orbitFeaturedIcon ? (
                  <img className="orbit-feature-icon" src={orbitFeaturedIcon} alt="" />
                ) : (
                  <span className="orbit-feature-icon orbit-feature-icon--fallback">
                    {(orbitFeaturedTitle.title || "LQ").slice(0, 2).toUpperCase()}
                  </span>
                )}
                <div className="orbit-feature-copy">
                  <h2>{orbitFeaturedTitle.title}</h2>
                  <p className="orbit-keep-prose">
                    {orbitFeaturedTitle.subtitle ||
                      orbitFeatured.category ||
                      "Discord campaign"}{" "}
                    · {formatQuestEnd(orbitFeatured.endsAt)}
                  </p>
                </div>
              </div>

              <div className="orbit-feature-foot">
                <span className="orbit-reward">
                  <Sparkles className="h-3.5 w-3.5" />
                  {orbitFeatured.questReward ?? "Discord reward"}
                </span>
                <button
                  type="button"
                  className={`orbit-begin${orbitFeaturedStatus?.active ? " is-stop" : ""}`}
                  onClick={() => orbitToggle(orbitFeatured)}
                >
                  {orbitFeaturedStatus?.active ? (
                    <Square className="h-3.5 w-3.5 fill-current" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  {orbitFeaturedStatus?.active
                    ? "Stop session"
                    : isVideoQuest(orbitFeatured)
                      ? "Open video quest"
                      : orbitFeaturedStatus?.strategy.kind === "ipc-fallback"
                        ? "Start via IPC"
                        : "Begin session"}
                </button>
              </div>
            </div>
          </article>
        ) : (
          <article className="orbit-feature orbit-feature--empty">
            <div className="orbit-feature-content">
              <h2>No live quests yet</h2>
              <p>Sync the live feed or open the full catalog to pick a campaign.</p>
              <button type="button" className="orbit-begin" onClick={openFullCatalog}>
                Browse catalog
              </button>
            </div>
          </article>
        )}

        <div className="orbit-deck-stack">
          {orbitMinis.length > 0 ? (
            orbitMinis.map((game) => {
              const title = normalizeQuestTitle(game, gamesById);
              const status = orbitStatus(game);
              const icon = resolveGameIcon(game);
              return (
                <article className="orbit-mini" key={gameKey(game)}>
                  <div className="orbit-mini-art">
                    {icon ? (
                      <img src={icon} alt="" />
                    ) : (
                      <span>{(title.title || "LQ").slice(0, 2).toUpperCase()}</span>
                    )}
                  </div>
                  <div className="orbit-mini-body">
                    <h3>{title.title}</h3>
                    <p className="orbit-keep-prose">{title.subtitle || game.category || "Discord quest"}</p>
                    <div className="orbit-mini-foot">
                      <span>{formatQuestEnd(game.endsAt)}</span>
                      <button
                        type="button"
                        className={`orbit-mini-play${status.active ? " is-stop" : ""}`}
                        onClick={() => orbitToggle(game)}
                        aria-label={status.active ? "Stop session" : "Start quest"}
                        title={status.active ? "Stop session" : "Start quest"}
                      >
                        {status.active ? (
                          <Square className="h-3.5 w-3.5 fill-current" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          ) : (
            <article className="orbit-mini orbit-mini--empty">
              <p>No other live campaigns right now.</p>
              <button type="button" className="orbit-mini-link" onClick={openFullCatalog}>
                Browse the catalog
              </button>
            </article>
          )}
        </div>

        <article className="orbit-panel orbit-presence">
          <div className="orbit-panel-label">
            <Activity className="h-3.5 w-3.5" />
            Rich presence
            <span>{orbitActiveName ? "live" : "idle"}</span>
          </div>
          <div className="orbit-presence-row">
            <span className={`orbit-presence-avatar${orbitPresenceIcon ? "" : " is-idle"}`}>
              {orbitPresenceIcon ? <img src={orbitPresenceIcon} alt="" /> : orbitPresenceInitials}
            </span>
            <div className="orbit-presence-copy">
              <b>{orbitActiveName ?? "No active session"}</b>
              <span>
                {orbitActiveRecord?.exec_name ??
                  (activeIpcFallback ? "Direct Discord IPC" : "Start a quest to show presence")}
              </span>
            </div>
            {orbitActiveName && (
              <span className="orbit-wave" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </span>
            )}
          </div>
          <div className="orbit-presence-grid">
            <div>
              <span>Elapsed</span>
              <b>{orbitActiveName ? formatDuration(orbitElapsed) : "—"}</b>
            </div>
            <div>
              <span>Platform</span>
              <b>{orbitPlatformLabel}</b>
            </div>
            <div>
              <span>Last sync</span>
              <b>{orbitSyncLabel}</b>
            </div>
          </div>
        </article>

        <article className="orbit-panel orbit-queue">
          <div className="orbit-panel-label">
            <Layers className="h-3.5 w-3.5" />
            Up next
          </div>
          <div className="orbit-queue-list">
            {orbitQueueItems.length > 0 ? (
              orbitQueueItems.map((item, index) => (
                <div className="orbit-queue-row" key={`${item.name}-${index}`}>
                  <em>{String(index + 1).padStart(2, "0")}</em>
                  <span>{item.name}</span>
                  <b>{item.meta}</b>
                </div>
              ))
            ) : (
              <div className="orbit-queue-empty">
                <Layers className="h-4 w-4" />
                <span>Queue empty</span>
              </div>
            )}
          </div>
        </article>

        <article className="orbit-panel orbit-telemetry">
          <div className="orbit-panel-label">
            <Activity className="h-3.5 w-3.5" />
            Telemetry
          </div>
          <div className="orbit-sys-list">
            <div>
              <span>Catalog</span>
              <b>{(catalogTotal ?? games.length).toLocaleString()}</b>
            </div>
            <div>
              <span>Live</span>
              <b>{liveQuests.length}</b>
            </div>
            <div>
              <span>Active</span>
              <b>{orbitActiveCount}</b>
            </div>
          </div>
        </article>
      </div>
    </div>
  );

  if (layout === "orbit" && !showFullCatalog) {
    return orbitDeck;
  }

  return (
    <div className="flex flex-1 flex-col h-full overflow-hidden">
      <div className="shrink-0 flex flex-col gap-3 pb-3 border-b border-[var(--border-subtle)]">
        <header className="flex flex-col gap-4 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-mono text-[9.5px] uppercase tracking-[0.16em] text-[var(--text-tertiary)]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  (isLiveView ? liveQuests.length : pinnedGames.length) > 0
                    ? "bg-[var(--success)] live-dot"
                    : "bg-[var(--text-tertiary)]"
                }`}
              />
              <span>
                {isLiveView
                  ? "Live library"
                  : selectedFilter === "active"
                    ? "Quest queue"
                    : selectedFilter === "popular"
                      ? "Popular now"
                      : "Game catalog"}
              </span>
              <span className="text-[var(--border-strong)]">·</span>
              <span className="normal-case tracking-normal text-[var(--text-secondary)]">
                {isLiveView
                  ? `${liveQuests.length} live · ${completedLive.length} completed`
                  : selectedFilter === "active"
                    ? `${pinnedGames.length} queued`
                    : `${filteredGames.length.toLocaleString()} titles`}
              </span>
            </div>
            <h1 className="mt-2 text-[30px] font-semibold leading-[1.02] tracking-[-0.035em] text-[var(--text-primary)]">
              {isLiveView
                ? "Live Quests"
                : selectedFilter === "active"
                  ? "Quest Queue"
                  : selectedFilter === "popular"
                    ? "Popular Quests"
                    : "Game Catalog"}
            </h1>
            <p className="mt-2 max-w-[54ch] text-[12px] leading-5 text-[var(--text-secondary)]">
              {isLiveView
                ? "Active Discord campaigns ready to automate."
                : selectedFilter === "active"
                  ? (forceParallel ? "Parallel queue: starts all games at once" : "Sequential queue: runs games in order")
                  : "Search and launch games for Discord quest verification"}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:pb-1">
            {layout === "orbit" && (
              <Button
                compact
                variant="secondary"
                icon={<Layers className="h-3.5 w-3.5" />}
                onClick={returnToDeck}
              >
                Orbit deck
              </Button>
            )}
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
                className="whitespace-nowrap"
                disabled={queueTargets.length === 0}
                title={
                  queueTargets.length === 0
                    ? "No uncompleted live quests to queue"
                    : `Queue ${queueTargets.length} quest${queueTargets.length === 1 ? "" : "s"}`
                }
                onClick={handleStartAllActive}
              >
                {isLiveView
                  ? `Queue all (${queueTargets.length})`
                  : forceParallel
                    ? `Start all (${queueTargets.length})`
                    : `Start queue (${queueTargets.length})`}
              </Button>
            )}
          </div>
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
            <p className="mt-0.5 text-[10px] leading-5 text-[var(--text-secondary)] orbit-keep-prose">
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
                <p className="mt-2 text-[9.5px] leading-5 text-[var(--text-tertiary)] orbit-keep-prose">
                  These are verified game install paths, not system or sandbox processes. Close or unfocus the game if
                  Discord stops counting quest time.
                </p>
              </div>
            </Popover>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <SearchInput
          value={searchQuery}
          onChange={handleSearchChange}
          placeholder={isLiveView ? "Search live quests..." : "Search games by name or ID..."}
          wrapperClassName="min-w-[220px] flex-1"
          inputClassName="font-mono text-[12px]"
          ariaLabel="Search games"
        />
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            compact
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isRefreshingActive ? "animate-spin" : ""}`} />}
            disabled={isRefreshingActive}
            onClick={onRefreshActiveQuests}
            title="Refresh live quest status"
          >
            Refresh
          </Button>
          <IconButton
            label="Sync Discord library"
            tooltip="Sync library database"
            disabled={isFetchingRemote}
            onClick={() => void onFetchRemoteList()}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetchingRemote ? "animate-spin" : ""}`} />
          </IconButton>
          <IconButton
            label="Report or request a missing game"
            tooltip="Request missing game"
            onClick={() => {
              if (openDiscordModal) {
                openDiscordModal();
              } else {
                const url = "https://discord.com/users/1571213717633237003";
                void openUrl(url).catch(() => undefined);
              }
            }}
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
          </IconButton>
          <Button
            compact
            variant="secondary"
            icon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => setAddDialogOpen(true)}
          >
            Custom
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-2 border-b border-[var(--border-subtle)] pb-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            ariaLabel="Filter games"
            value={selectedFilter}
            onChange={handleFilterChange}
            options={[
              { value: "live", label: `Live (${liveQuests.length})` },
              { value: "active", label: `Queue (${pinnedGames.length})` },
              { value: "popular", label: "Popular" },
              { value: "all", label: `All (${catalogTotal ? catalogTotal.toLocaleString() : "…"})` },
            ]}
          />
          {showLifecycleFilters && (
            <div
              role="group"
              aria-label="Quest lifecycle"
              className="flex flex-nowrap items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-0.5"
            >
              {(
                [
                  ["all", "All", liveQuests.length],
                  ["active", "Active", activeLive.length],
                  ["ending", "Ending Soon", endingSoonLive.length],
                  ["completed", "Completed", completedLive.length],
                ] as const
              ).map(([value, label, count]) => {
                const selected = lifecycleFilter === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setLifecycleFilter(value);
                      setCurrentPage(1);
                    }}
                    className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.06em] tabular-nums transition-colors ${
                      selected
                        ? "bg-[var(--accent)] text-[var(--accent-text)]"
                        : "text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span>{label}</span>
                    <span className={selected ? "text-current opacity-80" : "text-[var(--text-tertiary)]"}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="h-4 w-px bg-[var(--border-subtle)] mx-0.5 hidden sm:block" />
          <button
            type="button"
            aria-pressed={autoPlayableOnly}
            onClick={() =>
              toggleStoredFlag(AUTO_PLAYABLE_STORAGE_KEY, !autoPlayableOnly, setAutoPlayableOnly)
            }
            title="Show only quests LunarQuest can automate"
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
            title="Show only video quests"
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.06em] transition-colors ${
              videoOnly
                ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--text-inverted)]"
                : "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-tertiary)] hover:border-[var(--border-strong)] hover:text-[var(--text-secondary)]"
            }`}
          >
            <Film className="h-3 w-3" />
            <span>Video</span>
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-2 font-mono text-[10px] text-[var(--text-tertiary)]">
          {isLiveView && lastSyncedAt && (
            <span className="hidden whitespace-nowrap tabular-nums text-[var(--text-tertiary)] lg:inline">
              Last synced {new Date(lastSyncedAt).toLocaleTimeString()}
            </span>
          )}
          <span className="whitespace-nowrap tabular-nums">
            {filteredGames.length > 0 ? startIndex + 1 : 0}–{Math.min(startIndex + pageSize, filteredGames.length)} of{" "}
            {filteredGames.length.toLocaleString()}
          </span>
          <span className="text-[var(--border-strong)]">/</span>
          <span className="whitespace-nowrap uppercase">
            {userPlatform === "darwin" ? "macOS" : userPlatform === "win32" ? "Windows" : "Linux"}
          </span>
        </div>
      </div>
    </div>

    <div className="flex-1 overflow-y-auto pt-3 pb-8 pr-1 space-y-4">
      {pageGames.length > 0 ? (
        <div className="quest-catalog-grid grid grid-cols-1 gap-3.5 md:grid-cols-2 min-[1500px]:grid-cols-3">
          {pageGames.map((game, index) => {
            const selectedExec = selectedExecs[game.id];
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
            const isIpcActive = Boolean(
              activeIpcFallback && String(activeIpcFallback.app_id) === game.id
            );
            // Canonical app id is the single source of truth for a running session. Executable
            // names and the normalized title are only fallbacks for legacy/custom records, so a
            // card can never remain stuck on "Start via IPC" while the banner shows progress.
            const gameTitle = normalizedTitle(game.name);
            const appRecord = activeRecords.find((record) => String(record.app_id) === game.id);
            const isCurrentlyActive =
              isIpcActive ||
              Boolean(appRecord) ||
              activeExecNames.has(targetExec) ||
              activeExecNames.has(displayExec) ||
              activeRecords.some(
                (record) =>
                  (gameTitle.length > 1 && normalizedTitle(record.game_name) === gameTitle) ||
                  game.executables.some(
                    (executable) =>
                      displayExecName(executable.name) === displayExecName(record.exec_name)
                  )
              );
            const isPinned = Boolean(pinnedGameIds?.has(gameKey(game)));
            const activeRecord =
              appRecord ??
              activeRecords.find(
                (record) =>
                  record.exec_name === targetExec ||
                  displayExecName(record.exec_name) === displayExec ||
                  record.game_name === game.name ||
                  (gameTitle.length > 1 && normalizedTitle(record.game_name) === gameTitle)
              );
            const sessionStartedAt = isIpcActive
              ? activeIpcFallback?.started_at
              : activeRecord?.launched_at;
            const sessionDurationSeconds = isIpcActive
              ? activeIpcFallback?.duration_seconds ?? questDurationSeconds
              : activeRecord?.duration_seconds ?? durationFor(game, questDurationSeconds);
            const pickerOpen = pickerGameId === game.id;
            const isVideo = isVideoQuest(game);
            const normalized = normalizeQuestTitle(game, gamesById);
            const isCompleted = completionKeys.has(questCompletionKey(game));
            const endingSoon = !isCompleted && isQuestEndingSoon(game.endsAt);
            const lifecycleBadge = isCompleted
              ? "Completed"
              : endingSoon
                ? formatQuestCountdown(game.endsAt)
                : formatQuestEnd(game.endsAt);

            return (
              <article
                key={gameKey(game)}
                style={{ animationDelay: `${Math.min(index, 8) * 22}ms` }}
                data-spotlight
                className={`catalog-card quest-card relative flex min-w-0 flex-col justify-between overflow-hidden rounded-[var(--window-radius)] border p-3.5 transition-all ${
                  isCurrentlyActive
                    ? "is-running border-[color-mix(in_srgb,var(--success)_32%,var(--border-subtle))] bg-[color-mix(in_srgb,var(--success)_5%,var(--surface-raised))]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-raised)] hover:border-[var(--accent-line)] hover:bg-[var(--surface-raised-2)]"
                }`}
              >
                <div>
                  <div className="-mx-3.5 -mt-3.5 mb-3 rounded-t-[calc(var(--window-radius)-1px)] border-b border-[var(--border-subtle)] bg-[radial-gradient(120%_140%_at_14%_0%,var(--accent-soft),transparent_62%)] px-3.5 pb-3 pt-3.5">
                    <div className="flex min-w-0 items-start gap-3">
                      <GameBadge
                        name={normalized.title}
                        iconUrl={resolveGameIcon(game)}
                        appId={game.id}
                        size={46}
                        className="relative shrink-0 rounded-[10px] shadow-sm"
                      />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-1.5">
                        <h2 className="truncate text-[13px] font-semibold text-[var(--text-primary)]" title={normalized.title}>
                          {normalized.title}
                        </h2>
                        {game.questReward && (
                          <span
                            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-[var(--text-primary)]"
                            title={game.questReward}
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-[var(--warning)]" />
                            <span className="max-w-[90px] truncate">{game.questReward}</span>
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                        <span className="truncate">
                          {normalized.subtitle || game.category || "Discord campaign"}
                        </span>
                        {lifecycleBadge && (
                          <span
                            className={`shrink-0 whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.06em] tabular-nums ${
                              isCompleted
                                ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--text-inverted)]"
                                : endingSoon
                                  ? "border-[var(--border-strong)] text-[var(--text-primary)]"
                                  : "border-transparent text-[var(--text-tertiary)]"
                            }`}
                          >
                            {lifecycleBadge}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  </div>

                  {isVideo && (
                    <div className="mt-3 flex flex-col gap-2">
                      <div className="flex items-center gap-2 rounded-[calc(var(--control-radius)-1px)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2.5 py-1.5 font-mono text-[9.5px] text-[var(--text-secondary)]">
                        <Film className="h-3 w-3 shrink-0 text-[var(--text-tertiary)]" />
                        Video / Stream quest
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

                  {!isVideo && (
                    <div className="mt-2.5">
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
                        className="flex w-full min-w-0 items-center justify-between gap-2 rounded-[calc(var(--control-radius)-1px)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2.5 py-1 text-left transition-colors hover:border-[var(--border-strong)]"
                      >
                        <span className="flex min-w-0 items-center gap-1.5 font-mono text-[9.5px] text-[var(--text-secondary)]">
                          {isIpcFallback ? (
                            <Radio className="h-3 w-3 shrink-0 text-[var(--text-tertiary)]" />
                          ) : (
                            <Terminal className="h-3 w-3 shrink-0 text-[var(--text-tertiary)]" />
                          )}
                          <span className="truncate select-text" title={targetExec || support.detail}>
                            {displayExec}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[8.5px] text-[var(--text-tertiary)]">
                          Change
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-3">
                  {sessionStartedAt && (
                    <SessionTimer startedAt={sessionStartedAt} durationSeconds={sessionDurationSeconds} />
                  )}

                  <div className={isVideo ? "hidden" : "flex items-center gap-1.5"}>
                    {isIpcActive ? (
                      <Button
                        compact
                        variant="danger"
                        className="flex-1"
                        icon={<Square className="h-3 w-3 fill-current" />}
                        onClick={() => {
                          void onStopIpcFallback();
                        }}
                      >
                        Stop session
                      </Button>
                    ) : isIpcFallback ? (
                      <Button
                        compact
                        variant={isLiveView ? "primary" : "secondary"}
                        className="flex-1"
                        icon={<Radio className="h-3 w-3" />}
                        onClick={() => {
                          void startIpcFromCatalog(game);
                        }}
                      >
                        Start quest
                      </Button>
                    ) : (
                      <Button
                        compact
                        variant={isCurrentlyActive ? "danger" : isLiveView ? "primary" : "secondary"}
                        className="flex-1"
                        icon={
                          isCurrentlyActive ? (
                            <Square className="h-3 w-3 fill-current" />
                          ) : (
                            <Play className="h-3 w-3" />
                          )
                        }
                        onClick={() =>
                          isCurrentlyActive
                            ? void onStopGame?.(targetExec)
                            : void startNativeFromCatalog(game, targetExec)
                        }
                        title={
                          game.processOnly
                            ? "Process presence only. Discord may require actual browser usage to credit this quest."
                            : undefined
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
                          <BookmarkCheck className="h-3.5 w-3.5 text-[var(--success)]" />
                        ) : (
                          <Bookmark className="h-3.5 w-3.5" />
                        )
                      }
                      title={isPinned ? "Remove from queue" : "Add to queue"}
                    >
                      {isPinned ? "Queued" : "Queue"}
                    </Button>
                    {onToggleQuestComplete && game.isLiveQuest && !isQuestExpired(game.endsAt) && (
                      <IconButton
                        label={isCompleted ? `Re-open ${normalized.title}` : `Mark ${normalized.title} complete`}
                        tooltip={isCompleted ? "Mark incomplete" : "Mark complete"}
                        onClick={() => onToggleQuestComplete(game)}
                        className={isCompleted ? "text-[var(--text-primary)]" : undefined}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      </IconButton>
                    )}
                    <IconButton
                      label={`Inspect executables`}
                      tooltip={`${totalCount} executable${totalCount === 1 ? "" : "s"}`}
                      onClick={() => setSelectedGameForExecModal(game)}
                    >
                      <Layers className="h-3.5 w-3.5" />
                    </IconButton>
                    {!game.processOnly && (
                      <IconButton
                        label={`Open in LARP Studio`}
                        tooltip="LARP Studio"
                        onClick={() => onSelectForIpc(game)}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                      </IconButton>
                    )}
                  </div>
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
          <p className="mx-auto mt-1 max-w-md text-[11px] leading-5 text-[var(--text-secondary)] orbit-keep-prose">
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
            {launchExecutables(pickerGame, userPlatform).length > 0 && (
              <div className="px-1.5 pb-1 pt-1 font-mono text-[7.5px] uppercase tracking-[0.09em] text-[var(--text-tertiary)]">
                Discord manifest · process + IPC
              </div>
            )}
            {launchExecutables(pickerGame, userPlatform).map((executable) => {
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
                const isHostNative = executable.os === userPlatform;
                const isProtected =
                  isAntiCheatProtected(executable.name) ||
                  isAntiCheatProtected(selectedGameForExecModal.name);
                const isEmulatedWin32 =
                  executable.os === "win32" &&
                  userPlatform !== "win32" &&
                  !isProtected;
                const canSpawn = (isHostNative || isEmulatedWin32) && !isProtected;
                const canIpcFallback = !canSpawn;
                const ipcActive =
                  Boolean(activeIpcFallback && String(activeIpcFallback.app_id) === selectedGameForExecModal.id);
                const execRunning = canSpawn
                  ? activeRecords.some(
                      (record) =>
                        String(record.app_id) === selectedGameForExecModal.id ||
                        record.exec_name === executable.name ||
                        displayExecName(record.exec_name) === displayExecName(executable.name)
                    ) ||
                    activeExecNames.has(executable.name) ||
                    activeExecNames.has(displayExecName(executable.name))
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
                        {isHostNative ? (
                          <span className="font-mono text-[8.5px] uppercase text-[var(--text-primary)]">Native</span>
                        ) : isEmulatedWin32 ? (
                          <span className="font-mono text-[8.5px] uppercase text-[var(--text-primary)]">
                            Win32 path emulation
                          </span>
                        ) : canIpcFallback ? (
                          <span className="font-mono text-[8.5px] uppercase text-[var(--text-tertiary)]">
                            IPC only · protected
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
                      variant={execRunning ? "ghost" : canSpawn ? "primary" : "secondary"}
                      disabled={execRunning}
                      onClick={() => {
                        if (canSpawn) {
                          void onLaunchGame(selectedGameForExecModal, executable.name);
                        } else {
                          void onStartIpcFallback(selectedGameForExecModal);
                        }
                        setSelectedGameForExecModal(null);
                      }}
                    >
                      {execRunning ? "Running" : canSpawn ? "Launch" : "Launch via IPC"}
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
                <p className="mt-0.5 text-[9.5px] text-[var(--text-tertiary)] orbit-keep-prose">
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
              <p className="mt-2 text-[9.5px] leading-4 text-[var(--text-tertiary)] orbit-keep-prose">{scanError}</p>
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
