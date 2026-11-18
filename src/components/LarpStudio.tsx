import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Flame,
  Gamepad2,
  Image as ImageIcon,
  Info,
  Layers,
  Link2,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import type { DetectableGame, DiscordIpcStatus, LarpButton, LarpProfile } from "../types";
import { Button } from "./ui/Button";
import { Dialog } from "./ui/Dialog";
import { Field, Input } from "./ui/Input";
import { SegmentedControl } from "./ui/SegmentedControl";
import { Switch } from "./ui/Switch";

interface LarpStudioProps {
  ipcStatus: DiscordIpcStatus | null;
  onRefreshIpcStatus: () => Promise<void>;
  showToast: (message: string, type?: "success" | "error" | "info") => void;
  preferredSocketSlot?: number | null;
  onSelectSocketSlot?: (slot: number) => void;
}

// Built-in Curated LARP Presets with official Discord Application IDs & verified artwork
const CURATED_PRESETS: LarpProfile[] = [
  {
    id: "gta-6-early-access",
    name: "GTA VI · Early Access",
    appId: "1445160676522856458", // Real Grand Theft Auto VI catalog ID
    activityName: "Grand Theft Auto VI",
    activityType: 0,
    details: "Vice City · Story Mode",
    state: "Early Access Alpha v0.8.4",
    largeImage: "https://cdn.discordapp.com/app-icons/1445160676522856458/251322eb2a778edc62ecce8d791e3701.png",
    largeText: "Grand Theft Auto VI — Rockstar Games",
    smallImage: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=150&q=80",
    smallText: "Rockstar RAGE 9 Engine Build",
    timeMode: "backdated",
    backdateHours: 4,
    backdateMinutes: 20,
    countdownMinutes: 60,
    partyEnabled: true,
    partyCurrent: 1,
    partyMax: 4,
    buttonsEnabled: true,
    button1: { label: "Rockstar Newswire", url: "https://www.rockstargames.com" },
    button2Enabled: true,
    button2: { label: "Trailer 2 Premiere", url: "https://www.youtube.com" },
    dualMode: false,
    execName: "GTA6.exe",
  },
  {
    id: "valorant-radiant-ranked",
    name: "VALORANT · Radiant Lobby",
    appId: "700136079562375258",
    activityName: "VALORANT",
    activityType: 0,
    details: "Competitive — Radiant Matchmaking",
    state: "In Match · Match Point (12 - 11)",
    largeImage: "https://cdn.discordapp.com/app-icons/700136079562375258/11f81959f4fdd76ca6c39c59eac256c1.png",
    largeText: "Ascent · Overtime Round 24",
    smallImage: "https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=format&fit=crop&w=150&q=80",
    smallText: "Radiant Rating #14",
    timeMode: "backdated",
    backdateHours: 0,
    backdateMinutes: 38,
    countdownMinutes: 40,
    partyEnabled: true,
    partyCurrent: 4,
    partyMax: 5,
    buttonsEnabled: true,
    button1: { label: "Tracker.gg Stats", url: "https://tracker.gg/valorant" },
    button2Enabled: false,
    button2: { label: "Watch Live Stream", url: "https://twitch.tv" },
    dualMode: false,
    execName: "VALORANT-Win64-Shipping.exe",
  },
  {
    id: "cs2-major-final",
    name: "Counter-Strike 2 · Major Final",
    appId: "1158877933042143272",
    activityName: "Counter-Strike 2",
    activityType: 5, // Competing
    details: "PGL Major Grand Final · Mirage",
    state: "Score: 15 - 14 (Championship Point)",
    largeImage: "https://cdn.discordapp.com/app-icons/1158877933042143272/558f5a26ecb3b17c3dea3d15c1df537a.png",
    largeText: "Valve Counter-Strike 2",
    smallImage: "https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=150&q=80",
    smallText: "Premier Rating 29,840",
    timeMode: "backdated",
    backdateHours: 1,
    backdateMinutes: 45,
    countdownMinutes: 60,
    partyEnabled: true,
    partyCurrent: 5,
    partyMax: 5,
    buttonsEnabled: true,
    button1: { label: "HLTV Match Stats", url: "https://www.hltv.org" },
    button2Enabled: true,
    button2: { label: "Steam Community", url: "https://store.steampowered.com" },
    dualMode: false,
    execName: "cs2.exe",
  },
  {
    id: "bloodborne-pc",
    name: "Bloodborne PC · 60FPS Port",
    appId: "1440139778141196421",
    activityName: "Bloodborne",
    activityType: 0,
    details: "Hunter's Dream · Paleblood Sky",
    state: "NG+7 · Level 544 (All Bosses)",
    largeImage: "https://cdn.discordapp.com/app-icons/1440139778141196421/e697c1cb07ddd48aa26445c755920301.png",
    largeText: "Bloodborne 4K 60FPS Remaster",
    smallImage: "https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=150&q=80",
    smallText: "Insight: 99",
    timeMode: "backdated",
    backdateHours: 72,
    backdateMinutes: 15,
    countdownMinutes: 180,
    partyEnabled: false,
    partyCurrent: 1,
    partyMax: 1,
    buttonsEnabled: true,
    button1: { label: "Bloodborne Wiki", url: "https://bloodborne.wiki.fextralife.com" },
    button2Enabled: false,
    button2: { label: "Soundtrack", url: "https://open.spotify.com" },
    dualMode: false,
    execName: "Bloodborne.exe",
  },
  {
    id: "unreal-engine-6",
    name: "Unreal Engine 6 · Shaders",
    appId: "383226320970055681",
    activityName: "Unreal Engine 6",
    activityType: 0,
    details: "Compiling Shaders (48,219 remaining)",
    state: "Lumen + Nanite Realtime Raytracing",
    largeImage: "https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=600&q=80",
    largeText: "Epic Games Unreal Engine 6",
    smallImage: "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=150&q=80",
    smallText: "C++ Native Clang Compile",
    timeMode: "backdated",
    backdateHours: 14,
    backdateMinutes: 12,
    countdownMinutes: 120,
    partyEnabled: false,
    partyCurrent: 1,
    partyMax: 1,
    buttonsEnabled: true,
    button1: { label: "UE6 Documentation", url: "https://docs.unrealengine.com" },
    button2Enabled: false,
    button2: { label: "GitHub Repo", url: "https://github.com" },
    dualMode: false,
    execName: "UnrealEditor.exe",
  },
];

// Preset quick status badges for easy 1-click selection
const PRESET_BADGES = {
  LIVE: {
    label: "LIVE",
    url: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=150&q=80",
    text: "LIVE NOW",
  },
  RANKED: {
    label: "RANKED",
    url: "https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=format&fit=crop&w=150&q=80",
    text: "Ranked Tier",
  },
  DEV: {
    label: "DEV",
    url: "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=150&q=80",
    text: "Confidential Build",
  },
};

const STORAGE_VAULT_KEY = "lunarquest_larp_vault";
const STORAGE_ACTIVE_KEY = "lunarquest_larp_active";
const STORAGE_AUTORESUME_KEY = "lunarquest_larp_autoresume";

export const LarpStudio: React.FC<LarpStudioProps> = ({
  ipcStatus,
  onRefreshIpcStatus,
  showToast,
  preferredSocketSlot,
  onSelectSocketSlot,
}) => {
  // Vault state (saved loadouts) with auto-migration of fixed GTA VI ID
  const [vault, setVault] = useState<LarpProfile[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_VAULT_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((p: LarpProfile) => {
            if (p.id === "gta-6-early-access" && p.appId === "1261405904797044819") {
              return {
                ...p,
                appId: "1445160676522856458",
                largeImage: "https://cdn.discordapp.com/app-icons/1445160676522856458/251322eb2a778edc62ecce8d791e3701.png",
              };
            }
            return p;
          });
        }
      }
    } catch {}
    return CURATED_PRESETS;
  });

  // Current active profile in composer
  const [current, setCurrent] = useState<LarpProfile>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_ACTIVE_KEY);
      if (stored) {
        const p = JSON.parse(stored);
        if (p?.id === "gta-6-early-access" && p?.appId === "1261405904797044819") {
          return {
            ...p,
            appId: "1445160676522856458",
            largeImage: "https://cdn.discordapp.com/app-icons/1445160676522856458/251322eb2a778edc62ecce8d791e3701.png",
          };
        }
        return p;
      }
    } catch {}
    return CURATED_PRESETS[0];
  });

  const [autoResume, setAutoResume] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_AUTORESUME_KEY) === "true";
  });

  // Collapsible Advanced section (closed by default)
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);

  // Time custom sub-editor open state
  const [showCustomTimeInputs, setShowCustomTimeInputs] = useState(false);

  // Fallback image states
  const [largeImgFailed, setLargeImgFailed] = useState(false);
  const [smallImgFailed, setSmallImgFailed] = useState(false);

  useEffect(() => {
    setLargeImgFailed(false);
  }, [current.largeImage]);

  useEffect(() => {
    setSmallImgFailed(false);
  }, [current.smallImage]);

  // Catalog search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<DetectableGame[]>([]);
  const [isSearchingCatalog, setIsSearchingCatalog] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Interactive Click-to-Edit Refs
  const gameInputRef = useRef<HTMLInputElement>(null);
  const topLineRef = useRef<HTMLInputElement>(null);
  const bottomLineRef = useRef<HTMLInputElement>(null);
  const timeSectionRef = useRef<HTMLDivElement>(null);
  const artworkInputRef = useRef<HTMLInputElement>(null);
  const button1LabelRef = useRef<HTMLInputElement>(null);

  // App ID Guide modal
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  // Connection broadcast state
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [activeBroadcastProfileId, setActiveBroadcastProfileId] = useState<string | null>(null);

  // Live timer tick for preview card
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Save vault & active profile changes to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_VAULT_KEY, JSON.stringify(vault));
    } catch {}
  }, [vault]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ACTIVE_KEY, JSON.stringify(current));
    } catch {}
  }, [current]);

  useEffect(() => {
    localStorage.setItem(STORAGE_AUTORESUME_KEY, autoResume ? "true" : "false");
  }, [autoResume]);

  // Click-outside listener for catalog search dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Debounced catalog search over 25,296 indexed games + Live Quests
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setIsSearchingCatalog(false);
      return;
    }

    setIsSearchingCatalog(true);
    const timeout = setTimeout(async () => {
      try {
        const results = await invoke<DetectableGame[]>("query_detectable_games", {
          query: trimmed,
          limit: 10,
        });
        setSearchResults(results);
        setIsSearchOpen(true);
      } catch (err) {
        console.warn("Catalog search failed:", err);
      } finally {
        setIsSearchingCatalog(false);
      }
    }, 180);

    return () => clearTimeout(timeout);
  }, [searchQuery]);

  // Handle selecting a catalog game
  const handleSelectGame = (game: DetectableGame) => {
    const iconUrl = game.icon_hash
      ? `https://cdn.discordapp.com/app-icons/${game.id}/${game.icon_hash}.png`
      : "";
    const execName = game.executables?.[0]?.name || `${game.name.replace(/[^a-zA-Z0-9]/g, "")}.exe`;

    setCurrent((prev) => ({
      ...prev,
      appId: game.id,
      activityName: game.name,
      largeImage: iconUrl || prev.largeImage,
      largeText: game.name,
      execName,
    }));
    setIsSearchOpen(false);
    setSearchQuery("");
    showToast(`Loaded "${game.name}" from catalog.`, "success");
  };

  // Handle setting custom game title directly
  const handleUseCustomTitle = (title: string) => {
    setCurrent((prev) => ({
      ...prev,
      activityName: title,
    }));
    setIsSearchOpen(false);
    setSearchQuery("");
    showToast(`Set custom game title: "${title}".`, "info");
  };

  // Interactive Click-to-Edit Smooth Focus Handler
  const focusInput = (
    ref: React.RefObject<HTMLInputElement | HTMLDivElement | null>,
    requireAdvanced = false
  ) => {
    if (requireAdvanced) {
      setIsAdvancedOpen(true);
    }
    setTimeout(() => {
      if (ref.current) {
        ref.current.scrollIntoView({ behavior: "smooth", block: "center" });
        if ("focus" in ref.current && typeof ref.current.focus === "function") {
          ref.current.focus();
        }
      }
    }, 60);
  };

  // Compute start/end timestamps based on spoofer mode
  const computedTimestamps = useMemo(() => {
    const currentUnix = Math.floor(now / 1000);
    switch (current.timeMode) {
      case "elapsed":
        return { start: currentUnix, end: undefined };
      case "backdated": {
        const offsetSeconds = (current.backdateHours || 0) * 3600 + (current.backdateMinutes || 0) * 60;
        return { start: currentUnix - offsetSeconds, end: undefined };
      }
      case "countdown": {
        const remainingSeconds = (current.countdownMinutes || 30) * 60;
        return { start: undefined, end: currentUnix + remainingSeconds };
      }
      case "off":
      default:
        return { start: undefined, end: undefined };
    }
  }, [current.timeMode, current.backdateHours, current.backdateMinutes, current.countdownMinutes, now]);

  // Formatted timer string for Live Card preview
  const previewTimerString = useMemo(() => {
    if (current.timeMode === "off") return null;

    if (current.timeMode === "countdown") {
      const remainingSec = (current.countdownMinutes || 30) * 60;
      const m = Math.floor(remainingSec / 60);
      const s = remainingSec % 60;
      return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")} remaining`;
    }

    let elapsedSec = 0;
    if (current.timeMode === "backdated") {
      elapsedSec = (current.backdateHours || 0) * 3600 + (current.backdateMinutes || 0) * 60;
    }
    const h = Math.floor(elapsedSec / 3600);
    const m = Math.floor((elapsedSec % 3600) / 60);
    const s = elapsedSec % 60;

    if (h > 0) {
      return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")} elapsed`;
    }
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")} elapsed`;
  }, [current.timeMode, current.backdateHours, current.backdateMinutes, current.countdownMinutes]);

  // Activity Type Label for Preview Header
  const activityHeaderLabel = useMemo(() => {
    switch (current.activityType) {
      case 2:
        return "LISTENING TO";
      case 3:
        return "WATCHING";
      case 5:
        return "COMPETING IN";
      case 0:
      default:
        return "PLAYING A GAME";
    }
  }, [current.activityType]);

  // Broadcast to Discord via Rust IPC
  const handleBroadcast = async () => {
    if (!current.appId.trim()) {
      showToast("Please provide a valid 17–20 digit Discord Application ID.", "error");
      return;
    }

    setIsBroadcasting(true);
    try {
      const buttons: LarpButton[] = [];
      if (current.buttonsEnabled && current.button1.label.trim() && current.button1.url.trim()) {
        buttons.push({ label: current.button1.label.trim(), url: current.button1.url.trim() });
      }
      if (current.buttonsEnabled && current.button2Enabled && current.button2.label.trim() && current.button2.url.trim()) {
        buttons.push({ label: current.button2.label.trim(), url: current.button2.url.trim() });
      }

      let runnerPid: number | undefined;
      if (current.dualMode && current.execName?.trim()) {
        try {
          const spawnRes = await invoke<{ runner_pid: number }>("launch_emulated_game", {
            appId: current.appId,
            gameName: current.activityName || "Custom Activity",
            execName: current.execName.trim(),
            durationSeconds: 0,
            safePace: true,
          });
          runnerPid = spawnRes.runner_pid;
        } catch (spawnErr) {
          console.warn("Dual mode native process launch warning:", spawnErr);
        }
      }

      const payload = {
        clientId: current.appId.trim(),
        name: current.activityName?.trim() || undefined,
        activityType: current.activityType,
        details: current.details?.trim() || undefined,
        state: current.state?.trim() || undefined,
        largeImageKey: current.largeImage?.trim() || undefined,
        largeImageText: current.largeText?.trim() || undefined,
        smallImageKey: current.smallImage?.trim() || undefined,
        smallImageText: current.smallText?.trim() || undefined,
        startTimestamp: computedTimestamps.start,
        endTimestamp: computedTimestamps.end,
        partyCurrent: current.partyEnabled ? current.partyCurrent : undefined,
        partyMax: current.partyEnabled ? current.partyMax : undefined,
        buttons: buttons.length > 0 ? buttons : undefined,
        runnerPid,
        socketSlot: preferredSocketSlot ?? undefined,
      };

      const res = await invoke<string>("set_larp_activity", { payload });
      setActiveBroadcastProfileId(current.id);
      showToast(res || "LARP Rich Presence broadcasted to Discord.", "success");
      await onRefreshIpcStatus();
    } catch (err) {
      showToast(`Broadcast failed: ${String(err)}`, "error");
    } finally {
      setIsBroadcasting(false);
    }
  };

  // Stop broadcasting
  const handleStop = async () => {
    setIsBroadcasting(true);
    try {
      await invoke<string>("disconnect_discord_ipc");
      if (current.dualMode && current.execName?.trim()) {
        await invoke<string>("terminate_emulated_game", { execName: current.execName.trim() }).catch(() => {});
      }
      setActiveBroadcastProfileId(null);
      showToast("LARP presence stopped cleanly.", "info");
      await onRefreshIpcStatus();
    } catch (err) {
      showToast(`Stop error: ${String(err)}`, "error");
    } finally {
      setIsBroadcasting(false);
    }
  };

  // Profile management helpers
  const handleSaveProfile = () => {
    const existingIndex = vault.findIndex((p) => p.id === current.id);
    if (existingIndex >= 0) {
      const updated = [...vault];
      updated[existingIndex] = current;
      setVault(updated);
      showToast(`Updated "${current.name}" in Vault.`, "success");
    } else {
      setVault((prev) => [current, ...prev]);
      showToast(`Saved "${current.name}" to Vault.`, "success");
    }
  };

  const handleSaveAsNew = () => {
    const newName = `${current.name} (Copy)`;
    const newId = `larp-${Date.now()}`;
    const newProfile = { ...current, id: newId, name: newName };
    setVault((prev) => [newProfile, ...prev]);
    setCurrent(newProfile);
    showToast(`Created new profile "${newName}".`, "success");
  };

  const handleDeleteProfile = (id: string) => {
    if (vault.length <= 1) {
      showToast("Cannot delete the last remaining profile.", "error");
      return;
    }
    const filtered = vault.filter((p) => p.id !== id);
    setVault(filtered);
    if (current.id === id) {
      setCurrent(filtered[0]);
    }
    showToast("Profile removed from Vault.", "info");
  };

  const handleExportJson = () => {
    try {
      const blob = new Blob([JSON.stringify(vault, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `lunarquest-larp-vault-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      showToast("Exported LARP profiles JSON.", "success");
    } catch (err) {
      showToast(`Export error: ${String(err)}`, "error");
    }
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setVault(parsed);
          setCurrent(parsed[0]);
          showToast(`Imported ${parsed.length} profiles into Vault.`, "success");
        } else {
          showToast("Invalid JSON profile list format.", "error");
        }
      } catch {
        showToast("Failed to parse JSON file.", "error");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const isCurrentActiveBroadcast = activeBroadcastProfileId === current.id && ipcStatus?.is_connected;

  return (
    <div className="mx-auto max-w-7xl space-y-6 pt-1 pb-16">
      {/* View Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--border-subtle)] pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/5">
              <Sparkles className="h-4 w-4 text-[var(--text-primary)]" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
              LARP Studio
            </h1>
            <span className="rounded border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
              Rich Presence Studio
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--text-tertiary)]">
            Broadcast custom games, unreleased titles, backdated playtimes, and animated artwork to Discord via local IPC.
          </p>
        </div>

        {/* Global Controls & Status */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Socket Indicator Pill */}
          <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-1.5 text-xs">
            <span
              className={`h-2 w-2 rounded-full ${
                ipcStatus?.is_connected ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]" : "bg-zinc-600"
              }`}
            />
            <span className="font-mono text-[11px] text-[var(--text-secondary)]">
              {ipcStatus?.is_connected
                ? ipcStatus.socket_path
                  ? ipcStatus.socket_path.split("/").pop() || "Connected"
                  : "Active"
                : "Disconnected"}
            </span>
          </div>

          <Button variant="secondary" compact onClick={handleSaveProfile}>
            <Check className="h-3.5 w-3.5 mr-1.5 text-emerald-400" />
            Save Profile
          </Button>

          <Button variant="secondary" compact onClick={handleSaveAsNew}>
            <Copy className="h-3.5 w-3.5 mr-1.5" />
            Save As New
          </Button>

          <Button variant="secondary" compact onClick={handleExportJson} title="Export Vault JSON">
            <Download className="h-3.5 w-3.5" />
          </Button>

          <label className="cursor-pointer">
            <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
            <div
              className="flex h-8 w-8 items-center justify-center rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              title="Import Vault JSON"
            >
              <Upload className="h-3.5 w-3.5" />
            </div>
          </label>
        </div>
      </div>

      {/* Preset Vault Strip */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-tertiary)]">
            Saved Loadouts &amp; Curated Presets
          </span>
          <span className="font-mono text-[10px] text-[var(--text-tertiary)]">
            {vault.length} profiles
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {vault.map((preset) => {
            const isSelected = preset.id === current.id;
            const isBroadcastingThis = activeBroadcastProfileId === preset.id && ipcStatus?.is_connected;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setCurrent(preset)}
                className={`group relative flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-all ${
                  isSelected
                    ? "border-white/30 bg-white/10 text-white font-medium shadow-sm"
                    : "border-white/5 bg-zinc-900/60 text-zinc-400 hover:border-white/15 hover:bg-zinc-900 hover:text-zinc-200"
                }`}
              >
                {isBroadcastingThis ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-zinc-600" />
                )}
                <span>{preset.name}</span>
                {vault.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteProfile(preset.id);
                    }}
                    className="ml-1 opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-rose-400 transition-opacity"
                    title="Delete profile"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2-Column Split Workspace */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* LEFT COLUMN: Simplified 4-Part Composer + Collapsible Advanced (7 Cols) */}
        <div className="lg:col-span-7 space-y-5">
          {/* STEP 1: Pick Any Game */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-base)] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Gamepad2 className="h-4 w-4 text-cyan-400" />
                <span>Step 1 · Pick Any Game</span>
              </div>
              <span className="font-mono text-[10px] text-zinc-500">
                25,296 Discord Titles + Custom
              </span>
            </div>

            {/* Instant Catalog Search Input */}
            <div ref={searchContainerRef} className="relative">
              <Field
                label="Choose a game or type any custom title"
                hint="Selecting a game silently auto-fills its verified Discord ID and icon"
              >
                <div className="relative">
                  <Input
                    ref={gameInputRef}
                    value={searchQuery.length > 0 ? searchQuery : current.activityName || ""}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setCurrent((prev) => ({ ...prev, activityName: e.target.value }));
                    }}
                    onFocus={() => {
                      if (searchQuery.trim().length > 0) setIsSearchOpen(true);
                    }}
                    placeholder="Choose a game or type any custom title (e.g. GTA VI, Valorant, Half-Life 3)..."
                    className="pl-9 pr-9"
                  />
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500 pointer-events-none" />
                  {isSearchingCatalog && (
                    <div className="absolute right-3 top-3 h-3 w-3 rounded-full border-2 border-white/20 border-t-white animate-spin" />
                  )}
                </div>
              </Field>

              {/* Dropdown Results */}
              {isSearchOpen && (
                <div className="absolute z-50 left-0 right-0 mt-1 max-h-64 overflow-y-auto rounded-lg border border-white/10 bg-[#121214] p-1.5 shadow-2xl backdrop-blur-xl">
                  {searchResults.map((game) => (
                    <button
                      key={game.id}
                      type="button"
                      onClick={() => handleSelectGame(game)}
                      className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-xs transition-colors hover:bg-white/10"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {game.icon_hash ? (
                          <img
                            src={`https://cdn.discordapp.com/app-icons/${game.id}/${game.icon_hash}.png`}
                            alt=""
                            className="h-6 w-6 rounded bg-zinc-800 object-cover shrink-0"
                            onError={(e) => {
                              (e.target as HTMLElement).style.display = "none";
                            }}
                          />
                        ) : (
                          <div className="flex h-6 w-6 items-center justify-center rounded bg-zinc-800 font-mono text-[10px] text-zinc-400 shrink-0">
                            {game.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <span className="truncate font-medium text-white">{game.name}</span>
                      </div>
                      <span className="font-mono text-[10px] text-zinc-500 shrink-0">
                        {game.id}
                      </span>
                    </button>
                  ))}

                  {/* Always show custom game title fallback action */}
                  {searchQuery.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleUseCustomTitle(searchQuery.trim())}
                      className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-xs transition-colors hover:bg-white/10 text-cyan-400 font-medium border-t border-white/5"
                    >
                      <Plus className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        Use <strong>&quot;{searchQuery.trim()}&quot;</strong> as Custom Game Title
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Activity Type Selector (clean, no raw 0/2/3/5 numbers) */}
            <div className="space-y-1.5 pt-1">
              <label className="text-xs font-medium text-[var(--text-secondary)]">Activity Status</label>
              <SegmentedControl
                ariaLabel="Activity Type"
                value={String(current.activityType) as "0" | "2" | "3" | "5"}
                onChange={(val) => setCurrent({ ...current, activityType: Number(val) as 0 | 2 | 3 | 5 })}
                options={[
                  { value: "0", label: "Playing" },
                  { value: "2", label: "Listening" },
                  { value: "3", label: "Watching" },
                  { value: "5", label: "Competing" },
                ]}
              />
            </div>
          </div>

          {/* STEP 2: Status Text */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-base)] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Layers className="h-4 w-4 text-emerald-400" />
                <span>Step 2 · Status Text</span>
              </div>

              {/* Compact Inline Squad Size Toggle Pill */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCurrent({ ...current, partyEnabled: !current.partyEnabled })}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-mono transition-colors ${
                    current.partyEnabled
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
                      : "border-white/10 bg-white/5 text-zinc-400 hover:text-white"
                  }`}
                  title="Toggle party size display"
                >
                  <Users className="h-3 w-3" />
                  <span>
                    {current.partyEnabled
                      ? `Squad (${current.partyCurrent}/${current.partyMax})`
                      : "+ Squad Size"}
                  </span>
                </button>

                {current.partyEnabled && (
                  <div className="flex items-center gap-1.5 text-xs font-mono text-zinc-400 bg-zinc-900/80 px-2 py-0.5 rounded border border-white/5">
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={current.partyCurrent}
                      onChange={(e) =>
                        setCurrent({
                          ...current,
                          partyCurrent: Math.max(1, parseInt(e.target.value) || 1),
                        })
                      }
                      className="w-10 rounded border border-white/10 bg-black px-1 py-0.5 text-center text-white text-xs"
                      title="Current squad size"
                    />
                    <span>/</span>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={current.partyMax}
                      onChange={(e) =>
                        setCurrent({
                          ...current,
                          partyMax: Math.max(1, parseInt(e.target.value) || 1),
                        })
                      }
                      className="w-10 rounded border border-white/10 bg-black px-1 py-0.5 text-center text-white text-xs"
                      title="Max squad size"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Top Line (What you're doing)">
                <Input
                  ref={topLineRef}
                  value={current.details}
                  onChange={(e) => setCurrent({ ...current, details: e.target.value })}
                  placeholder="e.g. Vice City · Story Mode"
                  maxLength={128}
                />
              </Field>

              <Field label="Bottom Line (Squad or match status)">
                <Input
                  ref={bottomLineRef}
                  value={current.state}
                  onChange={(e) => setCurrent({ ...current, state: e.target.value })}
                  placeholder="e.g. In Lobby · Competitive"
                  maxLength={128}
                />
              </Field>
            </div>
          </div>

          {/* STEP 3: Fake Playtime */}
          <div ref={timeSectionRef} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-base)] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Clock className="h-4 w-4 text-purple-400" />
                <span>Step 3 · Fake Playtime</span>
              </div>
              <span className="font-mono text-[10px] text-zinc-500">
                1-Click Preset Chips
              </span>
            </div>

            {/* 1-Click Playtime Chips */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setCurrent({ ...current, timeMode: "elapsed" });
                  setShowCustomTimeInputs(false);
                }}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-mono transition-all ${
                  current.timeMode === "elapsed"
                    ? "border-purple-500/50 bg-purple-500/15 text-white font-medium shadow-sm"
                    : "border-white/10 bg-white/5 text-zinc-400 hover:text-white"
                }`}
              >
                <span>Live (00:00)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCurrent({ ...current, timeMode: "backdated", backdateHours: 2, backdateMinutes: 0 });
                  setShowCustomTimeInputs(false);
                }}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-mono transition-all ${
                  current.timeMode === "backdated" && current.backdateHours === 2 && current.backdateMinutes === 0
                    ? "border-purple-500/50 bg-purple-500/15 text-white font-medium shadow-sm"
                    : "border-white/10 bg-white/5 text-zinc-400 hover:text-white"
                }`}
              >
                <span>+2 Hours</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCurrent({ ...current, timeMode: "backdated", backdateHours: 12, backdateMinutes: 0 });
                  setShowCustomTimeInputs(false);
                }}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-mono transition-all ${
                  current.timeMode === "backdated" && current.backdateHours === 12 && current.backdateMinutes === 0
                    ? "border-purple-500/50 bg-purple-500/15 text-white font-medium shadow-sm"
                    : "border-white/10 bg-white/5 text-zinc-400 hover:text-white"
                }`}
              >
                <span>+12 Hours</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCurrent({ ...current, timeMode: "backdated", backdateHours: 100, backdateMinutes: 0 });
                  setShowCustomTimeInputs(false);
                }}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-mono transition-all ${
                  current.timeMode === "backdated" && current.backdateHours === 100 && current.backdateMinutes === 0
                    ? "border-purple-500/50 bg-purple-500/15 text-white font-medium shadow-sm"
                    : "border-white/10 bg-white/5 text-zinc-400 hover:text-white"
                }`}
              >
                <span>+100 Hours</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowCustomTimeInputs(true);
                  if (current.timeMode === "off" || current.timeMode === "elapsed") {
                    setCurrent({ ...current, timeMode: "backdated", backdateHours: 5, backdateMinutes: 0 });
                  }
                }}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-mono transition-all ${
                  showCustomTimeInputs ||
                  (current.timeMode === "countdown" ||
                    (current.timeMode === "backdated" &&
                      ![2, 12, 100].includes(current.backdateHours)))
                    ? "border-purple-500/50 bg-purple-500/15 text-white font-medium shadow-sm"
                    : "border-white/10 bg-white/5 text-zinc-400 hover:text-white"
                }`}
              >
                <span>Custom...</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCurrent({ ...current, timeMode: "off" });
                  setShowCustomTimeInputs(false);
                }}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-mono transition-all ${
                  current.timeMode === "off"
                    ? "border-purple-500/50 bg-purple-500/15 text-white font-medium shadow-sm"
                    : "border-white/10 bg-white/5 text-zinc-400 hover:text-white"
                }`}
              >
                <span>Hidden</span>
              </button>
            </div>

            {/* Custom Time Sub-Editor (revealed when Custom... is clicked) */}
            {(showCustomTimeInputs ||
              (current.timeMode === "backdated" && ![2, 12, 100].includes(current.backdateHours)) ||
              current.timeMode === "countdown") && (
              <div className="rounded-lg border border-white/5 bg-zinc-900/50 p-3.5 space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-zinc-300 font-medium">Fine-tune playtime or countdown</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setCurrent({ ...current, timeMode: "backdated" })}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors ${
                        current.timeMode === "backdated"
                          ? "bg-white/15 text-white"
                          : "text-zinc-500 hover:text-zinc-300"
                      }`}
                    >
                      Backdate
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrent({ ...current, timeMode: "countdown" })}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors ${
                        current.timeMode === "countdown"
                          ? "bg-white/15 text-white"
                          : "text-zinc-500 hover:text-zinc-300"
                      }`}
                    >
                      Countdown
                    </button>
                  </div>
                </div>

                {current.timeMode === "countdown" ? (
                  <Field label="Minutes Remaining (Countdown)" hint="Discord displays 'XX:XX remaining'">
                    <Input
                      type="number"
                      min={1}
                      max={1440}
                      value={current.countdownMinutes}
                      onChange={(e) =>
                        setCurrent({
                          ...current,
                          countdownMinutes: Math.max(1, parseInt(e.target.value) || 1),
                        })
                      }
                    />
                  </Field>
                ) : (
                  <div className="grid grid-cols-2 gap-4">
                    <Field label="Hours Elapsed">
                      <Input
                        type="number"
                        min={0}
                        max={999}
                        value={current.backdateHours}
                        onChange={(e) =>
                          setCurrent({
                            ...current,
                            backdateHours: Math.max(0, parseInt(e.target.value) || 0),
                          })
                        }
                      />
                    </Field>
                    <Field label="Minutes Elapsed">
                      <Input
                        type="number"
                        min={0}
                        max={59}
                        value={current.backdateMinutes}
                        onChange={(e) =>
                          setCurrent({
                            ...current,
                            backdateMinutes: Math.min(59, Math.max(0, parseInt(e.target.value) || 0)),
                          })
                        }
                      />
                    </Field>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* STEP 4: Cover Art */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-base)] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <ImageIcon className="h-4 w-4 text-amber-400" />
                <span>Step 4 · Cover Art</span>
              </div>
              <span className="font-mono text-[10px] text-zinc-500">
                Visual Art &amp; Corner Badge
              </span>
            </div>

            {/* Custom Image or GIF URL Input */}
            <Field
              label="Custom Image or GIF URL (optional)"
              hint="Uses official game icon automatically if left blank. Accepts direct https:// image, GIF, or Tenor URLs"
            >
              <Input
                ref={artworkInputRef}
                value={current.largeImage}
                onChange={(e) => setCurrent({ ...current, largeImage: e.target.value })}
                placeholder="https://... or discord_asset_key (uses official icon if blank)"
              />
            </Field>

            {/* 1-Click Corner Badge Pills */}
            <div className="space-y-1.5 pt-1">
              <label className="text-xs font-medium text-[var(--text-secondary)]">Corner Status Badge</label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCurrent({ ...current, smallImage: "", smallText: "" })}
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-mono transition-all ${
                    !current.smallImage
                      ? "border-amber-500/50 bg-amber-500/15 text-white font-medium"
                      : "border-white/10 bg-white/5 text-zinc-400 hover:text-white"
                  }`}
                >
                  <span>None</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setCurrent({
                      ...current,
                      smallImage: PRESET_BADGES.LIVE.url,
                      smallText: PRESET_BADGES.LIVE.text,
                    })
                  }
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-mono transition-all ${
                    current.smallImage === PRESET_BADGES.LIVE.url
                      ? "border-amber-500/50 bg-amber-500/15 text-white font-medium"
                      : "border-white/10 bg-white/5 text-zinc-400 hover:text-white"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
                  <span>LIVE</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setCurrent({
                      ...current,
                      smallImage: PRESET_BADGES.RANKED.url,
                      smallText: PRESET_BADGES.RANKED.text,
                    })
                  }
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-mono transition-all ${
                    current.smallImage === PRESET_BADGES.RANKED.url
                      ? "border-amber-500/50 bg-amber-500/15 text-white font-medium"
                      : "border-white/10 bg-white/5 text-zinc-400 hover:text-white"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
                  <span>RANKED</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setCurrent({
                      ...current,
                      smallImage: PRESET_BADGES.DEV.url,
                      smallText: PRESET_BADGES.DEV.text,
                    })
                  }
                  className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-mono transition-all ${
                    current.smallImage === PRESET_BADGES.DEV.url
                      ? "border-amber-500/50 bg-amber-500/15 text-white font-medium"
                      : "border-white/10 bg-white/5 text-zinc-400 hover:text-white"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-purple-400" />
                  <span>DEV</span>
                </button>
              </div>
            </div>
          </div>

          {/* COLLAPSIBLE ADVANCED OPTIONS ACCORDION (CLOSED BY DEFAULT) */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-base)] overflow-hidden transition-all">
            <button
              type="button"
              onClick={() => setIsAdvancedOpen(!isAdvancedOpen)}
              className="w-full flex items-center justify-between p-4 text-left transition-colors hover:bg-white/[0.02]"
            >
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                <span className="text-zinc-500 font-mono">[+]</span>
                <span>Advanced Options</span>
                <span className="text-[10px] font-normal text-zinc-500 font-mono">
                  (Buttons, Custom App ID, Tooltips, Native Process)
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                <span>{isAdvancedOpen ? "Collapse" : "Expand"}</span>
                {isAdvancedOpen ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </div>
            </button>

            {isAdvancedOpen && (
              <div className="border-t border-[var(--border-subtle)] p-5 space-y-6 bg-black/20">
                {/* Advanced Item 1: Clickable Profile Buttons */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold text-white">
                        <Link2 className="h-3.5 w-3.5 text-sky-400" />
                        <span>Profile Buttons (1–2 links)</span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        Add up to 2 clickable links shown on your profile to friends and server members.
                      </p>
                    </div>
                    <Switch
                      checked={current.buttonsEnabled}
                      onCheckedChange={(checked) => setCurrent({ ...current, buttonsEnabled: checked })}
                      label="Enable profile buttons"
                    />
                  </div>

                  {current.buttonsEnabled && (
                    <div className="space-y-3 pt-2">
                      {/* Button 1 */}
                      <div className="rounded-lg border border-white/5 bg-zinc-900/40 p-3 space-y-2">
                        <span className="font-mono text-[10px] text-zinc-400 uppercase">Primary Button</span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <Field label="Button Label (Max 32 Chars)">
                            <Input
                              ref={button1LabelRef}
                              value={current.button1.label}
                              onChange={(e) =>
                                setCurrent({
                                  ...current,
                                  button1: { ...current.button1, label: e.target.value },
                                })
                              }
                              placeholder="e.g. Join Game Server"
                              maxLength={32}
                            />
                          </Field>
                          <Field label="Destination URL (https://)">
                            <Input
                              value={current.button1.url}
                              onChange={(e) =>
                                setCurrent({
                                  ...current,
                                  button1: { ...current.button1, url: e.target.value },
                                })
                              }
                              placeholder="https://discord.gg/..."
                            />
                          </Field>
                        </div>
                      </div>

                      {/* Button 2 */}
                      <div className="rounded-lg border border-white/5 bg-zinc-900/40 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] text-zinc-400 uppercase">
                            Secondary Button (Optional)
                          </span>
                          <Switch
                            checked={current.button2Enabled}
                            onCheckedChange={(checked) => setCurrent({ ...current, button2Enabled: checked })}
                            label="Enable second button"
                          />
                        </div>
                        {current.button2Enabled && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                            <Field label="Button Label (Max 32 Chars)">
                              <Input
                                value={current.button2.label}
                                onChange={(e) =>
                                  setCurrent({
                                    ...current,
                                    button2: { ...current.button2, label: e.target.value },
                                  })
                                }
                                placeholder="e.g. View Website"
                                maxLength={32}
                              />
                            </Field>
                            <Field label="Destination URL (https://)">
                              <Input
                                value={current.button2.url}
                                onChange={(e) =>
                                  setCurrent({
                                    ...current,
                                    button2: { ...current.button2, url: e.target.value },
                                  })
                                }
                                placeholder="https://..."
                              />
                            </Field>
                          </div>
                        )}
                      </div>

                      <p className="text-[10px] text-zinc-500 font-mono">
                        Note: Discord hides self-clicks on your own profile card, but all friends, server members, and mobile clients see and can click your buttons!
                      </p>
                    </div>
                  )}
                </div>

                {/* Advanced Item 2: Custom Discord Application ID */}
                <div className="border-t border-white/5 pt-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold text-white">Discord Application ID</div>
                      <p className="text-[11px] text-zinc-400">
                        The registered Discord App ID that determines your game header and official icon on stock Discord clients.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsGuideOpen(true)}
                      className="flex items-center gap-1 font-mono text-[10px] text-cyan-400 hover:text-cyan-300 transition-colors"
                    >
                      <Info className="h-3 w-3" />
                      <span>Custom Title Guide</span>
                    </button>
                  </div>
                  <Input
                    value={current.appId}
                    onChange={(e) => setCurrent({ ...current, appId: e.target.value.replace(/\D/g, "") })}
                    placeholder="e.g. 1445160676522856458"
                    maxLength={20}
                  />
                </div>

                {/* Advanced Item 3: Hover Tooltips */}
                <div className="border-t border-white/5 pt-4 space-y-3">
                  <div>
                    <div className="text-xs font-semibold text-white">Artwork Hover Tooltips</div>
                    <p className="text-[11px] text-zinc-400">
                      Custom text displayed when someone hovers their mouse over your activity artwork or corner badge.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Field label="Cover Art Tooltip">
                      <Input
                        value={current.largeText}
                        onChange={(e) => setCurrent({ ...current, largeText: e.target.value })}
                        placeholder="e.g. Grand Theft Auto VI — Rockstar Games"
                        maxLength={128}
                      />
                    </Field>
                    <Field label="Corner Badge Tooltip">
                      <Input
                        value={current.smallText}
                        onChange={(e) => setCurrent({ ...current, smallText: e.target.value })}
                        placeholder="e.g. LIVE NOW or Ranked Partner"
                        maxLength={128}
                      />
                    </Field>
                  </div>
                </div>

                {/* Advanced Item 4: Custom Small Corner Badge URL */}
                <div className="border-t border-white/5 pt-4 space-y-2">
                  <div>
                    <div className="text-xs font-semibold text-white">Small Corner Badge URL</div>
                    <p className="text-[11px] text-zinc-400">
                      Direct image or GIF URL for a custom corner badge if you don&apos;t use the preset badges above.
                    </p>
                  </div>
                  <Input
                    value={current.smallImage}
                    onChange={(e) => setCurrent({ ...current, smallImage: e.target.value })}
                    placeholder="https://... or badge_key"
                  />
                </div>

                {/* Advanced Item 5: Native Process Emulation (Dual-Mode Spoofing) */}
                <div className="border-t border-white/5 pt-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold text-white">
                        <Terminal className="h-3.5 w-3.5 text-rose-400" />
                        <span>Native Process Emulation (Dual-Mode Spoofing)</span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-0.5">
                        Spawns a background dummy process matching the game executable so Discord&apos;s desktop scanner detects it natively.
                      </p>
                    </div>
                    <Switch
                      checked={current.dualMode}
                      onCheckedChange={(checked) => setCurrent({ ...current, dualMode: checked })}
                      label="Enable dual mode"
                    />
                  </div>

                  {current.dualMode && (
                    <Field label="Executable Name" hint="Process name detected by Discord's OS scanner">
                      <Input
                        value={current.execName || ""}
                        onChange={(e) => setCurrent({ ...current, execName: e.target.value })}
                        placeholder="e.g. GTA6.exe or VALORANT-Win64-Shipping.exe"
                      />
                    </Field>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Sticky Live Discord Profile Preview & Broadcast Action (5 Cols) */}
        <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-4">
          {/* Broadcast Action Card */}
          <div className="rounded-xl border border-white/10 bg-gradient-to-b from-zinc-900 to-[#0c0c0e] p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Broadcast Controls
              </span>
              {ipcStatus?.available_slots && ipcStatus.available_slots.length > 1 && onSelectSocketSlot && (
                <div className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-400">
                  <span>Slot:</span>
                  <select
                    value={preferredSocketSlot ?? ipcStatus.available_slots[0]}
                    onChange={(e) => onSelectSocketSlot(Number(e.target.value))}
                    className="rounded bg-black border border-white/10 px-1.5 py-0.5 text-white"
                  >
                    {ipcStatus.available_slots.map((s) => (
                      <option key={s} value={s}>
                        discord-ipc-{s}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Main Action Buttons */}
            <div className="flex gap-2">
              <Button
                variant="primary"
                disabled={isBroadcasting}
                onClick={handleBroadcast}
                className="flex-1 font-semibold"
              >
                {isBroadcasting ? (
                  <span className="flex items-center gap-2">
                    <span className="h-3.5 w-3.5 rounded-full border-2 border-black/30 border-t-black animate-spin" />
                    <span>Broadcasting...</span>
                  </span>
                ) : isCurrentActiveBroadcast ? (
                  <span className="flex items-center gap-2">
                    <RotateCcw className="h-4 w-4" />
                    <span>Update Live Presence</span>
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Radio className="h-4 w-4" />
                    <span>Broadcast LARP</span>
                  </span>
                )}
              </Button>

              {ipcStatus?.is_connected && (
                <Button
                  variant="danger"
                  disabled={isBroadcasting}
                  onClick={handleStop}
                  title="Stop Discord presence"
                >
                  <Square className="h-4 w-4" />
                </Button>
              )}
            </div>

            {/* Auto-Resume on Launch */}
            <div className="flex items-center justify-between border-t border-white/5 pt-3">
              <span className="text-xs text-zinc-400">Resume active LARP on app launch</span>
              <Switch
                checked={autoResume}
                onCheckedChange={setAutoResume}
                label="Resume active LARP on app launch"
              />
            </div>
          </div>

          {/* Discord Live Activity Card Preview (Click-to-Edit Enabled) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Live Discord Profile Preview
              </span>
              <span className="font-mono text-[10px] text-zinc-500">
                Click elements to edit
              </span>
            </div>

            {/* The Authentic Discord Dark Card Frame */}
            <div className="rounded-2xl border border-white/10 bg-[#111214] p-4 text-white shadow-2xl space-y-3.5 font-sans select-none">
              {/* Header Label */}
              <div className="text-[11px] font-bold tracking-wider text-zinc-400 uppercase font-mono">
                {activityHeaderLabel}
              </div>

              {/* Main Content Row */}
              <div className="flex items-start gap-3.5">
                {/* Large Image + Small Badge (Clickable to edit artwork) */}
                <div
                  className="relative shrink-0 cursor-pointer group"
                  onClick={() => focusInput(artworkInputRef)}
                  title="Click to edit Cover Art"
                >
                  {current.largeImage && !largeImgFailed ? (
                    <img
                      src={current.largeImage}
                      alt={current.largeText || "Activity"}
                      className="h-[72px] w-[72px] rounded-lg object-cover bg-zinc-900 border border-white/10 shadow-sm transition-all group-hover:ring-2 group-hover:ring-white/40"
                      title={current.largeText}
                      onError={() => setLargeImgFailed(true)}
                    />
                  ) : (
                    <div className="flex h-[72px] w-[72px] items-center justify-center rounded-lg bg-[#18181b] border border-white/10 text-white font-mono text-xl font-bold tracking-wider select-none shadow-sm transition-all group-hover:ring-2 group-hover:ring-white/40">
                      {(current.activityName || "LQ").slice(0, 2).toUpperCase()}
                    </div>
                  )}

                  {/* Overlapping Small Badge */}
                  {current.smallImage && !smallImgFailed && (
                    <img
                      src={current.smallImage}
                      alt={current.smallText || "Badge"}
                      className="absolute -bottom-1 -right-1 h-6 w-6 rounded-full border-2 border-[#111214] bg-black object-cover shadow-md"
                      title={current.smallText}
                      onError={() => setSmallImgFailed(true)}
                    />
                  )}
                </div>

                {/* Text Rows (All clickable to edit matching fields) */}
                <div className="min-w-0 flex-1 space-y-0.5">
                  {/* Game Title */}
                  <div
                    onClick={() => focusInput(gameInputRef)}
                    className="truncate text-[14px] font-semibold text-white leading-tight cursor-pointer hover:underline hover:text-cyan-300 transition-colors"
                    title="Click to edit Game Title"
                  >
                    {current.activityName || "Activity Title"}
                  </div>

                  {/* Top Line (Details) */}
                  <div
                    onClick={() => focusInput(topLineRef)}
                    className="truncate text-[12px] text-zinc-300 leading-snug cursor-pointer hover:underline hover:text-white transition-colors"
                    title="Click to edit Top Line (Details)"
                  >
                    {current.details || <span className="italic text-zinc-600">Add status text...</span>}
                  </div>

                  {/* Bottom Line (State & Party) */}
                  <div
                    onClick={() => focusInput(bottomLineRef)}
                    className="truncate text-[12px] text-zinc-300 leading-snug cursor-pointer hover:underline hover:text-white transition-colors"
                    title="Click to edit Bottom Line (State)"
                  >
                    {current.state ? (
                      <span>{current.state}</span>
                    ) : (
                      <span className="italic text-zinc-600">Add squad or match status...</span>
                    )}
                    {current.partyEnabled && (
                      <span className="text-zinc-400 ml-1">
                        ({current.partyCurrent} of {current.partyMax})
                      </span>
                    )}
                  </div>

                  {/* Playtime Timer */}
                  {previewTimerString && (
                    <div
                      onClick={() => focusInput(timeSectionRef)}
                      className="text-[12px] text-zinc-400 font-mono pt-0.5 cursor-pointer hover:underline hover:text-purple-300 transition-colors"
                      title="Click to edit Playtime"
                    >
                      {previewTimerString}
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons (Discord Pill Style - Clickable to open Buttons settings) */}
              {current.buttonsEnabled && (
                <div
                  className="space-y-2 pt-1 border-t border-white/5 cursor-pointer group"
                  onClick={() => focusInput(button1LabelRef, true)}
                  title="Click to edit Profile Buttons"
                >
                  {current.button1.label && (
                    <div className="flex w-full items-center justify-center gap-1.5 rounded-[4px] bg-[#2b2d31] py-1.5 px-3 text-[12px] font-medium text-white transition-colors group-hover:bg-[#35373c]">
                      <span>{current.button1.label}</span>
                      <ExternalLink className="h-3 w-3 text-zinc-400" />
                    </div>
                  )}
                  {current.button2Enabled && current.button2.label && (
                    <div className="flex w-full items-center justify-center gap-1.5 rounded-[4px] bg-[#2b2d31] py-1.5 px-3 text-[12px] font-medium text-white transition-colors group-hover:bg-[#35373c]">
                      <span>{current.button2.label}</span>
                      <ExternalLink className="h-3 w-3 text-zinc-400" />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 1-Click Guide Dialog for Custom Discord Titles */}
      <Dialog
        open={isGuideOpen}
        onOpenChange={setIsGuideOpen}
        title="Custom Activity Titles on Discord"
        description="How Discord validates game headers and how to get any custom title."
        size="md"
        footer={
          <Button variant="primary" onClick={() => setIsGuideOpen(false)}>
            Got it
          </Button>
        }
      >
        <div className="space-y-4 text-xs text-zinc-300 leading-relaxed">
          <div className="rounded-lg border border-white/10 bg-zinc-900/60 p-4 space-y-2.5">
            <div className="font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span>Two Ways to Display Custom Titles</span>
            </div>
            <p>
              <strong>1. Instant Catalog (Zero Setup):</strong> Pick any of our 25,296 indexed games. LunarQuest automatically provides its official verified Application ID so Discord lights up with the verified title and game art immediately.
            </p>
            <p>
              <strong>2. Unreleased &amp; Joke Titles on Stock Discord (15s Free Setup):</strong>
              <br />
              Official unmodded Discord Desktop reads the bold <em>&quot;Playing [Name]&quot;</em> string directly from the Discord Developer Portal for that Application ID.
            </p>
          </div>

          <div className="space-y-2">
            <div className="font-semibold text-white">To create any custom title on stock Discord:</div>
            <ol className="list-decimal pl-5 space-y-1.5 text-zinc-400">
              <li>
                Open{" "}
                <a
                  href="https://discord.com/developers/applications"
                  target="_blank"
                  rel="noreferrer"
                  className="text-cyan-400 underline inline-flex items-center gap-0.5"
                >
                  discord.com/developers/applications <ExternalLink className="h-2.5 w-2.5 inline" />
                </a>
                .
              </li>
              <li>
                Click <strong>New Application</strong> in the top-right corner.
              </li>
              <li>
                Type whatever custom title you want (e.g. <em>Half-Life 3</em>, <em>GTA VI</em>, <em>Bloodborne PC</em>).
              </li>
              <li>
                Copy the generated <strong>Application ID</strong> (18 digits) and paste it into LunarQuest!
              </li>
            </ol>
          </div>

          <div className="rounded border border-amber-500/20 bg-amber-500/5 p-3 text-amber-200 text-[11px]">
            <strong>Vesktop / arRPC note:</strong> If you use Vesktop, Equibop, or arRPC, you can type any arbitrary title in <em>Custom Game Title</em> directly without even needing an Application ID!
          </div>
        </div>
      </Dialog>
    </div>
  );
};
