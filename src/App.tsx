import React, { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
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
  Square,
  Sun,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { AppCommand } from "./app/commands";
import { isViewId, VIEWS } from "./app/views";
import { ActiveQuestBar } from "./components/ActiveQuestBar";
import { ChangelogModal } from "./components/ChangelogModal";
import { DirectIpcController } from "./components/DirectIpcController";
import { DiscordSupportModal } from "./components/DiscordSupportModal";
import { LeaderboardHub } from "./components/LeaderboardHub";
import { LegalDocsModal } from "./components/LegalDocsModal";
import { OnboardingModal } from "./components/OnboardingModal";
import { QuestCatalog } from "./components/QuestCatalog";
import { RunnersHub } from "./components/RunnersHub";
import { SystemDiagnostics } from "./components/SystemDiagnostics";
import { UpdateModal } from "./components/UpdateModal";
import { VideoQuestHub } from "./components/VideoQuestHub";
import { AppShell } from "./components/shell/AppShell";
import { CommandPalette } from "./components/shell/CommandPalette";
import { SettingsDialog, type SettingsSection } from "./components/shell/SettingsDialog";
import { ToastViewport, useToasts } from "./components/ui/Toast";
import { CURRENT_VERSION } from "./data/changelog";
import { POPULAR_QUEST_GAMES } from "./data/popularQuests";
import { toErrorMessage } from "./lib/errors";
import { subscribeToMenuCommands } from "./platform/nativeWindow";
import { usePlatform } from "./platform/PlatformProvider";
import { LAST_VIEW_STORAGE_KEY } from "./platform/preferences";
import { useHotkeys } from "./platform/useHotkeys";
import {
  ActiveGameRecord,
  DetectableGame,
  DiscordIpcStatus,
  GameConflict,
  GameEntry,
  SystemDiagnosticInfo,
  ViewId,
} from "./types";
import { questAudio } from "./utils/audioChime";

function loadLastView(): ViewId {
  try {
    const saved = localStorage.getItem(LAST_VIEW_STORAGE_KEY);
    return saved && isViewId(saved) ? saved : "catalog";
  } catch {
    return "catalog";
  }
}

export const App: React.FC = () => {
  const platform = usePlatform();
  const [activeView, setActiveView] = useState<ViewId>(loadLastView);
  const [games, setGames] = useState<GameEntry[]>(POPULAR_QUEST_GAMES);
  const [activeGames, setActiveGames] = useState<ActiveGameRecord[]>([]);
  const [ipcStatus, setIpcStatus] = useState<DiscordIpcStatus | null>(null);
  const [systemInfo, setSystemInfo] = useState<SystemDiagnosticInfo | null>(null);

  const [isLegalModalOpen, setIsLegalModalOpen] = useState(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [isDiscordModalOpen, setIsDiscordModalOpen] = useState(false);
  const [isOnboardingModalOpen, setIsOnboardingModalOpen] = useState(false);
  const [isChangelogModalOpen, setIsChangelogModalOpen] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>("appearance");
  const [addGameOpen, setAddGameOpen] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [isConnectingIpc, setIsConnectingIpc] = useState(false);
  const [isFetchingRemote, setIsFetchingRemote] = useState(false);
  const [isRefreshingDiagnostics, setIsRefreshingDiagnostics] = useState(false);
  const [selectedIpcGame, setSelectedIpcGame] = useState<GameEntry | null>(null);
  const [conflicts, setConflicts] = useState<GameConflict[]>([]);
  const audioEnabled = questAudio.isEnabled();

  const { toasts, push: showToast, dismiss: dismissToast } = useToasts();

  const navigate = useCallback((view: ViewId) => {
    setActiveView(view);
    try {
      localStorage.setItem(LAST_VIEW_STORAGE_KEY, view);
    } catch {
      // View persistence is best-effort.
    }
  }, []);

  const openSettings = useCallback((section: SettingsSection = "appearance") => {
    setSettingsSection(section);
    setIsSettingsOpen(true);
  }, []);

  const openPalette = useCallback(() => setIsPaletteOpen(true), []);

  const refreshActiveGames = useCallback(async () => {
    try {
      const records = await invoke<ActiveGameRecord[]>("get_active_emulated_games");
      setActiveGames(records);
    } catch (error) {
      console.error("Failed to query active games:", error);
    }
  }, []);

  const refreshIpcStatus = useCallback(async () => {
    try {
      const status = await invoke<DiscordIpcStatus>("get_discord_ipc_status");
      setIpcStatus(status);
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
      setConflicts(Array.isArray(active) ? active : []);
    } catch (error) {
      console.error("Failed to query active game conflicts:", error);
    }
  }, []);

  const mapDetectableGames = (list: DetectableGame[]): GameEntry[] => {
    if (!Array.isArray(list)) return [];

    return list
      .filter((item) => Boolean(item && (Array.isArray(item.executables) ? item.executables.length : 0) > 0))
      .map((item) => {
        const appId = item.id;
        const iconHash = item.icon_hash || undefined;
        const iconUrl = iconHash ? `https://cdn.discordapp.com/app-icons/${appId}/${iconHash}.png` : undefined;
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

  const fetchActiveQuestsFeed = useCallback(async () => {
    try {
      const jsonStr = await invoke<string>("fetch_active_quests_feed");
      const liveQuests: GameEntry[] = JSON.parse(jsonStr);
      if (Array.isArray(liveQuests) && liveQuests.length > 0) {
        setGames((previous) => {
          const liveIds = new Set(liveQuests.map((quest) => quest.id));
          const liveNames = new Set(liveQuests.map((quest) => quest.name.toLowerCase().trim()));
          const liveWithFlags = liveQuests.map((quest) => ({
            ...quest,
            isLiveQuest: true,
            isPopular: true,
          }));
          const remaining = previous.filter(
            (game) => !liveIds.has(game.id) && !liveNames.has(game.name.toLowerCase().trim())
          );
          return [...liveWithFlags, ...remaining];
        });
      }
    } catch (error) {
      console.debug("Active quests feed fallback to local seed:", error);
    }
  }, []);

  useEffect(() => {
    void refreshActiveGames();
    void refreshIpcStatus();
    void refreshSystemInfo();
    void refreshConflicts();
    void fetchActiveQuestsFeed();

    invoke<boolean>("check_onboarding_accepted")
      .then((accepted) => {
        if (accepted) {
          localStorage.setItem("lunarquest_eula_accepted_v1", "true");
          setIsOnboardingModalOpen(false);
        } else {
          const localAccepted = localStorage.getItem("lunarquest_eula_accepted_v1") === "true";
          if (localAccepted) {
            invoke("save_onboarding_accepted", { accepted: true }).catch(() => undefined);
            setIsOnboardingModalOpen(false);
          } else {
            setIsOnboardingModalOpen(true);
          }
        }
      })
      .catch(() => {
        setIsOnboardingModalOpen(localStorage.getItem("lunarquest_eula_accepted_v1") !== "true");
      });

    invoke<DetectableGame[]>("get_detectable_games", { forceRefresh: false })
      .then((parsed) => {
        try {
          const mapped = mapDetectableGames(parsed);
          if (mapped.length > 50) {
            setGames((previous) => {
              const existingIds = new Set(previous.map((game) => game.id));
              const existingNames = new Set(previous.map((game) => game.name.toLowerCase().trim()));
              const newlyAdded = mapped.filter(
                (game) =>
                  !existingIds.has(game.id) &&
                  !existingNames.has(game.name.toLowerCase().trim()) &&
                  game.executables.length > 0
              );
              return [...previous, ...newlyAdded];
            });
          }
        } catch (error) {
          console.debug("Silent cache parse skipped:", error);
        }
      })
      .catch(() => undefined);

    const interval = window.setInterval(() => {
      void refreshActiveGames();
      void refreshIpcStatus();
      void refreshConflicts();
    }, 3000);

    return () => window.clearInterval(interval);
  }, [fetchActiveQuestsFeed, refreshActiveGames, refreshIpcStatus, refreshConflicts, refreshSystemInfo]);

  const handleLaunchGame = async (game: GameEntry, execName: string) => {
    try {
      const appIdNum = Number.parseInt(game.id, 10) || 0;
      const result = await invoke<ActiveGameRecord>("launch_emulated_game", {
        appId: appIdNum,
        gameName: game.name,
        execName,
      });
      showToast(`Emulation launched for "${game.name}".`, "success");

      try {
        await invoke<string>("connect_discord_ipc", {
          clientId: game.id,
          details: "Playing",
          state: game.name,
          startTimestamp: result.launched_at,
          runnerPid: result.runner_pid,
        });
      } catch (error) {
        console.warn("Auto IPC connect failed (Discord desktop may not be open):", error);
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
      await refreshActiveGames();
    } catch (error) {
      showToast(`Stop failed: ${toErrorMessage(error)}`, "error");
    } finally {
      setIsStopping(false);
    }
  };

  const handleStopAll = async () => {
    setIsStopping(true);
    try {
      for (const game of activeGames) {
        await invoke("terminate_emulated_game", { execName: game.exec_name });
      }
      showToast(`Terminated all ${activeGames.length} active sessions.`, "success");
      await refreshActiveGames();
    } catch (error) {
      showToast(`Stop all failed: ${toErrorMessage(error)}`, "error");
    } finally {
      setIsStopping(false);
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

  const handleSelectForIpc = (game: GameEntry) => {
    setSelectedIpcGame(game);
    navigate("ipc");
  };

  const handleTestRunnerSpawn = async (execName: string) => {
    const result = await invoke<ActiveGameRecord>("launch_emulated_game", {
      appId: 0,
      gameName: "Runner Sandbox",
      execName,
    });
    await refreshActiveGames();
    return { pid: result.runner_pid, execName: result.exec_name };
  };

  const handleTestRunnerStop = async (execName: string) => {
    await invoke("terminate_emulated_game", { execName });
    await refreshActiveGames();
  };

  const handleFetchRemoteList = async () => {
    setIsFetchingRemote(true);
    try {
      await fetchActiveQuestsFeed();
      const parsed = mapDetectableGames(
        await invoke<DetectableGame[]>("get_detectable_games", { forceRefresh: true })
      );

      setGames((previous) => {
        const existingIds = new Set(previous.map((game) => game.id));
        const newlyAdded = parsed.filter(
          (game) => !existingIds.has(game.id) && game.executables.length > 0
        );
        return [...previous, ...newlyAdded];
      });

      showToast("Successfully synced live active quests and the Discord directory.", "success");
    } catch (error) {
      showToast(`Directory sync failed: ${toErrorMessage(error)}`, "error");
    } finally {
      setIsFetchingRemote(false);
    }
  };

  const handleAddCustomGame = (newGame: GameEntry) => {
    setGames((previous) => [newGame, ...previous]);
    showToast(`Added custom game "${newGame.name}" to the catalog.`, "success");
  };

  const toggleAudio = () => {
    const next = questAudio.toggle();
    showToast(next ? "Quest chime enabled." : "Quest chime muted.", "info");
  };

  const commands: AppCommand[] = [
    ...VIEWS.map((view) => ({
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
      id: "onboarding",
      title: "Open setup guide",
      group: "Help",
      icon: LifeBuoy,
      keywords: ["onboarding", "guide", "help"],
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
    onNavigate: (index) => {
      const view = VIEWS[index];
      if (view) navigate(view.id);
    },
    onEscape: () => setIsPaletteOpen(false),
  });

  const currentOs =
    platform.actualOs === "macos" ? "darwin" : platform.actualOs === "windows" ? "win32" : "linux";

  const renderView = () => {
    switch (activeView) {
      case "catalog":
        return (
          <QuestCatalog
            games={games}
            onLaunchGame={handleLaunchGame}
            onStopGame={handleStopGame}
            onSelectForIpc={handleSelectForIpc}
            activeExecNames={new Set(activeGames.map((game) => game.exec_name))}
            onFetchRemoteList={handleFetchRemoteList}
            isFetchingRemote={isFetchingRemote}
            onAddCustomGame={handleAddCustomGame}
            openDiscordModal={() => setIsDiscordModalOpen(true)}
            currentOs={currentOs}
            addGameOpen={addGameOpen}
            onAddGameOpenChange={setAddGameOpen}
            conflicts={conflicts}
          />
        );
      case "video":
        return <VideoQuestHub />;
      case "leaderboard":
        return <LeaderboardHub />;
      case "ipc":
        return (
          <DirectIpcController
            ipcStatus={ipcStatus}
            onConnectIpc={handleConnectIpc}
            onDisconnectIpc={handleDisconnectIpc}
            isConnecting={isConnectingIpc}
            prefillClientId={selectedIpcGame?.id}
            prefillGameName={selectedIpcGame?.name}
          />
        );
      case "runners":
        return <RunnersHub onTestSpawn={handleTestRunnerSpawn} onTestStop={handleTestRunnerStop} />;
      case "diagnostics":
        return (
          <SystemDiagnostics
            systemInfo={systemInfo}
            ipcStatus={ipcStatus}
            onRefresh={refreshSystemInfo}
            isRefreshing={isRefreshingDiagnostics}
          />
        );
      default:
        return null;
    }
  };

  return (
    <>
      <AppShell
        activeView={activeView}
        onNavigate={navigate}
        onOpenPalette={openPalette}
        onOpenSettings={() => openSettings("appearance")}
        onOpenHelp={() => setIsOnboardingModalOpen(true)}
        onOpenChangelog={() => setIsChangelogModalOpen(true)}
        activeCount={activeGames.length}
        ipcConnected={ipcStatus?.is_connected ?? false}
        discordRunning={systemInfo?.discord_running ?? false}
        sessionRail={
          activeGames.length > 0 ? (
            <div className="shrink-0 border-b border-[var(--border-subtle)] px-3 py-2">
              <ActiveQuestBar
                activeGames={activeGames}
                onStop={handleStopGame}
                onStopAll={handleStopAll}
                isStopping={isStopping}
              />
            </div>
          ) : null
        }
      >
        {renderView()}
      </AppShell>

      <CommandPalette
        open={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
        commands={commands}
      />

      <SettingsDialog
        open={isSettingsOpen}
        onOpenChange={setIsSettingsOpen}
        initialSection={settingsSection}
        onOpenLeaderboard={() => navigate("leaderboard")}
        onOpenChangelog={() => setIsChangelogModalOpen(true)}
        onOpenUpdate={() => setIsUpdateModalOpen(true)}
        onOpenSupport={() => setIsDiscordModalOpen(true)}
        onOpenLegal={() => setIsLegalModalOpen(true)}
        onOpenOnboarding={() => setIsOnboardingModalOpen(true)}
      />

      <ChangelogModal isOpen={isChangelogModalOpen} onClose={() => setIsChangelogModalOpen(false)} />
      <LegalDocsModal isOpen={isLegalModalOpen} onClose={() => setIsLegalModalOpen(false)} />
      <UpdateModal
        isOpen={isUpdateModalOpen}
        onClose={() => setIsUpdateModalOpen(false)}
        currentVersion={CURRENT_VERSION}
        openChangelog={() => setIsChangelogModalOpen(true)}
      />
      <DiscordSupportModal isOpen={isDiscordModalOpen} onClose={() => setIsDiscordModalOpen(false)} />
      <OnboardingModal
        isOpen={isOnboardingModalOpen}
        onClose={() => setIsOnboardingModalOpen(false)}
        detectedOs={systemInfo?.os}
        onOpenLegal={() => setIsLegalModalOpen(true)}
      />

      <ToastViewport toasts={toasts} onDismiss={dismissToast} />
    </>
  );
};
