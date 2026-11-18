import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Clock,
  Copy,
  Download,
  Film,
  Gamepad2,
  Headphones,
  Image as ImageIcon,
  Layers,
  Link2,
  Monitor,
  Plus,
  Radio,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  Upload,
  Users,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import type { DetectableGame, DiscordIpcStatus, LarpButton, LarpPlatform, LarpProfile } from "../types";
import { Button } from "./ui/Button";
import { Field, Input } from "./ui/Input";
import { SegmentedControl } from "./ui/SegmentedControl";
import { Switch } from "./ui/Switch";

export interface LarpStudioProps {
  ipcStatus: DiscordIpcStatus | null;
  onRefreshIpcStatus: () => Promise<void>;
  showToast: (message: string, type?: "success" | "error" | "info") => void;
  preferredSocketSlot?: number | null;
  onSelectSocketSlot?: (slot: number) => void;
  prefillGame?: { id: string; name: string } | null;
}

// Crisp Vector Console Brand Icons (Architectural Monochrome System)
const PlayStationIcon: React.FC<{ className?: string }> = ({ className = "h-3.5 w-3.5" }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M23.67 17.27c-.46-.71-1.34-1.2-2.57-1.42-1.3-.23-2.9-.19-4.52.26l-.16.05v-3.79c1.68-.37 3.33-.42 4.73-.2 1.43.22 2.53.79 3.1 1.63.4.6.43 1.34.09 2.08-.24.52-.72.99-1.37 1.39l.7.09zm-8.83 2.14v-2.31c-.91.22-1.8.48-2.65.77l-.14.05v2.33c.87-.29 1.77-.57 2.7-.8l.09-.04zm-4.32 1.33v-2.32c-.78.26-1.55.53-2.28.81l-.14.05v2.34c.76-.28 1.54-.57 2.33-.84l.09-.04zm12.9-6.3c-.76-1.12-2.14-1.85-3.87-2.12-1.74-.27-3.74-.18-5.71.28V4.24l-3.36.96v15.22c.96-.32 1.96-.61 2.98-.86l.38-.09V7.75l.41-.12c1.78-.51 3.55-.66 5.03-.43 1.44.22 2.53.84 2.97 1.76.3.64.24 1.39-.18 2.12-.4.68-1.13 1.3-2.09 1.76l.78.23c1.07-.53 1.91-1.27 2.4-2.11.51-.9.55-1.92.1-2.83l.25-.13zM.18 19.33c.36.78 1.15 1.33 2.25 1.6 1.17.28 2.65.25 4.19-.1l.16-.04v-2.33c-.93.22-1.86.35-2.73.37-.84.02-1.57-.08-2.06-.32-.43-.2-.6-.52-.61-.91-.02-.45.22-.97.77-1.54l-1.07-.37c-.72.78-1.09 1.56-1.07 2.3.01.52.17.98.47 1.34z" />
  </svg>
);

const XboxIcon: React.FC<{ className?: string }> = ({ className = "h-3.5 w-3.5" }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 0C5.373 0 0 5.373 0 12c0 3.125 1.196 5.973 3.164 8.118.067-.09.324-.437.49-.664 1.742-2.38 3.59-4.832 6.042-7.512C8.75 10.978 7.42 9.775 6.46 8.78c-1.396-1.446-2.126-2.772-2.126-3.868 0-.498.152-.962.464-1.353C6.38 1.83 8.98 1 12 1s5.62.83 7.202 2.559c.312.39.464.855.464 1.353 0 1.096-.73 2.422-2.126 3.868-.96.995-2.29 2.198-3.236 3.162 2.452 2.68 4.3 5.132 6.042 7.512.166.227.423.574.49.664C22.804 17.973 24 15.125 24 12c0-6.627-5.373-12-12-12zm-3.28 14.614c-1.63 1.954-3.085 3.963-4.323 5.974A11.95 11.95 0 0 0 12 23.95c2.934 0 5.617-1.053 7.603-2.812-1.238-2.01-2.693-4.02-4.323-5.974-1.127 1.258-2.22 2.386-3.28 3.42-1.06-1.034-2.153-2.162-3.28-3.42z" />
  </svg>
);

// Preset Badges (Hosted CDN URLs under 256 characters)
export const PRESET_BADGES = {
  LIVE: {
    label: "LIVE",
    url: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=150&q=80",
    text: "LIVE",
  },
  RANKED: {
    label: "RANKED",
    url: "https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=format&fit=crop&w=150&q=80",
    text: "RANKED",
  },
  DEV: {
    label: "DEV",
    url: "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=150&q=80",
    text: "DEV BUILD",
  },
};

// Console Platform Definitions & Host Badges
export const CONSOLE_PLATFORMS: Record<
  LarpPlatform,
  {
    label: string;
    shortLabel: string;
    previewHeader: string;
    badgeUrl?: string;
    badgeText?: string;
    platformKey: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  desktop: {
    label: "PC",
    shortLabel: "PC",
    previewHeader: "PLAYING A GAME",
    platformKey: "desktop",
    icon: Monitor,
  },
  ps5: {
    label: "PlayStation 5",
    shortLabel: "PS5",
    previewHeader: "PLAYING ON PS5",
    badgeUrl: "https://images.unsplash.com/photo-1606813907291-d86efa9b94db?auto=format&fit=crop&w=150&q=80",
    badgeText: "PlayStation 5",
    platformKey: "ps5",
    icon: PlayStationIcon,
  },
  xbox: {
    label: "Xbox Series X|S",
    shortLabel: "Xbox",
    previewHeader: "PLAYING ON XBOX",
    badgeUrl: "https://images.unsplash.com/photo-1621259182978-fbf93132d53d?auto=format&fit=crop&w=150&q=80",
    badgeText: "Xbox Series X|S",
    platformKey: "xbox",
    icon: XboxIcon,
  },
  ps4: {
    label: "PlayStation 4",
    shortLabel: "PS4",
    previewHeader: "PLAYING ON PS4",
    badgeUrl: "https://images.unsplash.com/photo-1507457379470-08b800bebc67?auto=format&fit=crop&w=150&q=80",
    badgeText: "PlayStation 4",
    platformKey: "ps4",
    icon: PlayStationIcon,
  },
};

// Curated Launch-Day Presets (Console & PC LARP)
export const CURATED_PRESETS: LarpProfile[] = [
  {
    id: "gta-6-ps5",
    name: "GTA VI · PlayStation 5",
    platform: "ps5",
    appId: "1445160676522856458",
    activityName: "Grand Theft Auto VI",
    activityType: 0,
    details: "Story Mode — Leonida",
    state: "Vice City",
    largeImage: "https://cdn.discordapp.com/app-icons/1445160676522856458/251322eb2a778edc62ecce8d791e3701.png",
    largeText: "Grand Theft Auto VI",
    smallImage: CONSOLE_PLATFORMS.ps5.badgeUrl || "",
    smallText: "PlayStation 5",
    timeMode: "backdated",
    backdateHours: 2,
    backdateMinutes: 14,
    countdownMinutes: 60,
    partyEnabled: false,
    partyCurrent: 1,
    partyMax: 4,
    buttonsEnabled: false,
    button1: { label: "PlayStation Store", url: "https://store.playstation.com" },
    button2Enabled: false,
    button2: { label: "Rockstar Games", url: "https://www.rockstargames.com" },
    dualMode: false,
    execName: "GTA6.exe",
  },
  {
    id: "gta-6-xbox",
    name: "GTA VI · Xbox Series X|S",
    platform: "xbox",
    appId: "1445160676522856458",
    activityName: "Grand Theft Auto VI",
    activityType: 0,
    details: "Exploring Vice City",
    state: "Chapter 1 · Jason & Lucia",
    largeImage: "https://cdn.discordapp.com/app-icons/1445160676522856458/251322eb2a778edc62ecce8d791e3701.png",
    largeText: "Grand Theft Auto VI",
    smallImage: CONSOLE_PLATFORMS.xbox.badgeUrl || "",
    smallText: "Xbox Series X|S",
    timeMode: "backdated",
    backdateHours: 4,
    backdateMinutes: 30,
    countdownMinutes: 60,
    partyEnabled: false,
    partyCurrent: 1,
    partyMax: 4,
    buttonsEnabled: false,
    button1: { label: "Xbox Wire", url: "https://news.xbox.com" },
    button2Enabled: false,
    button2: { label: "Rockstar Games", url: "https://www.rockstargames.com" },
    dualMode: false,
    execName: "GTA6.exe",
  },
  {
    id: "valorant-radiant-ranked",
    name: "VALORANT · Radiant Ranked",
    platform: "desktop",
    appId: "700136079562375258",
    activityName: "VALORANT",
    activityType: 0,
    details: "Competitive — Radiant Matchmaking",
    state: "In Match · Overtime (13 - 12)",
    largeImage: "https://cdn.discordapp.com/app-icons/700136079562375258/11f81959f4fdd76ca6c39c59eac256c1.png",
    largeText: "VALORANT",
    smallImage: PRESET_BADGES.RANKED.url,
    smallText: "RANKED",
    timeMode: "backdated",
    backdateHours: 0,
    backdateMinutes: 42,
    countdownMinutes: 40,
    partyEnabled: true,
    partyCurrent: 5,
    partyMax: 5,
    buttonsEnabled: true,
    button1: { label: "Tracker.gg Profile", url: "https://tracker.gg/valorant" },
    button2Enabled: false,
    button2: { label: "Watch Live", url: "https://twitch.tv" },
    dualMode: false,
    execName: "VALORANT-Win64-Shipping.exe",
  },
  {
    id: "cs2-faceit-lvl10",
    name: "Counter-Strike 2 · Faceit Lvl 10",
    platform: "desktop",
    appId: "1158877933042143272",
    activityName: "Counter-Strike 2",
    activityType: 5,
    details: "Mirage · Overtime",
    state: "Faceit Level 10 Match",
    largeImage: "https://cdn.discordapp.com/app-icons/1158877933042143272/558f5a26ecb3b17c3dea3d15c1df537a.png",
    largeText: "Counter-Strike 2",
    smallImage: PRESET_BADGES.LIVE.url,
    smallText: "LIVE",
    timeMode: "backdated",
    backdateHours: 1,
    backdateMinutes: 15,
    countdownMinutes: 60,
    partyEnabled: true,
    partyCurrent: 5,
    partyMax: 5,
    buttonsEnabled: true,
    button1: { label: "Faceit Match Room", url: "https://www.faceit.com" },
    button2Enabled: false,
    button2: { label: "HLTV Scoreboard", url: "https://www.hltv.org" },
    dualMode: false,
    execName: "cs2.exe",
  },
  {
    id: "hl3-playtest-build",
    name: "Half-Life 3 · Playtest Build",
    platform: "desktop",
    appId: "1440139778141196421",
    activityName: "Half-Life 3",
    activityType: 0,
    details: "Source 2 Engine Test",
    state: "Campaign Chapter 4 · Xen Citadel",
    largeImage: "https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=300&q=80",
    largeText: "Half-Life 3 Confidential Playtest",
    smallImage: PRESET_BADGES.DEV.url,
    smallText: "DEV BUILD",
    timeMode: "backdated",
    backdateHours: 6,
    backdateMinutes: 30,
    countdownMinutes: 60,
    partyEnabled: false,
    partyCurrent: 1,
    partyMax: 4,
    buttonsEnabled: false,
    button1: { label: "Steam Community", url: "https://store.steampowered.com" },
    button2Enabled: false,
    button2: { label: "Valve Corporation", url: "https://www.valvesoftware.com" },
    dualMode: false,
    execName: "hl3.exe",
  },
];

const STORAGE_VAULT_KEY = "lunarquest_larp_vault_v2";
const STORAGE_ACTIVE_KEY = "lunarquest_larp_active_v2";
const STORAGE_AUTORESUME_KEY = "lunarquest_larp_autoresume";

export const LarpStudio: React.FC<LarpStudioProps> = ({
  ipcStatus,
  onRefreshIpcStatus,
  showToast,
  preferredSocketSlot,
  onSelectSocketSlot,
  prefillGame,
}) => {
  // Vault state
  const [vault, setVault] = useState<LarpProfile[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_VAULT_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const hasGtaPs5 = parsed.some((p: LarpProfile) => p.id === "gta-6-ps5");
          if (hasGtaPs5) {
            return parsed;
          }
        }
      }
    } catch {}
    return CURATED_PRESETS;
  });

  // Active composer profile
  const [current, setCurrent] = useState<LarpProfile>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_ACTIVE_KEY);
      if (stored) {
        const p = JSON.parse(stored);
        if (p?.id && p?.activityName) {
          return p;
        }
      }
    } catch {}
    return CURATED_PRESETS[0];
  });

  const [autoResume, setAutoResume] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_AUTORESUME_KEY) === "true";
  });

  // Prefill handling when opened via external game picker
  useEffect(() => {
    if (prefillGame?.name) {
      setCurrent((prev) => ({
        ...prev,
        appId: prefillGame.id || prev.appId,
        activityName: prefillGame.name,
        largeText: prefillGame.name,
      }));
      showToast(`Selected "${prefillGame.name}" in LARP Studio.`, "info");
    }
  }, [prefillGame]);

  // Persist state to local vault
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

  // Custom playtime editor reveal state
  const [showCustomTimeInputs, setShowCustomTimeInputs] = useState(false);

  // Fallback image failure tracker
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

  // Focus helper refs
  const gameInputRef = useRef<HTMLInputElement>(null);
  const topLineRef = useRef<HTMLInputElement>(null);
  const bottomLineRef = useRef<HTMLInputElement>(null);
  const timeSectionRef = useRef<HTMLDivElement>(null);
  const artworkInputRef = useRef<HTMLInputElement>(null);
  const button1LabelRef = useRef<HTMLInputElement>(null);

  // Broadcast execution state
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [activeBroadcastProfileId, setActiveBroadcastProfileId] = useState<string | null>(null);

  // Live timer tick
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Close search dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Debounced 25,296 game search
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setIsSearchingCatalog(false);
      return;
    }

    setIsSearchingCatalog(true);
    const timeout = setTimeout(async () => {
      try {
        const results = await invoke<DetectableGame[]>("query_detectable_games", {
          query: searchQuery.trim(),
          limit: 12,
        });
        setSearchResults(results || []);
        setIsSearchOpen(true);
      } catch (err) {
        console.warn("Catalog search failed:", err);
      } finally {
        setIsSearchingCatalog(false);
      }
    }, 180);

    return () => clearTimeout(timeout);
  }, [searchQuery]);

  // Handle selecting catalog game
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

  // Handle setting custom game title
  const handleUseCustomTitle = (title: string) => {
    const matched = searchResults.find((g) => g.name.toLowerCase() === title.toLowerCase());
    const appId = matched ? matched.id : "";
    const iconUrl = matched?.icon_hash
      ? `https://cdn.discordapp.com/app-icons/${matched.id}/${matched.icon_hash}.png`
      : "";

    setCurrent((prev) => ({
      ...prev,
      appId: appId || prev.appId || "",
      activityName: title,
      largeImage: iconUrl || prev.largeImage,
      largeText: title,
    }));
    setIsSearchOpen(false);
    setSearchQuery("");
    showToast(`Set custom game title: "${title}".`, "info");
  };

  // 1-Click Platform Switcher Behavior
  const handleSelectPlatform = (platform: LarpPlatform) => {
    const isConsole = platform === "ps5" || platform === "xbox" || platform === "ps4";
    let smallImage = current.smallImage;
    let smallText = current.smallText;

    if (platform === "ps5") {
      smallImage = CONSOLE_PLATFORMS.ps5.badgeUrl || "";
      smallText = CONSOLE_PLATFORMS.ps5.badgeText || "";
    } else if (platform === "xbox") {
      smallImage = CONSOLE_PLATFORMS.xbox.badgeUrl || "";
      smallText = CONSOLE_PLATFORMS.xbox.badgeText || "";
    } else if (platform === "ps4") {
      smallImage = CONSOLE_PLATFORMS.ps4.badgeUrl || "";
      smallText = CONSOLE_PLATFORMS.ps4.badgeText || "";
    } else if (platform === "desktop") {
      if (
        smallText === "PlayStation 5" ||
        smallText === "Xbox Series X|S" ||
        smallText === "PlayStation 4"
      ) {
        smallImage = "";
        smallText = "";
      }
    }

    setCurrent((prev) => ({
      ...prev,
      platform,
      smallImage,
      smallText,
      // Authentic console look: turn off URL buttons by default when switching to console
      buttonsEnabled: isConsole ? false : prev.buttonsEnabled,
    }));
  };

  // Interactive Click-to-Edit Smooth Focus
  const focusInput = (ref: React.RefObject<HTMLInputElement | HTMLDivElement | null>) => {
    setTimeout(() => {
      if (ref.current) {
        ref.current.scrollIntoView({ behavior: "smooth", block: "center" });
        if ("focus" in ref.current && typeof ref.current.focus === "function") {
          ref.current.focus();
        }
      }
    }, 60);
  };

  // Compute start/end timestamps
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

  // Formatted timer string for live card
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

  // Dynamic Console / Activity Header String
  const currentPlatform: LarpPlatform = current.platform || "desktop";
  const activityHeaderLabel = useMemo(() => {
    let action = "PLAYING";
    if (current.activityType === 2) action = "LISTENING TO";
    else if (current.activityType === 3) action = "WATCHING";
    else if (current.activityType === 5) action = "COMPETING IN";

    if (currentPlatform === "ps5") return `${action} ON PS5`;
    if (currentPlatform === "xbox") return `${action} ON XBOX`;
    if (currentPlatform === "ps4") return `${action} ON PS4`;
    if (current.activityType === 0) return "PLAYING A GAME";
    return action;
  }, [current.activityType, currentPlatform]);

  // Broadcast LARP to Discord via Rust IPC
  const handleBroadcast = async () => {
    setIsBroadcasting(true);
    try {
      const buttons: LarpButton[] = [];
      if (current.buttonsEnabled && current.button1.label.trim() && current.button1.url.trim()) {
        buttons.push({ label: current.button1.label.trim(), url: current.button1.url.trim() });
      }
      if (
        current.buttonsEnabled &&
        current.button2Enabled &&
        current.button2.label.trim() &&
        current.button2.url.trim()
      ) {
        buttons.push({ label: current.button2.label.trim(), url: current.button2.url.trim() });
      }

      // Auto-resolve tooltips silently
      const largeText = current.activityName?.trim() || current.largeText?.trim() || "LunarQuest";
      let smallImage = current.smallImage?.trim() || undefined;
      let smallText = current.smallText?.trim() || undefined;

      // Ensure platform badge on console if not customized
      if (currentPlatform !== "desktop") {
        if (!smallImage || smallImage === CONSOLE_PLATFORMS[currentPlatform]?.badgeUrl) {
          smallImage = CONSOLE_PLATFORMS[currentPlatform]?.badgeUrl;
          smallText = CONSOLE_PLATFORMS[currentPlatform]?.badgeText;
        }
      }

      // Strip any data: or blob: URIs
      if (smallImage?.startsWith("data:") || smallImage?.startsWith("blob:")) {
        smallImage = undefined;
      }
      let largeImage = current.largeImage?.trim() || undefined;
      if (largeImage?.startsWith("data:") || largeImage?.startsWith("blob:")) {
        largeImage = undefined;
      }

      // 100% Dual-Key Aligned Payload (camelCase + snake_case alias)
      const payload = {
        clientId: current.appId?.trim() || "",
        client_id: current.appId?.trim() || "",
        name: current.activityName?.trim() || undefined,
        activityType: current.activityType,
        platform: currentPlatform !== "desktop" ? currentPlatform : undefined,
        details: current.details?.trim() || undefined,
        state: current.state?.trim() || undefined,
        largeImageKey: largeImage,
        large_image_key: largeImage,
        largeImageText: largeText,
        large_image_text: largeText,
        smallImageKey: smallImage,
        small_image_key: smallImage,
        smallImageText: smallText,
        small_image_text: smallText,
        startTimestamp: computedTimestamps.start,
        endTimestamp: computedTimestamps.end,
        partyCurrent: current.partyEnabled ? current.partyCurrent : undefined,
        partyMax: current.partyEnabled ? current.partyMax : undefined,
        buttons: buttons.length > 0 ? buttons : undefined,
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

  // Stop broadcasting presence
  const handleStop = async () => {
    setIsBroadcasting(true);
    try {
      await invoke<string>("disconnect_discord_ipc");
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

  const isCurrentActiveBroadcast =
    (activeBroadcastProfileId === current.id || !!activeBroadcastProfileId) && !!ipcStatus?.is_connected;

  return (
    <div className="mx-auto max-w-7xl space-y-6 pt-1 pb-16">
      {/* View Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--border-subtle)] pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/5">
              <Sparkles className="h-4 w-4 text-[var(--text-primary)]" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">LARP Studio</h1>
            <span className="rounded border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
              Rich Presence Studio
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--text-tertiary)]">
            Broadcast authentic console or PC presence, custom games, unreleased titles, and playtime to Discord.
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
          <span className="font-mono text-[10px] text-[var(--text-tertiary)]">{vault.length} profiles</span>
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
        {/* LEFT COLUMN: Ultra-Clean 4-Card Consumer Composer (7 Cols) */}
        <div className="lg:col-span-7 space-y-5">
          {/* CARD 1: Game & Platform */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-base)] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Gamepad2 className="h-4 w-4 text-cyan-400" />
                <span>Step 1 · Game &amp; Platform</span>
              </div>
              <span className="font-mono text-[10px] text-zinc-500">25,296 Games + Custom</span>
            </div>

            {/* Instant Catalog Search Input */}
            <div ref={searchContainerRef} className="relative">
              <Field
                label="Choose a game or type any custom title"
                hint="Selecting a game auto-attaches its verified Discord artwork silently"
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
                    placeholder="Search 25,296 games or type custom title (e.g. GTA VI, Valorant, Half-Life 3)..."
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
                      <span className="font-mono text-[10px] text-zinc-500 shrink-0">{game.id}</span>
                    </button>
                  ))}

                  {/* Custom Title Option */}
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

            {/* 1-Click Platform Selector Pills */}
            <div className="space-y-1.5 pt-1">
              <label className="text-xs font-medium text-[var(--text-secondary)]">Platform Spoofer</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(["desktop", "ps5", "xbox", "ps4"] as LarpPlatform[]).map((plt) => {
                  const conf = CONSOLE_PLATFORMS[plt];
                  const Icon = conf.icon;
                  const isSelected = currentPlatform === plt;
                  return (
                    <button
                      key={plt}
                      type="button"
                      onClick={() => handleSelectPlatform(plt)}
                      className={`flex items-center justify-center gap-2 rounded-lg border py-2 px-3 text-xs font-mono transition-all ${
                        isSelected
                          ? "border-cyan-500/50 bg-cyan-500/15 text-white font-medium shadow-sm"
                          : "border-white/10 bg-white/5 text-zinc-400 hover:text-white hover:bg-white/10"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{conf.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Activity Type Selector */}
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

          {/* CARD 2: Status Text */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-base)] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Layers className="h-4 w-4 text-emerald-400" />
                <span>Step 2 · Status Text</span>
              </div>

              {/* Inline Squad Size Toggle Pill */}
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
                    {current.partyEnabled ? `Squad (${current.partyCurrent}/${current.partyMax})` : "+ Squad Size"}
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
              <Field label="Top Line (Optional)" hint="Leave blank for a pure PSN console look">
                <Input
                  ref={topLineRef}
                  value={current.details}
                  onChange={(e) => setCurrent({ ...current, details: e.target.value })}
                  placeholder="e.g. Story Mode — Leonida"
                  maxLength={128}
                />
              </Field>

              <Field label="Bottom Line (Optional)" hint="e.g. Vice City or In Lobby">
                <Input
                  ref={bottomLineRef}
                  value={current.state}
                  onChange={(e) => setCurrent({ ...current, state: e.target.value })}
                  placeholder="e.g. Vice City"
                  maxLength={128}
                />
              </Field>
            </div>
          </div>

          {/* CARD 3: Fake Playtime */}
          <div ref={timeSectionRef} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-base)] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Clock className="h-4 w-4 text-purple-400" />
                <span>Step 3 · Fake Playtime</span>
              </div>
              <span className="font-mono text-[10px] text-zinc-500">1-Click Presets</span>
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
                  current.timeMode === "countdown" ||
                  (current.timeMode === "backdated" && ![2, 12, 100].includes(current.backdateHours))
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

            {/* Custom Time Sub-Editor */}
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
                        current.timeMode === "backdated" ? "bg-white/15 text-white" : "text-zinc-500 hover:text-zinc-300"
                      }`}
                    >
                      Backdate
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrent({ ...current, timeMode: "countdown" })}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors ${
                        current.timeMode === "countdown" ? "bg-white/15 text-white" : "text-zinc-500 hover:text-zinc-300"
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

          {/* CARD 4: Cover Art & Optional Buttons */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-base)] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <ImageIcon className="h-4 w-4 text-amber-400" />
                <span>Step 4 · Cover Art &amp; Profile Buttons</span>
              </div>
              <span className="font-mono text-[10px] text-zinc-500">Visuals &amp; Links</span>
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

            {/* 1-Click Corner Badge Selector */}
            <div className="space-y-1.5 pt-1">
              <label className="text-xs font-medium text-[var(--text-secondary)]">Corner Status Badge</label>
              <div className="flex flex-wrap gap-2">
                {currentPlatform !== "desktop" && (
                  <button
                    type="button"
                    onClick={() => {
                      const conf = CONSOLE_PLATFORMS[currentPlatform];
                      setCurrent({
                        ...current,
                        smallImage: conf.badgeUrl || "",
                        smallText: conf.badgeText || "",
                      });
                    }}
                    className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-mono transition-all ${
                      current.smallImage === CONSOLE_PLATFORMS[currentPlatform]?.badgeUrl
                        ? "border-cyan-500/50 bg-cyan-500/15 text-white font-medium"
                        : "border-white/10 bg-white/5 text-zinc-400 hover:text-white"
                    }`}
                  >
                    <span>Auto Platform ({CONSOLE_PLATFORMS[currentPlatform].shortLabel})</span>
                  </button>
                )}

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

            {/* Profile Buttons Toggle & Sub-Editor */}
            <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                    <Link2 className="h-3.5 w-3.5 text-sky-400" />
                    <span>Profile Buttons (1–2 links)</span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    Clickable buttons on your profile card (kept off on consoles for an authentic PSN/Xbox look).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCurrent({ ...current, buttonsEnabled: !current.buttonsEnabled })}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-mono transition-colors ${
                    current.buttonsEnabled
                      ? "border-sky-500/40 bg-sky-500/10 text-sky-400 font-medium"
                      : "border-white/10 bg-white/5 text-zinc-400 hover:text-white"
                  }`}
                >
                  <span>{current.buttonsEnabled ? "Buttons Enabled" : "+ Add Profile Buttons"}</span>
                </button>
              </div>

              {current.buttonsEnabled && (
                <div className="space-y-3 pt-1">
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
                      <span className="font-mono text-[10px] text-zinc-400 uppercase">Secondary Button (Optional)</span>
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
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Sticky Live Discord Profile Preview & Controls (5 Cols) */}
        <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-4">
          {/* Broadcast Action Card */}
          <div className="rounded-xl border border-white/10 bg-gradient-to-b from-zinc-900 to-[#0c0c0e] p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">Broadcast Controls</span>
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
                    <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Broadcasting Live</span>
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
                  className="flex items-center gap-1.5 font-medium px-4"
                  title="Stop Discord presence"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop</span>
                </Button>
              )}
            </div>

            {/* Auto-Resume on Launch */}
            <div className="flex items-center justify-between border-t border-white/5 pt-3">
              <span className="text-xs text-zinc-400">Resume active LARP on app launch</span>
              <Switch checked={autoResume} onCheckedChange={setAutoResume} label="Resume active LARP on app launch" />
            </div>
          </div>

          {/* Discord Live Activity Card Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Live Discord Profile Preview
              </span>
              <span className="font-mono text-[10px] text-zinc-500">Click elements to edit</span>
            </div>

            {/* Authentic Discord Dark Card Frame */}
            <div className="rounded-2xl border border-white/10 bg-[#111214] p-4 text-white shadow-2xl space-y-3.5 font-sans select-none">
              {/* Header Label with Console Brand Glyph */}
              <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-zinc-400 uppercase font-mono">
                {currentPlatform === "ps5" && <PlayStationIcon className="h-3.5 w-3.5 text-white shrink-0" />}
                {currentPlatform === "xbox" && <XboxIcon className="h-3.5 w-3.5 text-white shrink-0" />}
                {currentPlatform === "ps4" && <PlayStationIcon className="h-3.5 w-3.5 text-white shrink-0" />}
                <span>{activityHeaderLabel}</span>
              </div>

              {/* Main Content Row */}
              <div className="flex items-start gap-3.5">
                {/* Large Image + Small Badge */}
                <div
                  className="group relative cursor-pointer shrink-0"
                  onClick={() => focusInput(artworkInputRef)}
                  title="Click to change artwork"
                >
                  <div className="relative h-16 w-16 overflow-hidden rounded-xl bg-zinc-800 shadow-md transition-transform group-hover:scale-105">
                    {current.largeImage && !largeImgFailed ? (
                      <img
                        src={current.largeImage}
                        alt=""
                        onError={() => setLargeImgFailed(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-mono text-base font-bold text-zinc-400 bg-zinc-800">
                        {(current.activityName || "LQ").slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>

                  {/* Corner Badge */}
                  {current.smallImage && !smallImgFailed && (
                    <div
                      className="absolute -bottom-1 -right-1 h-6 w-6 overflow-hidden rounded-full border-2 border-[#111214] bg-zinc-800 shadow transition-transform group-hover:scale-110"
                      title={current.smallText || "Status Badge"}
                    >
                      <img
                        src={current.smallImage}
                        alt=""
                        onError={() => setSmallImgFailed(true)}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                </div>

                {/* Text Rows */}
                <div className="min-w-0 flex-1 space-y-0.5 pt-0.5 text-xs">
                  {/* Game Name */}
                  <div
                    onClick={() => focusInput(gameInputRef)}
                    className="cursor-pointer truncate font-bold text-white hover:underline text-[13px] leading-snug"
                    title="Click to edit game"
                  >
                    {current.activityName || "Select a Game..."}
                  </div>

                  {/* Top Line */}
                  {current.details?.trim() && (
                    <div
                      onClick={() => focusInput(topLineRef)}
                      className="cursor-pointer truncate text-zinc-300 hover:text-white"
                      title="Click to edit top line"
                    >
                      {current.details}
                    </div>
                  )}

                  {/* Bottom Line */}
                  {(current.state?.trim() || (current.partyEnabled && current.partyCurrent > 0)) && (
                    <div
                      onClick={() => focusInput(bottomLineRef)}
                      className="cursor-pointer truncate text-zinc-400 hover:text-zinc-200"
                      title="Click to edit bottom line"
                    >
                      {current.state}
                      {current.partyEnabled && current.partyCurrent > 0 && (
                        <span>
                          {current.state?.trim() ? " " : ""}({current.partyCurrent} of {current.partyMax})
                        </span>
                      )}
                    </div>
                  )}

                  {/* Playtime */}
                  {previewTimerString && (
                    <div
                      onClick={() => focusInput(timeSectionRef)}
                      className="cursor-pointer font-mono text-[11px] text-zinc-400 hover:text-zinc-200"
                      title="Click to edit playtime"
                    >
                      {previewTimerString}
                    </div>
                  )}
                </div>
              </div>

              {/* Profile Buttons in Card Preview */}
              {current.buttonsEnabled && (
                <div className="space-y-1.5 pt-1 border-t border-white/5">
                  {current.button1.label.trim() && (
                    <button
                      type="button"
                      onClick={() => focusInput(button1LabelRef)}
                      className="w-full rounded-md bg-white/10 px-3 py-1.5 text-center text-xs font-medium text-white transition-colors hover:bg-white/20 active:scale-[0.99]"
                    >
                      {current.button1.label}
                    </button>
                  )}
                  {current.button2Enabled && current.button2.label.trim() && (
                    <button
                      type="button"
                      onClick={() => focusInput(button1LabelRef)}
                      className="w-full rounded-md bg-white/10 px-3 py-1.5 text-center text-xs font-medium text-white transition-colors hover:bg-white/20 active:scale-[0.99]"
                    >
                      {current.button2.label}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
