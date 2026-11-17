import React, { useEffect, useState, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Navbar } from "./components/Navbar";
import { ActiveQuestBar } from "./components/ActiveQuestBar";
import { QuestCatalog } from "./components/QuestCatalog";
import { DirectIpcController } from "./components/DirectIpcController";
import { RunnersHub } from "./components/RunnersHub";
import { SystemDiagnostics } from "./components/SystemDiagnostics";
import { VideoQuestHub } from "./components/VideoQuestHub";
import { LeaderboardHub } from "./components/LeaderboardHub";
import { LegalDocsModal } from "./components/LegalDocsModal";
import { UpdateModal } from "./components/UpdateModal";
import { DiscordSupportModal } from "./components/DiscordSupportModal";
import { OnboardingModal } from "./components/OnboardingModal";
import { ChangelogModal } from "./components/ChangelogModal";
import { POPULAR_QUEST_GAMES } from "./data/popularQuests";
import { CURRENT_VERSION } from "./data/changelog";
import { GameEntry, ActiveGameRecord, DiscordIpcStatus, SystemDiagnosticInfo } from "./types";
import { AlertCircle, CheckCircle } from "lucide-react";

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<"catalog" | "video" | "leaderboard" | "ipc" | "runners" | "diagnostics">("catalog");
  const [games, setGames] = useState<GameEntry[]>(POPULAR_QUEST_GAMES);
  const [activeGames, setActiveGames] = useState<ActiveGameRecord[]>([]);
  const [ipcStatus, setIpcStatus] = useState<DiscordIpcStatus | null>(null);
  const [systemInfo, setSystemInfo] = useState<SystemDiagnosticInfo | null>(null);

  const [isLegalModalOpen, setIsLegalModalOpen] = useState(false);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [isDiscordModalOpen, setIsDiscordModalOpen] = useState(false);
  const [isOnboardingModalOpen, setIsOnboardingModalOpen] = useState(false);
  const [isChangelogModalOpen, setIsChangelogModalOpen] = useState(false);
  const [isStopping, setIsStopping] = useState(false);
  const [isConnectingIpc, setIsConnectingIpc] = useState(false);
  const [isFetchingRemote, setIsFetchingRemote] = useState(false);
  const [isRefreshingDiagnostics, setIsRefreshingDiagnostics] = useState(false);

  // Selected game for IPC prefill
  const [selectedIpcGame, setSelectedIpcGame] = useState<GameEntry | null>(null);

  // Notification Toast State
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Sync state with Tauri Rust backend
  const refreshActiveGames = async () => {
    try {
      const records = await invoke<ActiveGameRecord[]>("get_active_emulated_games");
      setActiveGames(records);
    } catch (err) {
      console.error("Failed to query active games:", err);
    }
  };

  const refreshIpcStatus = async () => {
    try {
      const status = await invoke<DiscordIpcStatus>("get_discord_ipc_status");
      setIpcStatus(status);
    } catch (err) {
      console.error("Failed to query IPC status:", err);
    }
  };

  const refreshSystemInfo = async () => {
    try {
      setIsRefreshingDiagnostics(true);
      const info = await invoke<SystemDiagnosticInfo>("get_system_diagnostic_info");
      setSystemInfo(info);
    } catch (err) {
      console.error("Failed to query system info:", err);
    } finally {
      setIsRefreshingDiagnostics(false);
    }
  };

  // Helper to parse detectable game list JSON into GameEntry items
  const parseDetectableList = (rawJson: string): GameEntry[] => {
    const list: any[] = JSON.parse(rawJson);
    if (!Array.isArray(list)) return [];

    return list.map((item) => {
      const appId = String(item.id || item.application_id || "");
      const iconHash = item.icon_hash;
      const iconUrl = iconHash
        ? `https://cdn.discordapp.com/app-icons/${appId}/${iconHash}.png`
        : undefined;

      const themes = Array.isArray(item.themes) ? item.themes : [];
      const category = themes.length > 0 ? themes.join(" / ") : "Discord Detectable";

      const executables = (item.executables || []).map((ex: any) => ({
        name: ex.name,
        os: ex.os || "win32",
        is_launcher: !!ex.is_launcher,
      }));

      return {
        id: appId,
        name: item.name || "Unknown Game",
        category,
        questDurationMinutes: 15,
        isPopular: false,
        iconUrl,
        icon_hash: iconHash,
        cover_image_hash: item.cover_image_hash,
        aliases: item.aliases,
        themes,
        executables,
      };
    });
  };

  // Fetch dynamic cloud active quests feed
  const fetchActiveQuestsFeed = useCallback(async () => {
    try {
      const jsonStr = await invoke<string>("fetch_active_quests_feed");
      const liveQuests: GameEntry[] = JSON.parse(jsonStr);
      if (Array.isArray(liveQuests) && liveQuests.length > 0) {
        setGames((prev) => {
          const liveIds = new Set(liveQuests.map((q) => q.id));
          const liveNames = new Set(liveQuests.map((q) => q.name.toLowerCase().trim()));
          const liveWithFlags = liveQuests.map((q) => ({
            ...q,
            isLiveQuest: true,
            isPopular: true,
          }));
          const remaining = prev.filter((g) => !liveIds.has(g.id) && !liveNames.has(g.name.toLowerCase().trim()));
          return [...liveWithFlags, ...remaining];
        });
      }
    } catch (e) {
      console.debug("Active quests feed fallback to local seed:", e);
    }
  }, []);

  useEffect(() => {
    refreshActiveGames();
    refreshIpcStatus();
    refreshSystemInfo();
    fetchActiveQuestsFeed();

    // Permanent one-time onboarding check: Checks disk file ~/.lunarquest/ and localStorage
    invoke<boolean>("check_onboarding_accepted")
      .then((accepted) => {
        if (accepted) {
          localStorage.setItem("lunarquest_eula_accepted_v1", "true");
          setIsOnboardingModalOpen(false);
        } else {
          const eulaLocal = localStorage.getItem("lunarquest_eula_accepted_v1");
          if (eulaLocal === "true") {
            invoke("save_onboarding_accepted", { accepted: true }).catch(() => {});
            setIsOnboardingModalOpen(false);
          } else {
            setIsOnboardingModalOpen(true);
          }
        }
      })
      .catch(() => {
        const eulaLocal = localStorage.getItem("lunarquest_eula_accepted_v1");
        if (eulaLocal === "true") {
          setIsOnboardingModalOpen(false);
        } else {
          setIsOnboardingModalOpen(true);
        }
      });

    // Silently load cached games from disk if available
    invoke<string>("fetch_discord_detectable_games", { forceRefresh: false })
      .then((jsonStr) => {
        try {
          const parsed = parseDetectableList(jsonStr);
          if (parsed.length > 50) {
            setGames((prev) => {
              const existingIds = new Set(prev.map((g) => g.id));
              const existingNames = new Set(prev.map((g) => g.name.toLowerCase().trim()));
              const newlyAdded = parsed.filter(
                (p) => !existingIds.has(p.id) && !existingNames.has(p.name.toLowerCase().trim()) && p.executables.length > 0
              );
              return [...prev, ...newlyAdded];
            });
          }
        } catch (e) {
          console.debug("Silent cache parse skipped:", e);
        }
      })
      .catch(() => {
        // Cache not available yet; that's fine
      });

    const interval = setInterval(() => {
      refreshActiveGames();
      refreshIpcStatus();
    }, 3000);

    return () => clearInterval(interval);
  }, []);

  // Launch Game Emulation
  const handleLaunchGame = async (game: GameEntry, execName: string) => {
    try {
      const appIdNum = parseInt(game.id, 10) || 0;
      const result = await invoke<ActiveGameRecord>("launch_emulated_game", {
        appId: appIdNum,
        gameName: game.name,
        execName: execName,
      });
      showToast(`Emulation launched for "${game.name}". Process active in OS table!`, "success");

      // Automatically set Discord Rich Presence using the runner's real PID so Discord
      // Quest detection picks up the correct process.
      try {
        await invoke<string>("connect_discord_ipc", {
          clientId: game.id,
          details: "Playing",
          state: game.name,
          startTimestamp: result.launched_at,
          runnerPid: result.runner_pid,
        });
      } catch (ipcErr) {
        // IPC failure is non-fatal — user can connect manually from the IPC tab
        console.warn("Auto IPC connect failed (Discord desktop may not be open):", ipcErr);
      }

      await refreshActiveGames();
    } catch (err: any) {
      showToast(`Launch failed: ${err}`, "error");
    }
  };

  // Stop Game Emulation
  const handleStopGame = async (execName: string) => {
    setIsStopping(true);
    try {
      await invoke("terminate_emulated_game", { execName });
      showToast(`Terminated emulation session for "${execName}".`, "success");
      await refreshActiveGames();
    } catch (err: any) {
      showToast(`Stop failed: ${err}`, "error");
    } finally {
      setIsStopping(false);
    }
  };

  // Stop All Active Sessions
  const handleStopAll = async () => {
    setIsStopping(true);
    try {
      for (const g of activeGames) {
        await invoke("terminate_emulated_game", { execName: g.exec_name });
      }
      showToast(`Terminated all ${activeGames.length} active sessions.`, "success");
      await refreshActiveGames();
    } catch (err: any) {
      showToast(`Stop all failed: ${err}`, "error");
    } finally {
      setIsStopping(false);
    }
  };

  // Connect Discord IPC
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
      const res = await invoke<string>("connect_discord_ipc", {
        clientId,
        details,
        state,
        largeImageKey,
        largeImageText,
        startTimestamp,
      });
      showToast(res, "success");
      await refreshIpcStatus();
    } catch (err: any) {
      showToast(`IPC Connection Error: ${err}`, "error");
    } finally {
      setIsConnectingIpc(false);
    }
  };

  // Disconnect Discord IPC
  const handleDisconnectIpc = async () => {
    try {
      const res = await invoke<string>("disconnect_discord_ipc");
      showToast(res, "success");
      await refreshIpcStatus();
    } catch (err: any) {
      showToast(`Disconnect Error: ${err}`, "error");
    }
  };

  // Select for IPC tab
  const handleSelectForIpc = (game: GameEntry) => {
    setSelectedIpcGame(game);
    setActiveTab("ipc");
  };

  // Fetch Remote Discord Catalog & dynamic cloud active quests feed
  const handleFetchRemoteList = async () => {
    setIsFetchingRemote(true);
    try {
      await fetchActiveQuestsFeed();
      const jsonStr = await invoke<string>("fetch_discord_detectable_games", { forceRefresh: true });
      const parsed = parseDetectableList(jsonStr);

      // Merge avoiding duplicates while preserving popular and live quests at top
      setGames((prev) => {
        const existingIds = new Set(prev.map((g) => g.id));
        const newlyAdded = parsed.filter((p) => !existingIds.has(p.id) && p.executables.length > 0);
        return [...prev, ...newlyAdded];
      });

      showToast(
        `Successfully synced live active quests & Discord directory!`,
        "success"
      );
    } catch (err: any) {
      showToast(`Directory sync failed: ${err}`, "error");
    } finally {
      setIsFetchingRemote(false);
    }
  };

  const handleAddCustomGame = (newGame: GameEntry) => {
    setGames([newGame, ...games]);
    showToast(`Added custom game "${newGame.name}" to catalog!`, "success");
  };

  const activeExecNames = new Set(activeGames.map((g) => g.exec_name));

  return (
    <div className="min-h-screen bg-[#080a0f] text-zinc-100 flex flex-col selection:bg-sky-500/30 selection:text-white font-sans antialiased">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 animate-in fade-in slide-in-from-bottom-5 duration-200">
          <div
            className={`px-4 py-2.5 rounded-xl shadow-2xl flex items-center space-x-2 text-xs font-medium border backdrop-blur-md ${
              toast.type === "success"
                ? "bg-[#0c1a17]/95 border-emerald-500/30 text-emerald-200"
                : "bg-[#1c0f14]/95 border-rose-500/30 text-rose-200"
            }`}
          >
            {toast.type === "success" ? (
              <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {/* Navigation Header */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        openLegalModal={() => setIsLegalModalOpen(true)}
        openUpdateModal={() => setIsUpdateModalOpen(true)}
        openDiscordModal={() => setIsDiscordModalOpen(true)}
        openOnboardingModal={() => setIsOnboardingModalOpen(true)}
        openChangelogModal={() => setIsChangelogModalOpen(true)}
        systemInfo={systemInfo}
        ipcStatus={ipcStatus}
        activeCount={activeGames.length}
      />

      {/* Live Active Quest Timer Bar (Supports Multiple Simultaneous Sessions) */}
      {activeGames.length > 0 && (
        <ActiveQuestBar
          activeGames={activeGames}
          onStop={handleStopGame}
          onStopAll={handleStopAll}
          isStopping={isStopping}
        />
      )}

      {/* Main Content Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === "catalog" && (
          <QuestCatalog
            games={games}
            onLaunchGame={handleLaunchGame}
            onStopGame={handleStopGame}
            onSelectForIpc={handleSelectForIpc}
            activeExecNames={activeExecNames}
            onFetchRemoteList={handleFetchRemoteList}
            isFetchingRemote={isFetchingRemote}
            onAddCustomGame={handleAddCustomGame}
            openDiscordModal={() => setIsDiscordModalOpen(true)}
            currentOs={systemInfo?.os}
          />
        )}

        {activeTab === "video" && <VideoQuestHub />}

        {activeTab === "leaderboard" && <LeaderboardHub />}

        {activeTab === "ipc" && (
          <DirectIpcController
            ipcStatus={ipcStatus}
            onConnectIpc={handleConnectIpc}
            onDisconnectIpc={handleDisconnectIpc}
            isConnecting={isConnectingIpc}
            prefillClientId={selectedIpcGame?.id}
            prefillGameName={selectedIpcGame?.name}
          />
        )}

        {activeTab === "runners" && <RunnersHub />}

        {activeTab === "diagnostics" && (
          <SystemDiagnostics
            systemInfo={systemInfo}
            ipcStatus={ipcStatus}
            onRefresh={refreshSystemInfo}
            isRefreshing={isRefreshingDiagnostics}
          />
        )}
      </main>

      {/* Minimalist Monochrome Footer */}
      <footer className="border-t border-white/10 py-3.5 bg-black text-center text-[11px] text-zinc-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>LunarQuest &copy; 2026 Project Lunar. Minimalist Discord Companion.</span>
          <div className="flex items-center space-x-3 text-zinc-400">
            <a
              href="https://ko-fi.com/1tslunar"
              target="_blank"
              rel="noreferrer"
              className="text-zinc-300 hover:text-white transition-colors"
            >
              Support on Ko-fi
            </a>
            <span>&bull;</span>
            <button
              onClick={() => setIsChangelogModalOpen(true)}
              className="hover:text-zinc-200 transition-colors"
            >
              Changelog (v{CURRENT_VERSION})
            </button>
            <span>&bull;</span>
            <button
              onClick={() => setIsLegalModalOpen(true)}
              className="hover:text-zinc-200 transition-colors"
            >
              Legal Terms
            </button>
            <span>&bull;</span>
            <span>Zero Telemetry</span>
          </div>
        </div>
      </footer>

      {/* Version History & Changelog Modal */}
      <ChangelogModal
        isOpen={isChangelogModalOpen}
        onClose={() => setIsChangelogModalOpen(false)}
      />

      {/* Legal & Regulatory Modal */}
      <LegalDocsModal
        isOpen={isLegalModalOpen}
        onClose={() => setIsLegalModalOpen(false)}
      />

      {/* Auto-Updater Modal */}
      <UpdateModal
        isOpen={isUpdateModalOpen}
        onClose={() => setIsUpdateModalOpen(false)}
        currentVersion={CURRENT_VERSION}
        openChangelog={() => setIsChangelogModalOpen(true)}
      />

      {/* The Lunar Org Discord Bot Support Modal */}
      <DiscordSupportModal
        isOpen={isDiscordModalOpen}
        onClose={() => setIsDiscordModalOpen(false)}
      />

      {/* Onboarding / Setup Guide & EULA Modal */}
      <OnboardingModal
        isOpen={isOnboardingModalOpen}
        onClose={() => setIsOnboardingModalOpen(false)}
        detectedOs={systemInfo?.os}
        onOpenLegal={() => setIsLegalModalOpen(true)}
      />
    </div>
  );
};
