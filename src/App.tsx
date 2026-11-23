import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  BookOpen,
  DownloadCloud,
  History,
  LifeBuoy,
  Monitor,
  Moon,
  Plus,
  RefreshCw,
  Scale,
  Search,
  Settings2,
  Shield,
  Sparkles,
  Square,
  Sun,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { AppCommand } from "./app/commands";
import { isViewId, VIEWS } from "./app/views";
import { QuestCatalog, type QueueState } from "./components/QuestCatalog";
import { AppShell } from "./components/shell/AppShell";
import type { SettingsSection } from "./components/shell/SettingsDialog";
import { ToastViewport, useToasts } from "./components/ui/Toast";
import {
  isLeaderboardOptedIn,
  sendTelemetryHeartbeat,
  checkSecurityBanStatus,
  getMachineUsername,
  setMachineUsername,
  getDeviceId,
  getErasureToken,
} from "./lib/telemetry";
import { fetchIdentityStatus } from "./lib/recoveryApi";

import { BannedModal } from "./components/shell/BannedModal";

// Secondary views and heavy dialogs are split into their own chunks and fetched on demand.
const ActiveQuestBar = lazy(() =>
  import("./components/ActiveQuestBar").then((module) => ({ default: module.ActiveQuestBar }))
);
const ChangelogModal = lazy(() =>
  import("./components/ChangelogModal").then((module) => ({ default: module.ChangelogModal }))
);
const DiscordSupportModal = lazy(() =>
  import("./components/DiscordSupportModal").then((module) => ({ default: module.DiscordSupportModal }))
);
const LeaderboardHub = lazy(() =>
  import("./components/LeaderboardHub").then((module) => ({ default: module.LeaderboardHub }))
);
const LarpStudio = lazy(() =>
  import("./components/LarpStudio").then((module) => ({ default: module.LarpStudio }))
);
const LegalDocsModal = lazy(() =>
  import("./components/LegalDocsModal").then((module) => ({ default: module.LegalDocsModal }))
);
const OnboardingModal = lazy(() =>
  import("./components/OnboardingModal").then((module) => ({ default: module.OnboardingModal }))
);
const RunnersHub = lazy(() =>
  import("./components/RunnersHub").then((module) => ({ default: module.RunnersHub }))
);
const SystemDiagnostics = lazy(() =>
  import("./components/SystemDiagnostics").then((module) => ({ default: module.SystemDiagnostics }))
);
const SetupGuide = lazy(() =>
  import("./components/SetupGuide").then((module) => ({ default: module.SetupGuide }))
);
const UpdateModal = lazy(() =>
  import("./components/UpdateModal").then((module) => ({ default: module.UpdateModal }))
);
const VideoQuestHub = lazy(() =>
  import("./components/VideoQuestHub").then((module) => ({ default: module.VideoQuestHub }))
);
const CommandPalette = lazy(() =>
  import("./components/shell/CommandPalette").then((module) => ({ default: module.CommandPalette }))
);
const SettingsDialog = lazy(() =>
  import("./components/shell/SettingsDialog").then((module) => ({ default: module.SettingsDialog }))
);
import { Button } from "./components/ui/Button";
import { UpdateToast } from "./components/UpdateToast";
import { useUpdater } from "./hooks/useUpdater";
import { getAppVersion, useAppVersion } from "./lib/appVersion";
import { POPULAR_QUEST_GAMES } from "./data/popularQuests";
import { BROWSER_PRESENCE_PROFILES } from "./data/browserProfiles";
import { toErrorMessage } from "./lib/errors";
import { buildSupportDiagnostics } from "./lib/supportDiagnostics";
import { normalizePlatform, resolveLaunch } from "./lib/executables";
import { subscribeToMenuCommands, subscribeToVideoCompletions } from "./platform/nativeWindow";
import { usePlatform } from "./platform/PlatformProvider";
import { LAST_VIEW_STORAGE_KEY } from "./platform/preferences";
import { useHotkeys } from "./platform/useHotkeys";
import {
  ActiveGameRecord,
  AppSettings,
  CustomGameRecord,
  DetectableGame,
  DiscordClientReport,
  DiscordIpcStatus,
  GameConflict,
  GameEntry,
  IpcFallbackRecord,
  SystemDiagnosticInfo,
  UserState,
  ViewId,
} from "./types";
import { questAudio } from "./utils/audioChime";
import { durationFor, gameKey, orbsFromReward } from "./lib/games";
import {
  isQuestCompleted,
  isQuestExpired,
  loadQuestCompletionStore,
  markQuestCompleted,
  normalizedTitle,
  questCompletionKey,
  toggleQuestCompleted,
  type QuestCompletionStore,
} from "./lib/activeQuests";
import { resolveGameIcon } from "./lib/icons";
import { recordLocalCompletion } from "./lib/ledger";
import { initializeCompliance, isAppBlocked, isFeatureDisabled, useCompliance } from "./lib/compliance";

// 15-minute quest + 2m30s buffer for Discord's batched heartbeat (the first tick can take ~90s).
const DEFAULT_QUEST_DURATION_SECONDS = 15 * 60; // 15:00 exact standard quest length

const DEFAULT_SETTINGS: AppSettings = {
  questDurationSeconds: DEFAULT_QUEST_DURATION_SECONDS,
  customRegistryUrl: null,
  autoSyncRegistry: true,
  safePace: true,
  releaseChannel: "stable",
  runnerOverlay: "auto",
};

const EMPTY_USER_STATE: UserState = {
  schemaVersion: 1,
  pinnedGameIds: [],
  customGames: [],
  ledger: [],
};

function customGameToEntry(game: CustomGameRecord): GameEntry {
  return {
    id: game.id || gameKey({ id: "", name: game.name }),
    name: game.name,
    category: game.category || "Custom Entry",
    executables: game.executables,
    questDurationSeconds: game.questDurationSeconds ?? undefined,
    isPopular: false,
    isCustom: true,
  };
}

function mergeCustomGames(previous: GameEntry[], customs: CustomGameRecord[]): GameEntry[] {
  if (customs.length === 0) return previous;
  const entries = customs.map(customGameToEntry);
  const existing = new Set(previous.map((game) => game.name.toLowerCase().trim()));
  return [...entries.filter((entry) => !existing.has(entry.name.toLowerCase().trim())), ...previous];
}

function loadLastView(): ViewId {
  try {
    const saved = localStorage.getItem(LAST_VIEW_STORAGE_KEY);
    return saved && isViewId(saved) ? saved : "catalog";
  } catch {
    return "catalog";
  }
}

/** A slot runs its configured duration plus a short clean-up margin before the next starts. */
const QUEUE_GAP_MS = 3_000;
const FORCE_PARALLEL_KEY = "lunarquest_force_parallel";
const IPC_SLOT_STORAGE_KEY = "lunarquest_ipc_slot_v1";

/** Natural completion tail (+5s to +15s) so sessions never stop on an exact robotic mark. */
function safePaceJitterSeconds(): number {
  return 5 + Math.floor(Math.random() * 11);
}

/** Natural transition pause (5s to 12s) between sequential queue slots. */
function safePaceCooldownSeconds(): number {
  return 5 + Math.floor(Math.random() * 8);
}

/** Apply Safe Pace jitter to a finite session; continuous (0) sessions are left untouched. */
function withSafePaceDuration(baseSeconds: number, safePace: boolean): number {
  if (!safePace || baseSeconds <= 0) return baseSeconds;
  return baseSeconds + safePaceJitterSeconds();
}

function queueDwellMs(durationSeconds: number): number {
  // 0 = continuous: hold this slot until the user stops the queue.
  return durationSeconds > 0 ? (durationSeconds + 5) * 1000 : 0;
}

function loadForceParallel(): boolean {
  try {
    return localStorage.getItem(FORCE_PARALLEL_KEY) === "true";
  } catch {
    return false;
  }
}

/** Stable-ish structural comparison for small IPC payloads (avoids poll-driven re-renders). */
function samePayload(a: unknown, b: unknown): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

/** Run non-critical work only after the first frame has painted. */
function runAfterFirstPaint(task: () => void) {
  const idle = (window as Window & {
    requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  }).requestIdleCallback;
  if (typeof idle === "function") {
    idle(task, { timeout: 1500 });
  } else {
    window.setTimeout(task, 180);
  }
}

interface QueueControl {
  cancelled: boolean;
  timer: number | null;
  wake: (() => void) | null;
  skip: boolean;
}

type QueueSession = { kind: "native"; execName: string } | { kind: "ipc" };

export const App: React.FC = () => {
  const platform = usePlatform();
  const [activeView, setActiveView] = useState<ViewId>(loadLastView);
  const [games, setGames] = useState<GameEntry[]>(() => [
    ...POPULAR_QUEST_GAMES,
    ...BROWSER_PRESENCE_PROFILES,
  ]);
  const [activeQuests, setActiveQuests] = useState<GameEntry[]>(() =>
    POPULAR_QUEST_GAMES.filter((game) => game.isLiveQuest)
  );
  const [isRefreshingActive, setIsRefreshingActive] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [completionStore, setCompletionStore] = useState<QuestCompletionStore>(() =>
    loadQuestCompletionStore()
  );
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [isBanned, setIsBanned] = useState(false);
  const [catalogTotal, setCatalogTotal] = useState<number | null>(null);
  const catalogLoadingRef = useRef(false);
  const catalogBootstrapRef = useRef(false);
  const [activeGames, setActiveGames] = useState<ActiveGameRecord[]>([]);
  const compliance = useCompliance();
  const [ipcStatus, setIpcStatus] = useState<DiscordIpcStatus | null>(null);
  const [systemInfo, setSystemInfo] = useState<SystemDiagnosticInfo | null>(null);

  const [isLegalModalOpen, setIsLegalModalOpen] = useState(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const appVersion = useAppVersion();
  const [isDiscordModalOpen, setIsDiscordModalOpen] = useState(false);
  const [supportInitialType, setSupportInitialType] = useState<"game_request" | "bug_report" | "appeal">("game_request");
  const [isOnboardingModalOpen, setIsOnboardingModalOpen] = useState(false);
  const [isChangelogModalOpen, setIsChangelogModalOpen] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>("appearance");
  const [pendingClaimCode, setPendingClaimCode] = useState<string | null>(null);
  const [addGameOpen, setAddGameOpen] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [isConnectingIpc, setIsConnectingIpc] = useState(false);
  const [isFetchingRemote, setIsFetchingRemote] = useState(false);
  const [isRefreshingDiagnostics, setIsRefreshingDiagnostics] = useState(false);
  const [selectedIpcGame, setSelectedIpcGame] = useState<GameEntry | null>(null);
  const [conflicts, setConflicts] = useState<GameConflict[]>([]);
  const [ipcFallback, setIpcFallback] = useState<IpcFallbackRecord | null>(null);
  const [discordOnline, setDiscordOnline] = useState(false);
  const [clientReport, setClientReport] = useState<DiscordClientReport | null>(null);
  const [preferredSocketSlot, setPreferredSocketSlotState] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem(IPC_SLOT_STORAGE_KEY);
      if (raw === null) return null;
      const parsed = Number(raw);
      return Number.isInteger(parsed) && parsed >= 0 && parsed <= 9 ? parsed : null;
    } catch {
      return null;
    }
  });
  const [advisorArmed, setAdvisorArmed] = useState(false);
  const [advisorDismissed, setAdvisorDismissed] = useState(false);
  const [queue, setQueue] = useState<QueueState | null>(null);
  const [forceParallel, setForceParallelState] = useState<boolean>(loadForceParallel);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  // The updater follows the persisted channel: switching Stable ↔ Beta re-routes the feed
  // immediately (and the startup/periodic checks re-arm for the new channel).
  const updater = useUpdater({
    channel: settings.releaseChannel === "beta" ? "beta" : "stable",
    deviceId: settings.deviceId ?? null,
  });
  const [userState, setUserState] = useState<UserState>(EMPTY_USER_STATE);
  const queueControl = useRef<QueueControl | null>(null);
  const audioEnabled = questAudio.isEnabled();
  const pinnedKeySet = useMemo(() => new Set(userState.pinnedGameIds), [userState.pinnedGameIds]);
  const activeExecNames = useMemo(
    () => new Set(activeGames.map((game) => game.exec_name)),
    [activeGames]
  );

  const { toasts, push: showToast, dismiss: dismissToast } = useToasts();

  const ledgerAppIds = useMemo(
    () => new Set(userState.ledger.map((entry) => String(entry.appId))),
    [userState.ledger]
  );

  // Single completion projection consumed by the Live quests view. Manual/timer records win,
  // explicit re-opens override ledger entries, and the ledger still marks finished IPC sessions.
  const completedQuestKeys = useMemo(() => {
    const completed = new Set<string>();
    const seen = new Set<string>();
    for (const game of [...activeQuests, ...games]) {
      const key = gameKey(game);
      if (seen.has(key)) continue;
      seen.add(key);
      if (isQuestCompleted(game, completionStore, ledgerAppIds)) {
        completed.add(questCompletionKey(game));
      }
    }
    return completed;
  }, [activeQuests, games, completionStore, ledgerAppIds]);

  const handleToggleQuestComplete = useCallback(
    (game: GameEntry) => {
      const next = toggleQuestCompleted(game);
      setCompletionStore(next);
      const completed = isQuestCompleted(game, next, ledgerAppIds);
      showToast(
        completed ? `Marked "${game.name}" as completed.` : `Re-opened "${game.name}" quest.`,
        completed ? "success" : "info"
      );
    },
    [ledgerAppIds, showToast]
  );

  const handleQuestCompleted = useCallback(
    (appId: string) => {
      const game =
        activeQuests.find((quest) => String(quest.id) === String(appId)) ??
        games.find((entry) => String(entry.id) === String(appId));
      if (!game) return;
      setCompletionStore(markQuestCompleted(game));
    },
    [activeQuests, games]
  );

  // Real video-quest completions arrive from the bundled extension over the local loopback
  // bridge. Match the reported app id or title to a catalog entry and mark it complete.
  useEffect(() => {
    return subscribeToVideoCompletions((payload) => {
      const appId = (payload.appId || "").trim();
      const normalized = normalizedTitle(payload.title || "");
      const haystack = normalizedTitle(`${payload.title || ""} ${payload.key || ""}`);
      const pool = [...activeQuests, ...games];
      const byName = (entry: GameEntry) => {
        const name = normalizedTitle(entry.name);
        if (name && name === normalized) return true;
        const quest = entry.questTitle ? normalizedTitle(entry.questTitle) : "";
        if (quest && quest === normalized) return true;
        // Fallback: the Discord card headline/text often wraps the catalog name.
        if (name.length >= 4 && haystack.includes(name)) return true;
        return quest.length >= 4 && haystack.includes(quest);
      };
      const game =
        (appId ? pool.find((entry) => String(entry.id) === appId) : undefined) ??
        (normalized || haystack ? pool.find(byName) : undefined);
      if (!game) return;
      setCompletionStore(markQuestCompleted(game));
      showToast(`Video quest completed: "${game.name}"`, "success");
    });
  }, [activeQuests, games, setCompletionStore, showToast]);

  const viewFeature = (view: ViewId): Parameters<typeof isFeatureDisabled>[0] | null => {
    if (view === "video") return "video_quests";
    if (view === "larp") return "larp_studio";
    if (view === "leaderboard") return "leaderboard";
    if (view === "runners") return "runners";
    if (view === "diagnostics") return "diagnostics";
    return null;
  };

  const navigate = useCallback((view: ViewId) => {
    const feature = viewFeature(view);
    if (feature && isFeatureDisabled(feature)) {
      showToast("That module is unavailable under the current compliance manifest.", "info");
      return;
    }
    setActiveView(view);
    try {
      localStorage.setItem(LAST_VIEW_STORAGE_KEY, view);
    } catch {
      // View persistence is best-effort.
    }
  }, [showToast]);

  useEffect(() => {
    const feature = viewFeature(activeView);
    if (feature && isFeatureDisabled(feature)) {
      setActiveView("catalog");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView, compliance.disabledFeatures.join(",")]);

  const openSettings = useCallback((section: SettingsSection = "appearance") => {
    setSettingsSection(section);
    setIsSettingsOpen(true);
  }, []);

  const openPalette = useCallback(() => setIsPaletteOpen(true), []);

  const persistUserState = useCallback(
    async (next: UserState) => {
      setUserState(next);
      try {
        const saved = await invoke<UserState>("save_user_state", { state: next });
        setUserState(saved);
      } catch (error) {
        showToast(`Could not save local library: ${toErrorMessage(error)}`, "error");
      }
    },
    [showToast]
  );

  const handleSaveSettings = useCallback(
    async (next: AppSettings) => {
      const saved = await invoke<AppSettings>("save_app_settings", { settings: next });
      setSettings(saved);
      if (saved.soundEnabled !== undefined) {
        questAudio.setEnabled(saved.soundEnabled);
      }
      if (saved.machineUsername) {
        localStorage.setItem("lunarquest_machine_username", saved.machineUsername);
        localStorage.setItem("lunarquest_leaderboard_handle", saved.machineUsername);
      }
      if (saved.deviceId) {
        localStorage.setItem("lunarquest_device_id", saved.deviceId);
        localStorage.setItem("lunarquest_client_device_id", saved.deviceId);
      }
      if (saved.erasureToken) {
        localStorage.setItem("lunarquest_client_erasure_token", saved.erasureToken);
        localStorage.setItem("lunarquest_erasure_token", saved.erasureToken);
      }
      if (saved.leaderboardOptIn !== undefined) {
        const val = saved.leaderboardOptIn ? "true" : "false";
        localStorage.setItem("lunarquest_leaderboard_optin", val);
        localStorage.setItem("lunarquest_leaderboard_opt_in", val);
      }
      return saved;
    },
    []
  );

  const refreshUserState = useCallback(async () => {
    try {
      const state = await invoke<UserState>("get_user_state");
      setUserState(state);
      setGames((previous) => mergeCustomGames(previous, state.customGames));
    } catch (error) {
      console.warn("Could not reload the local library:", error);
    }
  }, []);

  const handleTogglePin = useCallback(
    (game: GameEntry) => {
      const key = gameKey(game);
      const pinned = userState.pinnedGameIds.includes(key);
      const nextIds = pinned
        ? userState.pinnedGameIds.filter((id) => id !== key)
        : [...userState.pinnedGameIds, key];
      void persistUserState({ ...userState, pinnedGameIds: nextIds });
    },
    [persistUserState, userState]
  );

  const refreshActiveGames = useCallback(async () => {
    try {
      const records = await invoke<ActiveGameRecord[]>("get_active_emulated_games");
      setActiveGames((previous) => (samePayload(previous, records) ? previous : records));
    } catch (error) {
      console.error("Failed to query active games:", error);
    }
  }, []);

  const refreshIpcStatus = useCallback(async () => {
    try {
      const status = await invoke<DiscordIpcStatus>("get_discord_ipc_status");
      setIpcStatus((previous) => (samePayload(previous, status) ? previous : status));
    } catch (error) {
      console.error("Failed to query IPC status:", error);
    }
  }, []);

  const refreshSystemInfo = useCallback(async () => {
    try {
      setIsRefreshingDiagnostics(true);
      const info = await invoke<SystemDiagnosticInfo>("get_system_diagnostic_info");
      setSystemInfo(info);
    } catch (error) {
      console.error("Failed to query system info:", error);
    } finally {
      setIsRefreshingDiagnostics(false);
    }
  }, []);

  const refreshConflicts = useCallback(async () => {
    try {
      const active = await invoke<GameConflict[]>("get_active_game_conflicts");
      const next = Array.isArray(active) ? active : [];
      setConflicts((previous) => (samePayload(previous, next) ? previous : next));
    } catch (error) {
      console.error("Failed to query active game conflicts:", error);
    }
  }, []);

  const refreshIpcFallback = useCallback(async () => {
    try {
      const session = await invoke<IpcFallbackRecord | null>("get_ipc_fallback");
      const next = session ?? null;
      setIpcFallback((previous) => (samePayload(previous, next) ? previous : next));
    } catch (error) {
      console.error("Failed to query IPC fallback session:", error);
    }
  }, []);

  const refreshDiscordStatus = useCallback(async () => {
    try {
      const report = await invoke<DiscordClientReport>("get_discord_clients");
      setClientReport((previous) => (samePayload(previous, report) ? previous : report));
      setDiscordOnline(report.anyRunning || report.availableSlots.length > 0 || report.arpcPorts.length > 0);
    } catch (error) {
      // Fall back to the boolean probe on older/partial runtimes.
      try {
        const online = await invoke<boolean>("check_discord_desktop");
        setDiscordOnline(Boolean(online));
      } catch {
        console.error("Failed to probe Discord desktop:", error);
      }
    }
  }, []);

  const setPreferredSocketSlot = useCallback((slot: number | null) => {
    setPreferredSocketSlotState(slot);
    try {
      if (slot === null) {
        localStorage.removeItem(IPC_SLOT_STORAGE_KEY);
      } else {
        localStorage.setItem(IPC_SLOT_STORAGE_KEY, String(slot));
      }
    } catch {
      // Persistence is best-effort.
    }
  }, []);

  const hostPlatform = normalizePlatform(platform.actualOs);

  // Fetch the signed rights-holder compliance manifest once at startup. It contains public
  // configuration only; the cached copy keeps a known block enforced while offline.
  useEffect(() => {
    void initializeCompliance();
  }, []);

  const blockedKey = compliance.blockedAppIds.join(",");
  const visibleGames = useMemo(() => {
    // Browser presence profiles are not part of Discord's detectable-game feed, and a full
    // catalog import replaces `games`. Re-attach them on every render so they stay searchable.
    const present = new Set(games.map((game) => game.id));
    const merged = [
      ...games,
      ...BROWSER_PRESENCE_PROFILES.filter((profile) => !present.has(profile.id)),
    ];
    return merged.filter((game) => !isAppBlocked(game.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [games, blockedKey]);
  const visibleActiveQuests = useMemo(
    () => activeQuests.filter((quest) => !isAppBlocked(quest.id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeQuests, blockedKey]
  );

  const wrapperClient = clientReport?.clients.find((client) => client.kind === "wrapper") ?? null;
  const wrapperOnly = Boolean(
    wrapperClient && clientReport?.wrapperRunning && !clientReport?.nativeRunning
  );
  const arpcActive = Boolean(
    clientReport && (clientReport.arpcSocketAvailable || clientReport.arpcPorts.length > 0)
  );
  const compatibilityNotice =
    wrapperOnly && advisorArmed && !advisorDismissed && wrapperClient
      ? arpcActive
        ? {
            tone: "info" as const,
            title: `${wrapperClient.name} (arRPC) detected`,
            detail:
              `Running via ${wrapperClient.name} (arRPC) — Activity status works. Note: If Discord holds a 15m Desktop Quest at 0% on web-based wrappers, open stock Discord (or Discord + BetterDiscord/Vencord) alongside LunarQuest for native Quest verification.`,
          }
        : {
            tone: "warning" as const,
            title: `${wrapperClient.name} · arRPC socket closed`,
            detail:
              `${wrapperClient.name} detected, but Rich Presence (arRPC) socket is closed — enable "arRPC / Rich Presence" in ${wrapperClient.name} Settings → Vencord.`,
          }
      : null;

  const mapDetectableGames = (list: DetectableGame[]): GameEntry[] => {
    if (!Array.isArray(list)) return [];

    return list
      .filter((item) => Boolean(item && (Array.isArray(item.executables) ? item.executables.length : 0) > 0))
      .map((item) => {
        const appId = item.id;
        const iconHash = item.icon_hash || undefined;
        const iconUrl = resolveGameIcon({
          id: appId,
          icon_hash: iconHash,
        });
        const themes = Array.isArray(item.themes) ? item.themes : [];
        const category = themes.length > 0 ? themes.join(" / ") : "Discord Detectable";

        const executables = (item.executables || []).map((executable) => ({
          name: executable.name,
          os: executable.os || "win32",
          is_launcher: Boolean(executable.is_launcher),
        }));

        return {
          id: appId,
          name: item.name || "Unknown Game",
          category,
          questDurationMinutes: 15,
          isPopular: false,
          iconUrl,
          icon_hash: iconHash,
          cover_image_hash: item.cover_image_hash || undefined,
          aliases: Array.isArray(item.aliases) ? item.aliases : undefined,
          themes,
          executables,
        };
      });
  };

  // The live Discord registry is authoritative for executables. Seeded/curated entries keep their
  // display metadata, but a stale fabricated `darwin` binary must be replaced by the real list so
  // a Win32-only title correctly falls back to IPC instead of spawning a dummy macOS app.
  const mergeLiveGames = (previous: GameEntry[], incoming: GameEntry[]): GameEntry[] => {
    const liveById = new Map(incoming.map((game) => [game.id, game]));
    const updated = previous.map((game) => {
      const live = liveById.get(game.id);
      if (!live || live.executables.length === 0) return game;
      return {
        ...game,
        executables: live.executables,
        aliases: live.aliases && live.aliases.length > 0 ? live.aliases : game.aliases,
      };
    });
    const existingIds = new Set(previous.map((game) => game.id));
    const newlyAdded = incoming.filter(
      (game) => !existingIds.has(game.id) && game.executables.length > 0
    );
    return [...updated, ...newlyAdded];
  };

  // The full Discord registry can be several megabytes. Load it only when the user actually
  // browses the complete catalogue or searches, never during cold startup.
  const loadFullCatalog = useCallback(async () => {
    if (catalogLoadingRef.current || catalogLoaded) return;
    catalogLoadingRef.current = true;
    try {
      const parsed = await invoke<DetectableGame[]>("get_detectable_games", { forceRefresh: false });
      const mapped = mapDetectableGames(parsed);
      if (mapped.length > 0) {
        setGames((previous) => mergeLiveGames(previous, mapped));
        setCatalogTotal((previous) => Math.max(previous ?? 0, mapped.length));
      }
      setCatalogLoaded(true);
    } catch {
      // Offline or registry unavailable: the seeded catalogue stays usable.
    } finally {
      catalogLoadingRef.current = false;
    }
  }, [catalogLoaded]);

  const refreshCatalogTotal = useCallback(async () => {
    try {
      const total = await invoke<number>("count_detectable_games", { query: null, os: null });
      if (Number.isFinite(total) && total > 0) {
        setCatalogTotal((previous) => Math.max(previous ?? 0, total));
      }
    } catch {
      // The bundled baseline still drives the offline catalog.
    }
  }, []);

  // Cold start: report the real indexed total immediately and populate the full catalog in the
  // background. The seeded popular slice must never be mistaken for the whole 10k+ library.
  useEffect(() => {
    if (catalogBootstrapRef.current) return;
    catalogBootstrapRef.current = true;
    runAfterFirstPaint(() => {
      void refreshCatalogTotal();
      void loadFullCatalog();
    });
  }, [loadFullCatalog, refreshCatalogTotal]);

  const fetchActiveQuests = useCallback(async (forceRefresh = false) => {
    try {
      const liveQuests = await invoke<GameEntry[]>("fetch_active_quests", { forceRefresh });
      if (!Array.isArray(liveQuests)) return;
      setLastSyncedAt(Date.now());
      const usable = liveQuests.filter((quest) => !isQuestExpired(quest.endsAt));
      if (usable.length === 0) {
        // The command answered with no current campaigns (all seeds expired, feeds down).
        // Clear the bootstrap list so old popular entries never masquerade as active quests.
        setActiveQuests([]);
        return;
      }
      const normalized = usable.map((quest) => ({
        ...quest,
        executables: Array.isArray(quest.executables) ? quest.executables : [],
        isLiveQuest: true,
        isPopular: true,
        icon_hash: quest.icon_hash ?? quest.iconHash ?? undefined,
        iconUrl: resolveGameIcon({
          id: quest.id,
          iconUrl: quest.iconUrl,
          icon_hash: quest.icon_hash ?? quest.iconHash,
        }),
      }));
      setActiveQuests(normalized);
      setGames((previous) => {
        const prevById = new Map(previous.map((game) => [game.id, game]));
        const prevByName = new Map(previous.map((game) => [game.name.toLowerCase().trim(), game]));
        const liveIds = new Set(normalized.map((quest) => quest.id));
        const liveNames = new Set(normalized.map((quest) => quest.name.toLowerCase().trim()));
        const merged = normalized.map((quest) => {
          const existing = prevById.get(quest.id) || prevByName.get(quest.name.toLowerCase().trim());
          const executables =
            quest.executables.length > 0 ? quest.executables : existing?.executables ?? [];
          return {
            ...(existing ?? {}),
            ...quest,
            executables,
            isLiveQuest: true,
            isPopular: true,
          } as GameEntry;
        });
        const remaining = previous.filter(
          (game) => !liveIds.has(game.id) && !liveNames.has(game.name.toLowerCase().trim())
        );
        return [...merged, ...remaining];
      });
    } catch {
      // Offline: the compiled built-in lineup already drives the default tab.
    }
  }, []);

  const handleRefreshActiveQuests = useCallback(async () => {
    setIsRefreshingActive(true);
    try {
      await fetchActiveQuests(true);
    } finally {
      setIsRefreshingActive(false);
    }
  }, [fetchActiveQuests]);

  useEffect(() => {
    let cancelled = false;
    void invoke<AppSettings>("get_app_settings")
      .then((loaded) => {
        if (cancelled) return;
        setSettings(loaded);
        // Dual-synchronize identity and settings
        const localDevice = localStorage.getItem("lunarquest_device_id") || localStorage.getItem("lunarquest_client_device_id");
        const activeDevice = loaded.deviceId || localDevice;
        if (activeDevice) {
          localStorage.setItem("lunarquest_device_id", activeDevice);
          localStorage.setItem("lunarquest_client_device_id", activeDevice);
        }

        const localErasure = localStorage.getItem("lunarquest_client_erasure_token") || localStorage.getItem("lunarquest_erasure_token");
        const activeErasure = loaded.erasureToken || localErasure;
        if (activeErasure) {
          localStorage.setItem("lunarquest_client_erasure_token", activeErasure);
          localStorage.setItem("lunarquest_erasure_token", activeErasure);
        }

        const localUser = localStorage.getItem("lunarquest_machine_username") || localStorage.getItem("lunarquest_leaderboard_handle");
        const activeUser = loaded.machineUsername || localUser;
        if (activeUser) {
          localStorage.setItem("lunarquest_machine_username", activeUser);
          localStorage.setItem("lunarquest_leaderboard_handle", activeUser);
        }

        if (loaded.leaderboardOptIn !== undefined) {
          const val = loaded.leaderboardOptIn ? "true" : "false";
          localStorage.setItem("lunarquest_leaderboard_optin", val);
          localStorage.setItem("lunarquest_leaderboard_opt_in", val);
        }

        // Backfill missing fields into native settings
        if ((!loaded.deviceId && activeDevice) || (!loaded.erasureToken && activeErasure) || (!loaded.machineUsername && activeUser)) {
          invoke("save_app_settings", {
            settings: {
              ...loaded,
              deviceId: activeDevice || undefined,
              erasureToken: activeErasure || undefined,
              machineUsername: activeUser || undefined,
            },
          }).catch(() => undefined);
        }

        if (loaded.soundEnabled !== undefined) {
          questAudio.setEnabled(loaded.soundEnabled);
        }
        // Onboarding visibility is owned exclusively by `check_onboarding_accepted`, which keys
        // acceptance to the static legal-policy version rather than CARGO_PKG_VERSION. A newly
        // installed app version must never force this modal open again.
      })
      .catch(() => undefined);
    void invoke<UserState>("get_user_state")
      .then((loaded) => {
        if (cancelled) return;
        setUserState(loaded);
        setGames((previous) => mergeCustomGames(previous, loaded.customGames));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    // First paint only: cheap local/cached state. Everything OS- or network-bound is deferred.
    void refreshActiveGames();
    void refreshIpcStatus();
    void refreshIpcFallback();
    void refreshDiscordStatus();

    // Check local HWID lock status immediately on startup
    void invoke<boolean>("check_hardware_ban")
      .then((banned) => {
        if (banned) setIsBanned(true);
      })
      .catch(() => undefined);

    if (isLeaderboardOptedIn()) {
      void sendTelemetryHeartbeat().then(() => {
        void invoke<boolean>("check_hardware_ban")
          .then((banned) => {
            if (banned) setIsBanned(true);
          })
          .catch(() => undefined);
      });
    } else {
      void checkSecurityBanStatus().then(() => {
        void invoke<boolean>("check_hardware_ban")
          .then((banned) => {
            if (banned) setIsBanned(true);
          })
          .catch(() => undefined);
      });
    }

    invoke<boolean>("check_onboarding_accepted")
      .then((accepted) => {
        if (accepted) {
          // Backend acceptance is authoritative and keyed to the static onboarding policy
          // version, so an app update can never reopen the wizard.
          localStorage.setItem("lunarquest_eula_accepted_v1", "true");
          localStorage.setItem("lunarquest_tos_risk_accepted_v1", "true");
          setIsOnboardingModalOpen(false);
        } else {
          setIsOnboardingModalOpen(true);
        }
      })
      .catch(() => {
        const localEula = localStorage.getItem("lunarquest_eula_accepted_v1") === "true";
        const localTosRisk = localStorage.getItem("lunarquest_tos_risk_accepted_v1") === "true";
        const localPrivacy = localStorage.getItem("lunarquest_privacy_accepted_v1") === "true";
        const localAge = localStorage.getItem("lunarquest_age_eligible_v1") === "true";
        setIsOnboardingModalOpen(!localEula || !localTosRisk || !localPrivacy || !localAge);
      });

    // Defer process-table scans and remote feeds until the window has painted.
    runAfterFirstPaint(() => {
      void fetchActiveQuests(false);
      void refreshSystemInfo();
      void refreshConflicts();
      void getAppVersion()
        .then((version) => {
          showToast(`LunarQuest v${version} ready · Connected to edge ledger · Zero-token emulation`, "info");
        })
        .catch(() => undefined);
    });
  }, [
    fetchActiveQuests,
    refreshActiveGames,
    refreshIpcStatus,
    refreshIpcFallback,
    refreshDiscordStatus,
    refreshSystemInfo,
    refreshConflicts,
  ]);

  const syncEstablishedIdentity = useCallback(async () => {
    try {
      const status = await fetchIdentityStatus();
      if (status.handle && !status.handle.startsWith("lunar-")) {
        const current = getMachineUsername();
        if (!current || current.startsWith("lunar-") || current !== status.handle) {
          setMachineUsername(status.handle);
          await handleSaveSettings({
            ...settings,
            machineUsername: status.handle,
          }).catch(() => {});
          const deviceId = getDeviceId();
          const erasureToken = getErasureToken();
          await invoke("rebind_identity_vault", {
            deviceId,
            erasureToken,
            machineUsername: status.handle,
          }).catch(() => {});
          await refreshUserState().catch(() => {});
        }
      }
    } catch {}
  }, [settings, handleSaveSettings, refreshUserState]);

  // Global listener for desktop deep link handoffs (lunarquest://auth/claim?code=...)
  useEffect(() => {
    // Check if current username is temporary and sync established identity from linked providers
    const currentUsername = getMachineUsername();
    if (!currentUsername || currentUsername.startsWith("lunar-")) {
      void syncEstablishedIdentity();
    }

    // Check if cold-boot launched with pending claim code
    invoke<string | null>("get_pending_claim_code")
      .then(async (code) => {
        if (code) {
          if (code === "LINKED") {
            await syncEstablishedIdentity();
          }
          setPendingClaimCode(code);
          setSettingsSection("identity");
          setIsSettingsOpen(true);
        }
      })
      .catch(() => undefined);

    let unlisten: (() => void) | undefined;
    listen<{ code: string }>("auth://claim", async (event) => {
      const code = event.payload?.code;
      if (code) {
        if (code === "LINKED") {
          await syncEstablishedIdentity();
        }
        setPendingClaimCode(code);
        setSettingsSection("identity");
        setIsSettingsOpen(true);
      }
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => undefined);

    return () => {
      if (unlisten) unlisten();
    };
  }, [syncEstablishedIdentity]);

  // Adaptive polling: fast only while a quest is running, slow when idle, fully paused when the
  // window is hidden or minimized. No timers fire while the app is in the background. Process
  // table scans (Discord clients) and conflict detection are heavier than session state, so they
  // refresh on every second and third tick instead of every poll.
  useEffect(() => {
    const sessionActive = activeGames.length > 0 || Boolean(ipcFallback) || Boolean(queue);
    const intervalMs = sessionActive ? 3000 : 15000;
    let tickCount = 0;

    const tick = () => {
      if (document.visibilityState !== "visible") return;
      void refreshActiveGames();
      void refreshIpcStatus();
      void refreshIpcFallback();
      if (tickCount % 2 === 0) void refreshDiscordStatus();
      if (tickCount % 3 === 0) void refreshConflicts();
      tickCount += 1;
    };

    const interval = window.setInterval(tick, intervalMs);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        tickCount = 0;
        tick();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [
    activeGames.length,
    ipcFallback,
    queue,
    refreshActiveGames,
    refreshIpcStatus,
    refreshIpcFallback,
    refreshDiscordStatus,
    refreshConflicts,
  ]);

  // Local vault: Direct IPC sessions also complete into the on-disk ledger, entirely offline.
  useEffect(() => {
    const session = ipcFallback;
    if (!session || !session.duration_seconds) return;
    const durationSeconds = session.duration_seconds;
    const orbs = orbsFromReward(games.find((game) => game.id === session.app_id)?.questReward);
    let reported = false;
    const tick = async () => {
      const elapsed = Math.floor(Date.now() / 1000) - session.started_at;
      if (elapsed < durationSeconds) return;
      if (reported) return;
      reported = true;
      void recordLocalCompletion({
        key: `ipc:${session.app_id}:${session.started_at}`,
        appId: session.app_id,
        gameName: session.game_name,
        durationMinutes: durationSeconds / 60,
        orbs,
      });
      handleQuestCompleted(String(session.app_id));
      showToast(`Quest completed for "${session.game_name}".`, "success");
      // Cleanly stop the completed IPC session so it never lingers or blocks Safe Pace
      await invoke("stop_ipc_fallback").catch(() => undefined);
      setIpcFallback(null);
      await refreshIpcFallback();
      await refreshIpcStatus();
    };
    tick();
    const interval = window.setInterval(tick, 5_000);
    return () => window.clearInterval(interval);
  }, [games, ipcFallback, handleQuestCompleted, refreshIpcFallback, refreshIpcStatus, showToast]);

  const handleLaunchGame = async (game: GameEntry, execName: string) => {
    await initializeCompliance();
    if (isFeatureDisabled("quest_runner")) {
      showToast("Quest runner is unavailable under the current compliance manifest.", "error");
      return;
    }
    if (isAppBlocked(game.id)) {
      showToast(`Compliance notice: "${game.name}" is unavailable at the request of its rights holder.`, "error");
      return;
    }
    // Safe Pace Mode permits a single active session; warn before the backend rejects it.
    if (settings.safePace && (activeGames.length > 0 || ipcFallback)) {
      showToast(
        "Safe Pace Mode is on: only one game may run at a time. Stop the active session or disable it in Settings → General.",
        "info"
      );
      return;
    }
    // A native quest was started: arm the wrapper-client advisor for this session.
    setAdvisorArmed(true);

    // If the title is anti-cheat protected or has no native runner on this platform,
    // start it immediately via Direct Discord IPC instead of failing or routing to LARP Studio.
    const strategy = resolveLaunch(game, hostPlatform, execName);
    if (strategy.kind === "ipc-fallback") {
      await handleStartIpcFallback(game);
      return;
    }

    // Anti-cheat safety check: if a live protected game session is currently active,
    // gracefully route to Direct IPC mode without spawning binaries.
    if (!game.processOnly) {
      try {
        const activeAc = await invoke<string | null>("check_anti_cheat_status");
        if (activeAc) {
          showToast(
            `Active game session detected (${activeAc}) — running quest via Direct IPC to prevent conflicts.`,
            "info"
          );
          await handleStartIpcFallback(game);
          return;
        }
      } catch {
        // Backend probe fallback
      }
    }

    try {
      const appIdNum = Number.parseInt(game.id, 10) || 0;
      const durationSeconds = withSafePaceDuration(
        durationFor(game, settings.questDurationSeconds),
        settings.safePace
      );
      const result = await invoke<ActiveGameRecord>("launch_emulated_game", {
        appId: appIdNum,
        gameName: game.name,
        execName,
        durationSeconds,
        safePace: settings.safePace,
        overlayStyle: settings.runnerOverlay ?? "auto",
        artUrl: resolveGameIcon(game) ?? null,
      });
      showToast(`Emulation launched for "${game.name}".`, "success");

      // On Windows Discord Quests use native process-table detection. Sending SET_ACTIVITY over
      // discord-ipc-0 without a game SDK handshake can override/block that native quest heartbeat,
      // so native Windows launches stay pure-process. IPC-only is an explicit user choice.
      if (!game.processOnly && hostPlatform !== "win32") {
        try {
          await invoke<string>("connect_discord_ipc", {
            clientId: game.id,
            details: "Playing",
            state: game.name,
            startTimestamp: result.launched_at,
            runnerPid: result.runner_pid,
            socketSlot: preferredSocketSlot ?? undefined,
          });
        } catch (error) {
          console.warn("Auto IPC connect failed (Discord desktop may not be open):", error);
        }
      }

      await refreshActiveGames();
    } catch (error) {
      showToast(`Launch failed: ${toErrorMessage(error)}`, "error");
    }
  };

  const handleStopGame = async (execName: string) => {
    setIsStopping(true);
    try {
      await invoke("terminate_emulated_game", { execName });
      showToast(`Terminated emulation session for "${execName}".`, "success");
      // Close the IPC presence too once no other session is using it, so a stopped quest never
      // lingers in Discord and the next game starts from a clean socket.
      const remaining = await invoke<ActiveGameRecord[]>("get_active_emulated_games").catch(
        () => [] as ActiveGameRecord[]
      );
      if (remaining.length === 0 && !ipcFallback) {
        await invoke("disconnect_discord_ipc").catch(() => undefined);
      }
      await refreshActiveGames();
    } catch (error) {
      showToast(`Stop failed: ${toErrorMessage(error)}`, "error");
    } finally {
      setIsStopping(false);
    }
  };

  const handleExtendGame = async (execName: string, extraSeconds = 120) => {
    try {
      await invoke<ActiveGameRecord>("extend_emulated_game", { execName, extraSeconds });
      showToast(`Extended "${execName}" by ${Math.round(extraSeconds / 60)} minutes.`, "success");
      await refreshActiveGames();
    } catch (error) {
      showToast(`Extend failed: ${toErrorMessage(error)}`, "error");
    }
  };

  const handleStopAll = async () => {
    setIsStopping(true);
    try {
      for (const game of activeGames) {
        await invoke("terminate_emulated_game", { execName: game.exec_name });
      }
      if (ipcFallback) {
        await invoke("stop_ipc_fallback").catch(() => undefined);
        setIpcFallback(null);
      }
      // Guarantee no stale presence outlives the sessions we just terminated.
      await invoke("disconnect_discord_ipc").catch(() => undefined);
      const total = activeGames.length + (ipcFallback ? 1 : 0);
      showToast(`Terminated all ${total} active sessions.`, "success");
      await refreshActiveGames();
      await refreshIpcFallback();
      await refreshIpcStatus();
    } catch (error) {
      showToast(`Stop all failed: ${toErrorMessage(error)}`, "error");
    } finally {
      setIsStopping(false);
    }
  };

  const setForceParallel = (value: boolean) => {
    setForceParallelState(value);
    try {
      localStorage.setItem(FORCE_PARALLEL_KEY, String(value));
    } catch {
      // Persistence is best-effort.
    }
  };

  const handleStartIpcFallback = async (game: GameEntry) => {
    await initializeCompliance();
    if (isFeatureDisabled("quest_runner")) {
      showToast("Quest runner is unavailable under the current compliance manifest.", "error");
      return;
    }
    if (isAppBlocked(game.id)) {
      showToast(`Compliance notice: "${game.name}" is unavailable at the request of its rights holder.`, "error");
      return;
    }
    if (settings.safePace && (activeGames.length > 0 || ipcFallback)) {
      showToast(
        "Safe Pace Mode is on: only one game may run at a time. Stop the active session or disable it in Settings → General.",
        "info"
      );
      return;
    }
    try {
      const record = await invoke<IpcFallbackRecord>("start_ipc_fallback", {
        appId: game.id,
        gameName: game.name,
        durationSeconds: withSafePaceDuration(
          durationFor(game, settings.questDurationSeconds),
          settings.safePace
        ),
        socketSlot: preferredSocketSlot ?? undefined,
      });
      setIpcFallback(record);
      showToast(`Direct IPC active for "${game.name}".`, "info");
      await refreshIpcStatus();
      await refreshIpcFallback();
    } catch (error) {
      showToast(`IPC fallback failed: ${toErrorMessage(error)}`, "error");
    }
  };

  const handleStopIpcFallback = async () => {
    try {
      await invoke("stop_ipc_fallback");
      setIpcFallback(null);
      await refreshIpcStatus();
      await refreshIpcFallback();
    } catch (error) {
      showToast(`IPC fallback stop failed: ${toErrorMessage(error)}`, "error");
    }
  };

  const launchNativeSlot = async (
    game: GameEntry,
    execName: string,
    durationSeconds: number
  ): Promise<QueueSession> => {
    setAdvisorArmed(true);
    const result = await invoke<ActiveGameRecord>("launch_emulated_game", {
      appId: Number.parseInt(game.id, 10) || 0,
      gameName: game.name,
      execName,
      durationSeconds,
      safePace: settings.safePace,
      overlayStyle: settings.runnerOverlay ?? "auto",
      artUrl: resolveGameIcon(game) ?? null,
    });
    if (!game.processOnly && hostPlatform !== "win32") {
      try {
        await invoke<string>("connect_discord_ipc", {
          clientId: game.id,
          details: "Playing",
          state: game.name,
          startTimestamp: result.launched_at,
          runnerPid: result.runner_pid,
          socketSlot: preferredSocketSlot ?? undefined,
        });
      } catch {
        // Presence is best-effort; the runner still satisfies process detection.
      }
    }
    return { kind: "native", execName };
  };

  const launchQueueSlot = async (game: GameEntry, durationSeconds: number): Promise<QueueSession> => {
    // Browser profiles are not protected games; spawn their process regardless of anti-cheat state.
    if (!game.processOnly) {
      try {
        const activeAc = await invoke<string | null>("check_anti_cheat_status");
        if (activeAc) {
          showToast(
            `Active anti-cheat session detected (${activeAc}) — using Direct IPC mode only to prevent conflicts`,
            "info"
          );
          const record = await invoke<IpcFallbackRecord>("start_ipc_fallback", {
            appId: game.id,
            gameName: game.name,
            durationSeconds,
            socketSlot: preferredSocketSlot ?? undefined,
          });
          await refreshIpcStatus();
          await refreshIpcFallback();
          setIpcFallback(record);
          return { kind: "ipc" };
        }
      } catch {
        // Backend check fallback
      }
    }

    const strategy = resolveLaunch(game, hostPlatform);
    if (strategy.kind === "native") {
      return launchNativeSlot(game, strategy.execName, durationSeconds);
    }
    const record = await invoke<IpcFallbackRecord>("start_ipc_fallback", {
      appId: game.id,
      gameName: game.name,
      durationSeconds,
      socketSlot: preferredSocketSlot ?? undefined,
    });
    setIpcFallback(record);
    return { kind: "ipc" };
  };

  const stopQueueSlot = async (session: QueueSession) => {
    if (session.kind === "native") {
      await invoke("terminate_emulated_game", { execName: session.execName }).catch(() => undefined);
      await invoke("disconnect_discord_ipc").catch(() => undefined);
    } else {
      await invoke("stop_ipc_fallback").catch(() => undefined);
      setIpcFallback(null);
    }
  };

  const waitQueue = (ms: number, control: QueueControl) =>
    new Promise<void>((resolve) => {
      control.wake = () => {
        if (control.timer !== null) {
          window.clearTimeout(control.timer);
          control.timer = null;
        }
        resolve();
      };
      if (ms <= 0) {
        // Continuous session: no timer, the slot only ends when the queue is stopped.
        return;
      }
      control.timer = window.setTimeout(() => {
        control.timer = null;
        resolve();
      }, ms);
    });

  const waitCooldown = async (seconds: number, control: QueueControl) => {
    let remaining = seconds;
    while (remaining > 0) {
      if (control.cancelled || queueControl.current !== control) return;
      setQueue((previous) =>
        previous ? { ...previous, cooldownSeconds: remaining } : previous
      );
      await waitQueue(1000, control);
      if (control.skip) {
        control.skip = false;
        return;
      }
      if (control.cancelled || queueControl.current !== control) return;
      remaining -= 1;
    }
    setQueue((previous) =>
      previous ? { ...previous, cooldownSeconds: 0 } : previous
    );
  };

  const handleSkipCooldown = () => {
    const control = queueControl.current;
    if (!control) return;
    control.skip = true;
    control.wake?.();
  };

  const cancelQueueInternal = async (stopSessions: boolean) => {
    const control = queueControl.current;
    if (control) {
      control.cancelled = true;
      control.wake?.();
    }
    queueControl.current = null;
    setQueue(null);
    if (stopSessions) {
      await handleStopAll();
    }
  };

  const handleStopQueue = async () => {
    await cancelQueueInternal(true);
  };

  const handleStartQueue = async (gamesToRun: GameEntry[]) => {
    await initializeCompliance();
    if (isFeatureDisabled("quest_runner")) {
      showToast("Quest runner is unavailable under the current compliance manifest.", "error");
      return;
    }
    const blocked = gamesToRun.find((game) => isAppBlocked(game.id));
    if (blocked) {
      showToast(`Compliance notice: "${blocked.name}" is unavailable at the request of its rights holder.`, "error");
      return;
    }
    if (gamesToRun.length === 0 || queueControl.current) return;

    // The queue owns the process table: clear anything already running first.
    for (const game of activeGames) {
      await invoke("terminate_emulated_game", { execName: game.exec_name }).catch(() => undefined);
    }
    if (ipcFallback) {
      await invoke("stop_ipc_fallback").catch(() => undefined);
      setIpcFallback(null);
    }

    const control: QueueControl = { cancelled: false, timer: null, wake: null, skip: false };
    queueControl.current = control;

    if (settings.safePace && forceParallel) {
      showToast(
        "Safe Pace Mode is on — running one game at a time. Disable it in Settings → General to test parallel sessions.",
        "info"
      );
    }

    if (forceParallel && !settings.safePace) {
      // Advanced testing: launch native runners concurrently. Only one IPC fallback can exist.
      let ipcStarted = false;
      for (let index = 0; index < gamesToRun.length; index += 1) {
        if (control.cancelled || queueControl.current !== control) break;
        const game = gamesToRun[index];
        setQueue({ total: gamesToRun.length, index, currentName: game.name, phase: "running" });
        try {
          const parallelDuration = withSafePaceDuration(
            durationFor(game, settings.questDurationSeconds),
            settings.safePace
          );
          const strategy = resolveLaunch(game, hostPlatform);
          if (strategy.kind === "native") {
            await launchNativeSlot(game, strategy.execName, parallelDuration);
          } else if (!ipcStarted) {
            await launchQueueSlot(game, parallelDuration);
            ipcStarted = true;
          } else {
            showToast(`Skipped "${game.name}" — only one IPC fallback can run at a time.`, "info");
          }
        } catch (error) {
          showToast(`Launch failed for "${game.name}": ${toErrorMessage(error)}`, "error");
        }
      }
      await refreshActiveGames();
      await refreshIpcFallback();
      if (queueControl.current === control) {
        queueControl.current = null;
        setQueue(null);
      }
      return;
    }

    for (let index = 0; index < gamesToRun.length; index += 1) {
      if (control.cancelled || queueControl.current !== control) break;
      const game = gamesToRun[index];
      setQueue({ total: gamesToRun.length, index, currentName: game.name, phase: "running" });

      let session: QueueSession | null = null;
      const sessionDuration = withSafePaceDuration(
        durationFor(game, settings.questDurationSeconds),
        settings.safePace
      );
      try {
        session = await launchQueueSlot(game, sessionDuration);
        showToast(`Queue ${index + 1}/${gamesToRun.length}: ${game.name}`, "success");
      } catch (error) {
        showToast(`Launch failed for "${game.name}": ${toErrorMessage(error)}`, "error");
      }

      await refreshActiveGames();
      await refreshIpcFallback();

      if (control.cancelled || queueControl.current !== control) {
        if (session) await stopQueueSlot(session);
        break;
      }

      await waitQueue(queueDwellMs(sessionDuration), control);

      if (control.cancelled || queueControl.current !== control) {
        if (session) await stopQueueSlot(session);
        break;
      }

      if (session) await stopQueueSlot(session);
      await refreshActiveGames();
      await refreshIpcFallback();

      if (index < gamesToRun.length - 1 && !control.cancelled) {
        if (settings.safePace) {
          const cooldown = safePaceCooldownSeconds();
          setQueue({
            total: gamesToRun.length,
            index,
            currentName: game.name,
            phase: "resting",
            cooldownSeconds: cooldown,
          });
          await waitCooldown(cooldown, control);
        } else {
          setQueue({
            total: gamesToRun.length,
            index,
            currentName: game.name,
            phase: "resting",
            cooldownSeconds: 0,
          });
          await waitQueue(QUEUE_GAP_MS, control);
        }
      }
    }

    if (queueControl.current === control) {
      queueControl.current = null;
      setQueue(null);
      showToast("Sequential queue complete.", "success");
    }
  };

  const handleConnectIpc = async (
    clientId: string,
    details?: string,
    state?: string,
    largeImageKey?: string,
    largeImageText?: string,
    startTimestamp?: number
  ) => {
    setIsConnectingIpc(true);
    try {
      const response = await invoke<string>("connect_discord_ipc", {
        clientId,
        details,
        state,
        largeImageKey,
        largeImageText,
        startTimestamp,
        socketSlot: preferredSocketSlot ?? undefined,
      });
      showToast(response, "success");
      await refreshIpcStatus();
    } catch (error) {
      showToast(`IPC connection error: ${toErrorMessage(error)}`, "error");
    } finally {
      setIsConnectingIpc(false);
    }
  };

  const handleDisconnectIpc = async () => {
    try {
      const response = await invoke<string>("disconnect_discord_ipc");
      showToast(response, "success");
      await refreshIpcStatus();
    } catch (error) {
      showToast(`Disconnect error: ${toErrorMessage(error)}`, "error");
    }
  };

  const handleOpenInLarpStudio = (game: GameEntry) => {
    setSelectedIpcGame(game);
    navigate("larp");
  };

  const handleTestRunnerSpawn = async (execName: string) => {
    const result = await invoke<ActiveGameRecord>("launch_emulated_game", {
      appId: 0,
      gameName: "Runner Sandbox",
      execName,
      durationSeconds: 0,
      safePace: settings.safePace,
    });
    await refreshActiveGames();
    return { pid: result.runner_pid, execName: result.exec_name };
  };

  const handleTestRunnerStop = async (execName: string) => {
    try {
      await invoke("terminate_emulated_game", { execName });
    } catch {}
    await refreshActiveGames();
  };

  const handleFetchRemoteList = async () => {
    setIsFetchingRemote(true);
    try {
      await fetchActiveQuests(true);
      const parsed = mapDetectableGames(
        await invoke<DetectableGame[]>("get_detectable_games", { forceRefresh: true })
      );

      setGames((previous) => mergeLiveGames(previous, parsed));
      setCatalogLoaded(true);
      setCatalogTotal((previous) => Math.max(previous ?? 0, parsed.length));
      void refreshCatalogTotal();

      showToast("Successfully synced live active quests and the Discord directory.", "success");
    } catch (error) {
      showToast(`Directory sync failed: ${toErrorMessage(error)}`, "error");
    } finally {
      setIsFetchingRemote(false);
    }
  };

  const handleAddCustomGame = (newGame: GameEntry) => {
    const record: CustomGameRecord = {
      id: newGame.id.startsWith("custom:") ? "" : newGame.id,
      name: newGame.name,
      executables: newGame.executables,
      questDurationSeconds:
        typeof newGame.questDurationSeconds === "number" ? newGame.questDurationSeconds : null,
      category: newGame.category || "Custom Entry",
    };
    const nextState: UserState = {
      ...userState,
      customGames: [
        ...userState.customGames.filter(
          (game) => game.name.toLowerCase().trim() !== record.name.toLowerCase().trim()
        ),
        record,
      ],
    };
    void persistUserState(nextState);
    setGames((previous) => [newGame, ...previous]);
    showToast(`Added custom game "${newGame.name}" to your local catalog.`, "success");
  };

  const toggleAudio = () => {
    const next = questAudio.toggle();
    showToast(next ? "Quest chime enabled." : "Quest chime muted.", "info");
  };

  const commands: AppCommand[] = [
    ...VIEWS.filter((view) => {
      const feature = viewFeature(view.id);
      return !feature || !isFeatureDisabled(feature);
    }).map((view) => ({
      id: `view-${view.id}`,
      title: `Go to ${view.label}`,
      detail: view.description,
      group: "Navigate" as const,
      icon: view.icon,
      shortcut: view.shortcut,
      keywords: ["navigate", view.shortLabel],
      run: () => navigate(view.id),
    })),
    {
      id: "command-palette",
      title: "Open command palette",
      group: "Navigate",
      icon: Search,
      shortcut: "commandPalette",
      keywords: ["search", "commands"],
      run: openPalette,
    },
    {
      id: "sync-library",
      title: "Sync game library",
      detail: "Fetch the latest Discord detectable games and live quests.",
      group: "Actions",
      icon: RefreshCw,
      keywords: ["refresh", "catalog", "games"],
      run: () => void handleFetchRemoteList(),
    },
    {
      id: "add-custom-game",
      title: "Add custom game",
      detail: "Create a local game entry with a custom application ID.",
      group: "Actions",
      icon: Plus,
      keywords: ["custom", "catalog", "game"],
      run: () => {
        navigate("catalog");
        setAddGameOpen(true);
      },
    },
    {
      id: "refresh-diagnostics",
      title: "Refresh diagnostics",
      group: "Actions",
      icon: RefreshCw,
      keywords: ["system", "host", "discord", "ipc"],
      run: () => {
        navigate("diagnostics");
        void refreshSystemInfo();
      },
    },
    {
      id: "toggle-sound",
      title: audioEnabled ? "Mute quest chime" : "Enable quest chime",
      group: "Actions",
      icon: audioEnabled ? VolumeX : Volume2,
      keywords: ["audio", "sound", "chime"],
      run: toggleAudio,
    },
    {
      id: "open-larp-studio",
      title: "Open LARP Studio",
      detail: "Broadcast custom titles, backdated playtimes, and animated artwork via Discord IPC.",
      group: "Actions",
      icon: Sparkles,
      shortcut: "larpStudio",
      keywords: ["larp", "rich presence", "simulate", "custom game", "studio"],
      run: () => navigate("larp"),
    },
    {
      id: "start-larp-presence",
      title: "Start LARP Presence",
      detail: "Launch the LARP Rich Presence Studio composer and broadcast to Discord.",
      group: "Actions",
      icon: Sparkles,
      keywords: ["start", "larp", "broadcast", "presence", "simulate"],
      run: () => navigate("larp"),
    },
    {
      id: "stop-larp-presence",
      title: "Stop LARP Presence",
      detail: "Cleanly disconnect the active Discord Rich Presence session.",
      group: "Actions",
      icon: Square,
      keywords: ["stop", "larp", "disconnect", "presence", "terminate"],
      run: () => void handleDisconnectIpc(),
    },
    ...(activeGames.length > 0
      ? [
          {
            id: "stop-all-sessions",
            title: "Stop all active sessions",
            group: "Actions" as const,
            icon: Square,
            keywords: ["terminate", "quests", "running"],
            run: () => void handleStopAll(),
          },
        ]
      : []),
    {
      id: "theme-system",
      title: "Use system theme",
      group: "Appearance",
      icon: Monitor,
      keywords: ["appearance", "auto", "theme"],
      run: () => platform.setTheme("system"),
    },
    {
      id: "theme-light",
      title: "Use light theme",
      group: "Appearance",
      icon: Sun,
      keywords: ["appearance", "theme"],
      run: () => platform.setTheme("light"),
    },
    {
      id: "theme-dark",
      title: "Use dark theme",
      group: "Appearance",
      icon: Moon,
      keywords: ["appearance", "theme"],
      run: () => platform.setTheme("dark"),
    },
    {
      id: "settings",
      title: "Open settings",
      detail: "Appearance, general, privacy, and about.",
      group: "Appearance",
      icon: Settings2,
      shortcut: "settings",
      keywords: ["preferences", "appearance", "theme"],
      run: () => openSettings("appearance"),
    },
    {
      id: "update",
      title: "Check for updates",
      group: "Help",
      icon: DownloadCloud,
      keywords: ["release", "upgrade"],
      run: () => setIsUpdateModalOpen(true),
    },
    {
      id: "changelog",
      title: "Open changelog",
      group: "Help",
      icon: History,
      keywords: ["version", "release", "history"],
      run: () => setIsChangelogModalOpen(true),
    },
    {
      id: "guide",
      title: "Open visual setup guide",
      detail: "Step-by-step desktop and video quest walkthrough.",
      group: "Help",
      icon: BookOpen,
      keywords: ["setup", "guide", "walkthrough", "quest", "video", "extension"],
      run: () => navigate("guide"),
    },
    {
      id: "onboarding",
      title: "Open onboarding and legal agreement",
      group: "Help",
      icon: LifeBuoy,
      keywords: ["onboarding", "tos", "agreement", "help"],
      run: () => setIsOnboardingModalOpen(true),
    },
    {
      id: "support",
      title: "Open support desk",
      group: "Help",
      icon: LifeBuoy,
      keywords: ["report", "request", "discord", "bug"],
      run: () => setIsDiscordModalOpen(true),
    },
    {
      id: "legal",
      title: "Open legal documentation",
      group: "Help",
      icon: Scale,
      keywords: ["eula", "terms", "privacy", "license"],
      run: () => setIsLegalModalOpen(true),
    },
  ];

  const commandsRef = useRef(commands);
  commandsRef.current = commands;

  useEffect(() => {
    return subscribeToMenuCommands((commandId) => {
      const command = commandsRef.current.find((entry) => entry.id === commandId);
      command?.run();
    });
  }, []);

  useHotkeys({
    os: platform.actualOs,
    onCommandPalette: openPalette,
    onSettings: () => openSettings("appearance"),
    onLarpStudio: () => navigate("larp"),
    onNavigate: (index) => {
      const view = VIEWS[index];
      if (view) navigate(view.id);
    },
    onEscape: () => setIsPaletteOpen(false),
  });

  const currentOs =
    platform.actualOs === "macos" ? "darwin" : platform.actualOs === "windows" ? "win32" : "linux";

  const renderViewContent = () => {
    switch (activeView) {
      case "catalog":
        return (
          <QuestCatalog
            games={visibleGames}
            activeQuests={visibleActiveQuests}
            onRefreshActiveQuests={() => void handleRefreshActiveQuests()}
            isRefreshingActive={isRefreshingActive}
            onOpenVideoQuests={() => navigate("video")}
            onLaunchGame={handleLaunchGame}
            onStopGame={handleStopGame}
            onSelectForIpc={handleOpenInLarpStudio}
            activeExecNames={activeExecNames}
            onFetchRemoteList={handleFetchRemoteList}
            isFetchingRemote={isFetchingRemote}
            onAddCustomGame={handleAddCustomGame}
            lastSyncedAt={lastSyncedAt}
            completedQuestKeys={completedQuestKeys}
            onToggleQuestComplete={handleToggleQuestComplete}
            openDiscordModal={() => setIsDiscordModalOpen(true)}
            currentOs={currentOs}
            addGameOpen={addGameOpen}
            onAddGameOpenChange={setAddGameOpen}
            conflicts={conflicts}
            activeRecords={activeGames}
            onStartQueue={(queueGames) => {
              void handleStartQueue(queueGames);
            }}
            onStopQueue={() => {
              void handleStopQueue();
            }}
            onSkipCooldown={handleSkipCooldown}
            onStartIpcFallback={handleStartIpcFallback}
            onStopIpcFallback={handleStopIpcFallback}
            forceParallel={forceParallel}
            activeIpcFallback={ipcFallback}
            queue={queue}
            catalogLoaded={catalogLoaded}
            catalogTotal={catalogTotal}
            onRequestFullCatalog={loadFullCatalog}
            pinnedGameIds={pinnedKeySet}
            onTogglePin={handleTogglePin}
            questDurationSeconds={settings.questDurationSeconds}
            compatibilityNotice={compatibilityNotice}
            onDismissCompatibility={() => setAdvisorDismissed(true)}
          />
        );
      case "video":
        return <VideoQuestHub onOpenGuide={() => navigate("guide")} />;
      case "guide":
        return (
          <SetupGuide
            onOpenQuests={() => navigate("catalog")}
            onOpenVideoQuests={() => navigate("video")}
          />
        );
      case "leaderboard":
        return <LeaderboardHub />;
      case "larp":
        return (
          <LarpStudio
            ipcStatus={ipcStatus}
            onRefreshIpcStatus={refreshIpcStatus}
            showToast={showToast}
            preferredSocketSlot={preferredSocketSlot}
            onSelectSocketSlot={setPreferredSocketSlot}
            prefillGame={selectedIpcGame}
            activeQuests={activeQuests}
          />
        );
      case "runners":
        return <RunnersHub onTestSpawn={handleTestRunnerSpawn} onTestStop={handleTestRunnerStop} />;
      case "diagnostics":
        return (
          <SystemDiagnostics
            systemInfo={systemInfo}
            ipcStatus={ipcStatus}
            onRefresh={async () => {
              await Promise.all([refreshSystemInfo(), refreshIpcStatus(), refreshDiscordStatus()]);
            }}
            isRefreshing={isRefreshingDiagnostics}
            clientReport={clientReport}
            preferredSocketSlot={preferredSocketSlot}
            onSelectSocketSlot={setPreferredSocketSlot}
          />
        );
      default:
        return null;
    }
  };

  const renderView = () => (
    <Suspense
      fallback={
        <div className="flex min-h-[240px] items-center justify-center font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-tertiary)]">
          Loading view
        </div>
      }
    >
      {renderViewContent()}
    </Suspense>
  );

  return (
    <>
      <AppShell
        activeView={activeView}
        onNavigate={navigate}
        onOpenPalette={openPalette}
        onOpenSettings={() => openSettings("appearance")}
        onOpenHelp={() => setIsOnboardingModalOpen(true)}
        onOpenChangelog={() => setIsChangelogModalOpen(true)}
        onOpenUpdate={() => setIsUpdateModalOpen(true)}
        onOpenSupport={() => setIsDiscordModalOpen(true)}
        updateReady={
          updater.state.phase === "available" || updater.state.phase === "downloaded"
        }
        updateVersion={
          updater.state.phase === "available" || updater.state.phase === "downloaded"
            ? updater.state.version
            : null
        }
        releaseChannel={updater.channel}
        activeCount={activeGames.length + (ipcFallback ? 1 : 0)}
        activeSessionLabel={
          activeGames.length > 0 ? activeGames[0].game_name : ipcFallback?.game_name ?? null
        }
        ipcConnected={ipcStatus?.is_connected ?? false}
        discordRunning={clientReport?.anyRunning ?? (discordOnline || (ipcStatus?.is_connected ?? false))}
        clientLabel={clientReport?.summary ?? null}
        arpcActive={clientReport?.wrapperRunning ?? false}
        sessionRail={
          activeGames.length > 0 || ipcFallback ? (
            <div className="shrink-0 space-y-2 border-b border-[var(--border-subtle)] px-3 py-2">
              {activeGames.length > 0 && (
                <Suspense fallback={null}>
                  <ActiveQuestBar
                    activeGames={activeGames}
                    onStop={handleStopGame}
                    onExtend={handleExtendGame}
                    onStopAll={handleStopAll}
                    isStopping={isStopping}
                    questDurationSeconds={settings.questDurationSeconds}
                    onQuestCompleted={handleQuestCompleted}
                    orbsFor={(appId) =>
                      orbsFromReward(games.find((game) => String(game.id) === String(appId))?.questReward)
                    }
                  />
                </Suspense>
              )}
              {ipcFallback && (
                <div
                  className="surface-card flex items-center justify-between gap-3 rounded-[var(--window-radius)] px-3 py-2"
                  data-spotlight
                >
                  <div className="min-w-0">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="live-dot h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--success)]" />
                      <span className="truncate text-[11.5px] font-medium text-[var(--text-primary)]">
                        {ipcFallback.game_name}
                      </span>
                      <span className="shrink-0 rounded-full border border-[color-mix(in_srgb,var(--warning)_45%,var(--border-subtle))] px-2 py-0.5 font-mono text-[8px] uppercase tracking-[0.06em] text-[var(--warning)]">
                        IPC Fallback
                      </span>
                    </div>
                    <div className="mt-1 truncate font-mono text-[9px] text-[var(--text-tertiary)]">
                      Direct SET_ACTIVITY · app {ipcFallback.app_id}
                    </div>
                  </div>
                  <Button
                    compact
                    variant="ghost"
                    icon={<Square className="h-3 w-3 fill-current" />}
                    onClick={() => void handleStopIpcFallback()}
                  >
                    Stop
                  </Button>
                </div>
              )}
            </div>
          ) : null
        }
      >
        {(compliance.notice || compliance.blockedAppIds.length > 0 || compliance.disabledFeatures.length > 0) && (
          <div className="mb-3 flex items-start gap-2.5 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2.5">
            <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" />
            <div className="min-w-0 text-[10px] leading-5 text-[var(--text-secondary)]">
              <span className="font-medium text-[var(--text-primary)]">Compliance notice: </span>
              {compliance.notice || "Some titles or modules are temporarily unavailable at the request of a rights holder."}
              <span className="ml-1 font-mono text-[9px] text-[var(--text-tertiary)]">
                {compliance.blockedAppIds.length} blocked · {compliance.disabledFeatures.length} disabled
              </span>
            </div>
          </div>
        )}
        {renderView()}
      </AppShell>

      {isPaletteOpen && (
        <Suspense fallback={null}>
          <CommandPalette open onClose={() => setIsPaletteOpen(false)} commands={commands} />
        </Suspense>
      )}

      {isSettingsOpen && (
        <Suspense fallback={null}>
          <SettingsDialog
            open
            onOpenChange={(open) => {
              setIsSettingsOpen(open);
              if (!open) setPendingClaimCode(null);
            }}
            initialSection={settingsSection}
            initialClaimCode={pendingClaimCode || undefined}
            onClaimCodeConsumed={() => setPendingClaimCode(null)}
            onOpenLeaderboard={() => navigate("leaderboard")}
            onOpenChangelog={() => setIsChangelogModalOpen(true)}
            onOpenUpdate={() => setIsUpdateModalOpen(true)}
            onOpenSupport={() => setIsDiscordModalOpen(true)}
            onOpenLegal={() => setIsLegalModalOpen(true)}
            onOpenSetupGuide={() => navigate("guide")}
            forceParallel={forceParallel}
            onForceParallelChange={setForceParallel}
            settings={settings}
            onSaveSettings={handleSaveSettings}
            onRefreshUserState={refreshUserState}
          />
        </Suspense>
      )}

      {isChangelogModalOpen && (
        <Suspense fallback={null}>
          <ChangelogModal isOpen onClose={() => setIsChangelogModalOpen(false)} />
        </Suspense>
      )}
      {isLegalModalOpen && (
        <Suspense fallback={null}>
          <LegalDocsModal isOpen onClose={() => setIsLegalModalOpen(false)} />
        </Suspense>
      )}
      {isUpdateModalOpen && (
        <Suspense fallback={null}>
          <UpdateModal
            isOpen
            onClose={() => setIsUpdateModalOpen(false)}
            currentVersion={appVersion}
            openChangelog={() => setIsChangelogModalOpen(true)}
            updater={updater}
          />
        </Suspense>
      )}
      {isDiscordModalOpen && (
        <Suspense fallback={null}>
          <DiscordSupportModal
            isOpen
            initialType={supportInitialType}
            onClose={() => {
              setIsDiscordModalOpen(false);
              setSupportInitialType("game_request");
            }}
            onAddCustomGame={() => {
              setIsDiscordModalOpen(false);
              navigate("catalog");
              setAddGameOpen(true);
            }}
            diagnostics={buildSupportDiagnostics({
              systemInfo,
              clientReport,
              ipcStatus,
              settings,
              runtime: platform.runtime,
              activeGames: activeGames.length,
              uptimeSeconds: Math.round(performance.now() / 1000),
            })}
          />
        </Suspense>
      )}
      {isOnboardingModalOpen && (
        <Suspense fallback={null}>
          <OnboardingModal
            isOpen
            onClose={() => setIsOnboardingModalOpen(false)}
            detectedOs={systemInfo?.os}
            onOpenLegal={() => setIsLegalModalOpen(true)}
          />
        </Suspense>
      )}

      {isBanned && (
        <BannedModal
          onAppeal={() => {
            setSupportInitialType("appeal");
            setIsDiscordModalOpen(true);
          }}
        />
      )}

      <UpdateToast {...updater} />
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </>
  );
};
