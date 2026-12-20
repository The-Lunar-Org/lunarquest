import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Clock,
  Copy,
  Download,
  FastForward,
  Link2,
  Lock,
  Monitor,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import type {
  DetectableGame,
  DiscordIpcStatus,
  GameEntry,
  LarpButton,
  LarpPlatform,
  LarpProfile,
} from "../types";
import { PlayStationIcon, ValorantIcon, XboxIcon } from "./brand/ConsoleIcons";
import { Button } from "./ui/Button";
import { Dialog, DialogActions } from "./ui/Dialog";
import { Popover } from "./ui/Popover";
import { SegmentedControl } from "./ui/SegmentedControl";
import { Switch } from "./ui/Switch";

export interface LarpStudioProps {
  ipcStatus: DiscordIpcStatus | null;
  onRefreshIpcStatus: () => Promise<void>;
  showToast: (message: string, type?: "success" | "error" | "info") => void;
  preferredSocketSlot?: number | null;
  onSelectSocketSlot?: (slot: number) => void;
  prefillGame?: { id: string; name: string } | null;
  /** Live Discord quests surfaced as quick picks in the game search. */
  activeQuests?: GameEntry[];
}

// Preset status badges (hosted CDN URLs, rendered inside Discord's image proxy).
export const PRESET_BADGES = {
  VALORANT: {
    label: "VALORANT",
    url: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/27/largeicon.png",
    text: "Radiant",
  },
  LIVE: {
    label: "LIVE",
    url: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=150&q=80",
    text: "LIVE",
  },
  RANKED: {
    label: "RANKED",
    url: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/27/largeicon.png",
    text: "Radiant #1",
  },
  DEV: {
    label: "DEV",
    url: "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=150&q=80",
    text: "DEV BUILD",
  },
};

// Console platform definitions and hosted corner badges.
export const CONSOLE_PLATFORMS: Record<
  LarpPlatform,
  {
    label: string;
    shortLabel: string;
    /** Brand family shown in Discord's "Playing on …" presence header. */
    presenceLabel: string;
    badgeUrl?: string;
    badgeText?: string;
    platformKey: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  desktop: {
    label: "PC",
    shortLabel: "PC",
    presenceLabel: "PC",
    platformKey: "desktop",
    icon: Monitor,
  },
  ps5: {
    label: "PlayStation 5",
    shortLabel: "PS5",
    presenceLabel: "PlayStation",
    badgeUrl: "https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/png/playstation.png",
    badgeText: "PlayStation 5",
    platformKey: "ps5",
    icon: PlayStationIcon,
  },
  xbox: {
    label: "Xbox Series X|S",
    shortLabel: "Xbox",
    presenceLabel: "Xbox",
    badgeUrl: "https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/png/xbox.png",
    badgeText: "Xbox Series X|S",
    platformKey: "xbox",
    icon: XboxIcon,
  },
  ps4: {
    label: "PlayStation 4",
    shortLabel: "PS4",
    presenceLabel: "PlayStation",
    badgeUrl: "https://cdn.jsdelivr.net/gh/walkxcode/dashboard-icons/png/playstation.png",
    badgeText: "PlayStation 4",
    platformKey: "ps4",
    icon: PlayStationIcon,
  },
};

export const OFFICIAL_VALORANT_ICON =
  "https://cdn.discordapp.com/app-icons/700136079562375258/e55fc8259df1548328f977d302779ab7.png";

export interface ValorantMapOption {
  name: string;
  splash: string;
}

export const VALORANT_MAP_OPTIONS: ValorantMapOption[] = [
  { name: "Ascent", splash: "https://media.valorant-api.com/maps/7eaecc1b-4337-bbf6-6ab9-04b8f06b3319/splash.png" },
  { name: "Sunset", splash: "https://media.valorant-api.com/maps/92584fbe-486a-b1b2-9faa-39b0f486b498/splash.png" },
  { name: "Abyss", splash: "https://media.valorant-api.com/maps/224b0a95-48b9-f703-1bd8-67aca101a61f/splash.png" },
  { name: "Bind", splash: "https://media.valorant-api.com/maps/2c9d57ec-4431-9c5e-2939-8f9ef6dd5cba/splash.png" },
  { name: "Haven", splash: "https://media.valorant-api.com/maps/2bee0dc9-4ffe-519b-1cbd-7fbe763a6047/splash.png" },
  { name: "Split", splash: "https://media.valorant-api.com/maps/d960549e-486a-b1b2-9faa-39b0f486b498/splash.png" },
  { name: "Lotus", splash: "https://media.valorant-api.com/maps/2fe4ed3a-450a-948b-6d6b-e89a78e680a9/splash.png" },
];

export interface ValorantRankOption {
  tier: string;
  icon: string;
}

export const VALORANT_RANK_OPTIONS: ValorantRankOption[] = [
  { tier: "Radiant", icon: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/27/largeicon.png" },
  { tier: "Immortal 3", icon: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/26/largeicon.png" },
  { tier: "Ascendant 3", icon: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/23/largeicon.png" },
  { tier: "Diamond 3", icon: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/20/largeicon.png" },
  { tier: "Platinum 3", icon: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/17/largeicon.png" },
  { tier: "Gold 3", icon: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/14/largeicon.png" },
];

export interface ValorantStageOption {
  label: string;
  details: string;
  state: string;
}

export const VALORANT_STAGE_OPTIONS: ValorantStageOption[] = [
  { label: "In Match · Haven", details: "Competitive (Haven) 0 - 1", state: "" },
  { label: "In Match · Ascent", details: "Competitive (Ascent) 13 - 12", state: "Overtime" },
  { label: "In Match · Sunset", details: "Competitive (Sunset) 11 - 4", state: "Defending" },
  { label: "Agent Select", details: "Competitive (Abyss)", state: "Agent Select · Locking In" },
  { label: "In Lobby · Ready", details: "Competitive — Lobby", state: "In Lobby · Ready" },
  { label: "In Queue", details: "Competitive — Matchmaking", state: "Queueing (01:45)" },
];

// Curated launch-day presets (console and PC LARP).
export const CURATED_PRESETS: LarpProfile[] = [
  {
    id: "gta-6-clean",
    name: "GTA VI · Clean",
    platform: "desktop",
    appId: "1445160676522856458",
    activityName: "Grand Theft Auto VI",
    activityType: 0,
    details: "",
    state: "",
    largeImage: "https://cdn.discordapp.com/app-icons/1445160676522856458/251322eb2a778edc62ecce8d791e3701.png",
    largeText: "Grand Theft Auto VI",
    smallImage: "",
    smallText: "",
    timeMode: "backdated",
    backdateHours: 0,
    backdateMinutes: 17,
    countdownMinutes: 60,
    partyEnabled: false,
    partyCurrent: 1,
    partyMax: 4,
    buttonsEnabled: false,
    button1: { label: "Rockstar Games", url: "https://www.rockstargames.com" },
    button2Enabled: false,
    button2: { label: "Rockstar Games", url: "https://www.rockstargames.com" },
    dualMode: false,
    execName: "GTA6.exe",
  },
  {
    id: "gta-6-ps5",
    name: "GTA VI · PlayStation 5",
    platform: "ps5",
    appId: "1445160676522856458",
    activityName: "Grand Theft Auto VI",
    activityType: 0,
    details: "",
    state: "",
    largeImage: "https://cdn.discordapp.com/app-icons/1445160676522856458/251322eb2a778edc62ecce8d791e3701.png",
    largeText: "Grand Theft Auto VI",
    smallImage: CONSOLE_PLATFORMS.ps5.badgeUrl || "",
    smallText: "PlayStation 5",
    timeMode: "backdated",
    backdateHours: 0,
    backdateMinutes: 17,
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
    details: "",
    state: "",
    largeImage: "https://cdn.discordapp.com/app-icons/1445160676522856458/251322eb2a778edc62ecce8d791e3701.png",
    largeText: "Grand Theft Auto VI",
    smallImage: CONSOLE_PLATFORMS.xbox.badgeUrl || "",
    smallText: "Xbox Series X|S",
    timeMode: "backdated",
    backdateHours: 0,
    backdateMinutes: 48,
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
    name: "VALORANT · Radiant (Official)",
    platform: "desktop",
    appId: "700136079562375258",
    activityName: "VALORANT",
    activityType: 0,
    details: "Competitive (Haven) 0 - 1",
    state: "",
    largeImage: OFFICIAL_VALORANT_ICON,
    largeText: "VALORANT",
    smallImage: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/27/largeicon.png",
    smallText: "Radiant",
    timeMode: "backdated",
    backdateHours: 0,
    backdateMinutes: 2,
    countdownMinutes: 40,
    partyEnabled: true,
    partyCurrent: 2,
    partyMax: 5,
    buttonsEnabled: false,
    button1: { label: "Tracker.gg Profile", url: "https://tracker.gg/valorant" },
    button2Enabled: false,
    button2: { label: "Watch Live", url: "https://twitch.tv" },
    dualMode: false,
    execName: "VALORANT-Win64-Shipping.exe",
  },
  {
    id: "valorant-sunset-immortal",
    name: "VALORANT · Immortal (Sunset)",
    platform: "desktop",
    appId: "700136079562375258",
    activityName: "VALORANT",
    activityType: 0,
    details: "Competitive (Sunset) 11 - 4",
    state: "In Match · Defending",
    largeImage: "https://media.valorant-api.com/maps/92584fbe-486a-b1b2-9faa-39b0f486b498/splash.png",
    largeText: "Sunset",
    smallImage: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/26/largeicon.png",
    smallText: "Immortal 3",
    timeMode: "backdated",
    backdateHours: 0,
    backdateMinutes: 28,
    countdownMinutes: 40,
    partyEnabled: true,
    partyCurrent: 5,
    partyMax: 5,
    buttonsEnabled: false,
    button1: { label: "Tracker.gg Profile", url: "https://tracker.gg/valorant" },
    button2Enabled: false,
    button2: { label: "Watch Match", url: "https://twitch.tv" },
    dualMode: false,
    execName: "VALORANT-Win64-Shipping.exe",
  },
  {
    id: "valorant-lobby-queue",
    name: "VALORANT · In Queue (Lobby)",
    platform: "desktop",
    appId: "700136079562375258",
    activityName: "VALORANT",
    activityType: 0,
    details: "Competitive — Queueing",
    state: "In Queue · Party (5 of 5)",
    largeImage: "https://media.valorant-api.com/maps/224b0a95-48b9-f703-1bd8-67aca101a61f/splash.png",
    largeText: "Abyss",
    smallImage: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/27/largeicon.png",
    smallText: "Radiant",
    timeMode: "elapsed",
    backdateHours: 0,
    backdateMinutes: 2,
    countdownMinutes: 40,
    partyEnabled: true,
    partyCurrent: 5,
    partyMax: 5,
    buttonsEnabled: true,
    button1: { label: "Tracker.gg Profile", url: "https://tracker.gg/valorant" },
    button2Enabled: false,
    button2: { label: "Join Party", url: "https://tracker.gg/valorant" },
    dualMode: false,
    execName: "VALORANT-Win64-Shipping.exe",
  },
  {
    id: "cs2-faceit-lvl10",
    name: "CS2 · Faceit Lvl 10",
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
    name: "Half-Life 3",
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
/** One-time disclosure gate before any console platform preset can be broadcast. */
const CONSOLE_CONSENT_KEY = "lunarquest_console_consent_v1";
const CONSOLE_CONSENT_VERSION = "2026-11-21";

function readConsoleConsent(): boolean {
  try {
    const raw = localStorage.getItem(CONSOLE_CONSENT_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { accepted?: boolean; version?: string };
    return parsed.accepted === true && parsed.version === CONSOLE_CONSENT_VERSION;
  } catch {
    return false;
  }
}

function pad2(value: number): string {
  return value.toString().padStart(2, "0");
}

function formatClock(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
}

/** Discord's compact playtime badge: `17:47` under an hour, `2:17:47` above it. */
function formatCompactClock(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return hours > 0
    ? `${hours}:${pad2(minutes)}:${pad2(seconds)}`
    : `${pad2(minutes)}:${pad2(seconds)}`;
}

/** Filled controller glyph Discord prints next to the green playtime on console cards. */
const GameActivityGlyph: React.FC<{ className?: string }> = ({ className = "h-3.5 w-3.5" }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="currentColor"
      fillRule="evenodd"
      clipRule="evenodd"
      d="M6.9 6.8h10.2a4.8 4.8 0 0 1 4.73 4.01l.8 5.02a2.75 2.75 0 0 1-4.9 2.24l-1.42-1.83a2.1 2.1 0 0 0-1.64-.75H9.33a2.1 2.1 0 0 0-1.64.75L6.27 18.1a2.75 2.75 0 0 1-4.9-2.24l.8-5.02A4.8 4.8 0 0 1 6.9 6.8ZM8 9.6a.9.9 0 0 0-.9.9v.9h-.9a.9.9 0 1 0 0 1.8h.9v.9a.9.9 0 1 0 1.8 0v-.9h.9a.9.9 0 1 0 0-1.8h-.9v-.9a.9.9 0 0 0-.9-.9Zm7.35 1.15a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Zm1.9 2.35a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z"
    />
  </svg>
);

/** Leaf clock so the one-second tick never re-renders the entire Larp studio. */
const PreviewClock = memo(
  ({
    timeMode,
    backdateHours,
    backdateMinutes,
    countdownMinutes,
    fallback,
    compact = false,
  }: {
    timeMode: "elapsed" | "backdated" | "countdown" | "off";
    backdateHours: number;
    backdateMinutes: number;
    countdownMinutes: number;
    fallback: string;
    /** Discord console cards print the bare `17:47` clock with no suffix. */
    compact?: boolean;
  }) => {
    const [now, setNow] = useState(() => Date.now());
    const anchorRef = useRef(Date.now());

    useEffect(() => {
      anchorRef.current = Date.now();
      setNow(Date.now());
    }, [timeMode, backdateHours, backdateMinutes, countdownMinutes]);

    useEffect(() => {
      const timer = window.setInterval(() => {
        if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
        setNow(Date.now());
      }, 1000);
      return () => window.clearInterval(timer);
    }, []);

    if (timeMode === "off") return <>{fallback}</>;

    const drifted = Math.max(0, Math.floor((now - anchorRef.current) / 1000));
    if (timeMode === "countdown") {
      const remaining = Math.max(0, (countdownMinutes || 30) * 60 - drifted);
      if (compact) return <>{formatCompactClock(remaining)} left</>;
      return <>{formatClock(remaining)} remaining</>;
    }

    const offsetSeconds =
      timeMode === "backdated" ? (backdateHours || 0) * 3600 + (backdateMinutes || 0) * 60 : 0;
    const elapsed = offsetSeconds + drifted;
    if (compact) return <>{formatCompactClock(elapsed)}</>;
    return <>{formatClock(elapsed)} elapsed</>;
  }
);
PreviewClock.displayName = "PreviewClock";

export const LarpStudio: React.FC<LarpStudioProps> = ({
  ipcStatus,
  onRefreshIpcStatus,
  showToast,
  preferredSocketSlot,
  onSelectSocketSlot,
  prefillGame,
  activeQuests = [],
}) => {
  // Vault state — same storage keys so saved loadouts survive the rebuild.
  const [vault, setVault] = useState<LarpProfile[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_VAULT_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((p: LarpProfile) => {
            // Requirement 1: NEVER allow Space Marine 2 (1261405904797044819) to stick to GTA VI
            let updated = { ...p };
            if (
              updated.appId === "1261405904797044819" ||
              (updated.activityName?.toLowerCase().includes("grand theft auto vi") &&
                updated.appId !== "1445160676522856458")
            ) {
              updated.appId = "1445160676522856458";
              updated.largeImage =
                "https://cdn.discordapp.com/app-icons/1445160676522856458/251322eb2a778edc62ecce8d791e3701.png";
            }
            // Upgrade legacy unsplash rainbow image to authentic radiant rank icon
            if (
              updated.smallImage?.includes("photo-1579546929518-9e396f3cc809") ||
              updated.smallImage?.includes("photo-1511512578047")
            ) {
              updated.smallImage =
                "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/27/largeicon.png";
              updated.smallText = "Radiant";
            }
            return updated;
          });
        }
      }
    } catch {
      // Corrupt vault: fall back to the curated presets.
    }
    return CURATED_PRESETS;
  });

  const [current, setCurrent] = useState<LarpProfile>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_ACTIVE_KEY);
      if (stored) {
        const p = JSON.parse(stored);
        if (p?.id && p?.activityName) {
          let updated = { ...p };
          // The console GTA presets are being retired in favor of the clean card
          // (Playing / Grand Theft Auto VI / artwork / timer).
          if (updated.id === "gta-6-ps5" || updated.id === "gta-6-xbox") {
            updated = { ...CURATED_PRESETS[0] };
          }
          if (
            updated.appId === "1261405904797044819" ||
            (updated.activityName?.toLowerCase().includes("grand theft auto vi") &&
              updated.appId !== "1445160676522856458")
          ) {
            updated.appId = "1445160676522856458";
            updated.largeImage =
              "https://cdn.discordapp.com/app-icons/1445160676522856458/251322eb2a778edc62ecce8d791e3701.png";
          }
          if (
            updated.smallImage?.includes("photo-1579546929518-9e396f3cc809") ||
            updated.smallImage?.includes("photo-1511512578047")
          ) {
            updated.smallImage =
              "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/27/largeicon.png";
            updated.smallText = "Radiant";
          }
          return updated;
        }
      }
    } catch {
      // Fall through to the first curated preset.
    }
    return CURATED_PRESETS[0];
  });

  const [autoResume, setAutoResume] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_AUTORESUME_KEY) === "true";
  });

  // Console presence disclosure gate.
  const [consoleConsent, setConsoleConsent] = useState<boolean>(readConsoleConsent);
  const [consoleConsentOpen, setConsoleConsentOpen] = useState(false);
  const [consoleConsentChecked, setConsoleConsentChecked] = useState(false);
  const [pendingConsolePlatform, setPendingConsolePlatform] = useState<LarpPlatform | null>(null);

  // Prefill when opened via the catalog "Open in LARP Studio" action.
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
  }, [prefillGame, showToast]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_VAULT_KEY, JSON.stringify(vault));
    } catch {
      // Persistence is best-effort.
    }
  }, [vault]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ACTIVE_KEY, JSON.stringify(current));
    } catch {
      // Persistence is best-effort.
    }
  }, [current]);

  useEffect(() => {
    localStorage.setItem(STORAGE_AUTORESUME_KEY, autoResume ? "true" : "false");
  }, [autoResume]);

  // Custom playtime editor reveal state.
  const [showCustomTimeInputs, setShowCustomTimeInputs] = useState(false);
  const [linksOpen, setLinksOpen] = useState(false);

  // Artwork failure trackers (official icon fallback).
  const [largeImgFailed, setLargeImgFailed] = useState(false);
  const [smallImgFailed, setSmallImgFailed] = useState(false);

  useEffect(() => {
    setLargeImgFailed(false);
  }, [current.largeImage]);

  useEffect(() => {
    setSmallImgFailed(false);
  }, [current.smallImage]);

  // Catalog search state.
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<DetectableGame[]>([]);
  const [isSearchingCatalog, setIsSearchingCatalog] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchAnchorRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Click-to-edit focus refs.
  const gameInputRef = useRef<HTMLInputElement>(null);
  const topLineRef = useRef<HTMLInputElement>(null);
  const bottomLineRef = useRef<HTMLInputElement>(null);
  const timeSectionRef = useRef<HTMLDivElement>(null);
  const artworkInputRef = useRef<HTMLInputElement>(null);
  const button1LabelRef = useRef<HTMLInputElement>(null);

  // Broadcast execution state.
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [activeBroadcastProfileId, setActiveBroadcastProfileId] = useState<string | null>(null);

  // Dynamic Match Simulation state (advances rounds, scores, and cycles maps)
  const [dynamicSimState, setDynamicSimState] = useState<{
    phase: "queue" | "agent_select" | "ingame" | "postgame";
    mapIndex: number;
    round: number;
    allyScore: number;
    enemyScore: number;
    secondsInPhase: number;
    matchStartTime: number;
  }>({
    phase: "ingame",
    mapIndex: 0,
    round: 1,
    allyScore: 0,
    enemyScore: 0,
    secondsInPhase: 0,
    matchStartTime: Date.now(),
  });

  // Valorant live client reader state.
  const [isSyncingValorant, setIsSyncingValorant] = useState(false);
  const [valorantLockfileInfo, setValorantLockfileInfo] = useState<string | null>(null);

  const currentPlatform: LarpPlatform = current.platform || "desktop";
  const isConsolePresence = currentPlatform !== "desktop";
  const isPlayingGame = current.activityType === 0;
  const PresenceIcon =
    currentPlatform === "xbox" ? XboxIcon : currentPlatform === "desktop" ? Monitor : PlayStationIcon;

  // Debounced 25,296-game catalog search.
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
      } catch {
        // Offline: live quests and the custom title row still work.
      } finally {
        setIsSearchingCatalog(false);
      }
    }, 180);

    return () => clearTimeout(timeout);
  }, [searchQuery]);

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
    showToast(`Loaded "${game.name}" from the catalog.`, "success");
  };

  const handleSelectLiveQuest = (quest: GameEntry) => {
    const iconUrl =
      quest.iconUrl ||
      (quest.icon_hash
        ? `https://cdn.discordapp.com/app-icons/${quest.id}/${quest.icon_hash}.png`
        : "");

    setCurrent((prev) => ({
      ...prev,
      activityName: quest.name,
      appId: quest.id || prev.appId,
      largeImage: iconUrl || prev.largeImage,
      largeText: quest.name,
      execName: quest.executables?.[0]?.name || prev.execName,
    }));
    setIsSearchOpen(false);
    setSearchQuery("");
    showToast(`Loaded live quest "${quest.name}".`, "success");
  };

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

  // Apply a platform switch (consent has already been granted by the caller).
  const applyPlatform = (platform: LarpPlatform) => {
    const isConsole = platform === "ps5" || platform === "xbox" || platform === "ps4";
    // Console presets carry a hosted brand crest: Discord's local card cannot render a
    // "Playing on PlayStation" header, so the crest is what marks the platform client-side.
    const consoleBadgeTexts = new Set(["PlayStation 5", "PlayStation 4", "Xbox Series X|S"]);
    const consoleBadgeUrls = new Set(
      Object.values(CONSOLE_PLATFORMS)
        .map((conf) => conf.badgeUrl)
        .filter((url): url is string => Boolean(url))
    );
    let smallImage = current.smallImage;
    let smallText = current.smallText;

    if (platform === "ps5" || platform === "xbox" || platform === "ps4") {
      smallImage = CONSOLE_PLATFORMS[platform].badgeUrl || "";
      smallText = CONSOLE_PLATFORMS[platform].badgeText || "";
    } else if (consoleBadgeTexts.has(smallText) || consoleBadgeUrls.has(smallImage)) {
      smallImage = "";
      smallText = "";
    }

    setCurrent((prev) => ({
      ...prev,
      platform,
      smallImage,
      smallText,
      // Authentic console look: URL buttons default off on console platforms.
      buttonsEnabled: isConsole ? false : prev.buttonsEnabled,
    }));
  };

  // 1-click platform switcher, gated by the one-time console disclosure.
  const handleSelectPlatform = (platform: LarpPlatform) => {
    if (platform !== "desktop" && !consoleConsent) {
      setPendingConsolePlatform(platform);
      setConsoleConsentChecked(false);
      setConsoleConsentOpen(true);
      return;
    }
    applyPlatform(platform);
  };

  const persistConsoleConsent = () => {
    try {
      localStorage.setItem(
        CONSOLE_CONSENT_KEY,
        JSON.stringify({
          accepted: true,
          version: CONSOLE_CONSENT_VERSION,
          at: new Date().toISOString(),
        })
      );
    } catch {
      // Best-effort persistence; the in-memory state still unlocks this session.
    }
  };

  const handleAcceptConsoleConsent = () => {
    if (!consoleConsentChecked) return;
    persistConsoleConsent();
    setConsoleConsent(true);
    setConsoleConsentOpen(false);
    setConsoleConsentChecked(false);
    const next = pendingConsolePlatform;
    setPendingConsolePlatform(null);
    if (next) applyPlatform(next);
    showToast("Console presence disclosure accepted.", "success");
  };

  const handleDeclineConsoleConsent = () => {
    setConsoleConsentOpen(false);
    setConsoleConsentChecked(false);
    setPendingConsolePlatform(null);
  };

  const openConsoleConsent = () => {
    setPendingConsolePlatform(currentPlatform !== "desktop" ? currentPlatform : null);
    setConsoleConsentChecked(false);
    setConsoleConsentOpen(true);
  };

  const focusInput = (ref: React.RefObject<HTMLInputElement | HTMLDivElement | null>) => {
    const id = setTimeout(() => {
      if (ref.current) {
        ref.current.scrollIntoView({ behavior: "smooth", block: "center" });
        if ("focus" in ref.current && typeof ref.current.focus === "function") {
          ref.current.focus();
        }
      }
    }, 60);
    return id;
  };

  // Computed at broadcast time so the studio no longer re-renders every second.
  const computeBroadcastTimestamps = useCallback(() => {
    const currentUnix = Math.floor(Date.now() / 1000);
    switch (current.timeMode) {
      case "elapsed":
        return { start: currentUnix, end: undefined as number | undefined };
      case "backdated": {
        const offsetSeconds =
          (current.backdateHours || 0) * 3600 + (current.backdateMinutes || 0) * 60;
        return { start: currentUnix - offsetSeconds, end: undefined as number | undefined };
      }
      case "countdown": {
        const remainingSeconds = (current.countdownMinutes || 30) * 60;
        return { start: undefined as number | undefined, end: currentUnix + remainingSeconds };
      }
      case "off":
      default:
        return { start: undefined as number | undefined, end: undefined as number | undefined };
    }
  }, [current.timeMode, current.backdateHours, current.backdateMinutes, current.countdownMinutes]);

  // Discord-style presence header: "Playing on PlayStation" / "Playing on Xbox" / "Playing on PC".
  const activityHeaderLabel = useMemo(() => {
    let action = "Playing";
    if (current.activityType === 2) action = "Listening to";
    else if (current.activityType === 3) action = "Watching";
    else if (current.activityType === 5) action = "Competing in";

    const platformLabel = CONSOLE_PLATFORMS[currentPlatform]?.presenceLabel;
    if (currentPlatform === "desktop") {
      // Plain Discord activity header for PC presets.
      return action;
    }
    return `${action} on ${platformLabel || "PlayStation"}`;
  }, [current.activityType, currentPlatform]);

  // Helper to construct and send the presence frame to Discord IPC
  const sendPresenceUpdate = async (profileOverride?: Partial<LarpProfile>) => {
    const profile = { ...current, ...(profileOverride || {}) };
    const currentPlat = profile.platform || "desktop";

    // Hard gate: every broadcast path (manual, simulation, saved profile) must pass through here.
    if (currentPlat !== "desktop" && !consoleConsent) {
      setPendingConsolePlatform(currentPlat);
      setConsoleConsentChecked(false);
      setConsoleConsentOpen(true);
      throw new Error("Console presence is locked until you accept the simulation disclosure.");
    }

    const buttons: LarpButton[] = [];
    if (profile.buttonsEnabled && profile.button1.label.trim() && profile.button1.url.trim()) {
      buttons.push({ label: profile.button1.label.trim(), url: profile.button1.url.trim() });
    }
    if (
      profile.buttonsEnabled &&
      profile.button2Enabled &&
      profile.button2.label.trim() &&
      profile.button2.url.trim()
    ) {
      buttons.push({ label: profile.button2.label.trim(), url: profile.button2.url.trim() });
    }

    const largeText = profile.activityName?.trim() || profile.largeText?.trim() || "LunarQuest";
    let smallImage = profile.smallImage?.trim() || undefined;
    let smallText = profile.smallText?.trim() || undefined;

    if (currentPlat !== "desktop") {
      if (!smallImage || smallImage === CONSOLE_PLATFORMS[currentPlat]?.badgeUrl) {
        smallImage = CONSOLE_PLATFORMS[currentPlat]?.badgeUrl;
        smallText = CONSOLE_PLATFORMS[currentPlat]?.badgeText;
      }
    } else if (smallImage && !smallText) {
      // On desktop, if smallImage is set, ensure smallText is never blank
      smallText = "Ranked";
    }

    if (smallImage?.startsWith("data:") || smallImage?.startsWith("blob:")) {
      smallImage = undefined;
    }
    let largeImage = profile.largeImage?.trim() || undefined;
    if (largeImage?.startsWith("data:") || largeImage?.startsWith("blob:")) {
      largeImage = undefined;
    }

    let resolvedAppId = profile.appId?.trim() || "";
    const currentName = profile.activityName?.trim() || "";
    let isCatalogMatched = false;

    const questMatch = activeQuests.find(
      (q) =>
        q.name.toLowerCase() === currentName.toLowerCase() ||
        (resolvedAppId && q.id === resolvedAppId)
    );
    if (questMatch) {
      resolvedAppId = questMatch.id;
      isCatalogMatched = true;
    } else if (
      currentName.toLowerCase().includes("grand theft auto vi") ||
      currentName.toLowerCase() === "gta vi" ||
      currentName.toLowerCase() === "gta 6"
    ) {
      resolvedAppId = "1445160676522856458";
      isCatalogMatched = true;
    } else if (resolvedAppId && resolvedAppId !== "1261405904797044819") {
      isCatalogMatched = true;
    }

    if (resolvedAppId === "1261405904797044819") {
      resolvedAppId = "1445160676522856458";
    }

    const timestamps = computeBroadcastTimestamps();
    // Use statusDisplayType 2 (pure presence) for Valorant and general catalog games to avoid
    // Discord inserting the storefront "Download" button on profile cards unless explicitly desired
    const isValorantApp = resolvedAppId === "700136079562375258" || currentName.toUpperCase() === "VALORANT";
    const statusDisplayType = isValorantApp ? 2 : isCatalogMatched ? 0 : 2;

    const payload = {
      clientId: resolvedAppId,
      name: profile.activityName?.trim() || undefined,
      activityType: profile.activityType,
      statusDisplayType,
      platform: currentPlat !== "desktop" ? currentPlat : undefined,
      details: profile.details?.trim() || undefined,
      // Console cards have no native "Playing on …" header in third-party RPC, so surface
      // the platform name as the second line unless the user typed their own state.
      state:
        profile.state?.trim() ||
        (currentPlat !== "desktop" ? CONSOLE_PLATFORMS[currentPlat]?.badgeText : undefined) ||
        undefined,
      largeImageKey: largeImage,
      largeImageText: largeText,
      smallImageKey: smallImage,
      smallImageText: smallText,
      startTimestamp: timestamps.start,
      endTimestamp: timestamps.end,
      partyCurrent: profile.partyEnabled ? profile.partyCurrent : undefined,
      partyMax: profile.partyEnabled ? profile.partyMax : undefined,
      buttons: buttons.length > 0 ? buttons : undefined,
      socketSlot: preferredSocketSlot ?? undefined,
    };

    return await invoke<string>("set_larp_activity", { payload });
  };

  // Broadcast LARP to Discord via the Rust IPC engine.
  const handleBroadcast = async () => {
    if (currentPlatform !== "desktop" && !consoleConsent) {
      openConsoleConsent();
      showToast("Accept the console presence disclosure to broadcast this preset.", "info");
      return;
    }
    setIsBroadcasting(true);
    try {
      const res = await sendPresenceUpdate();
      setActiveBroadcastProfileId(current.id);
      showToast(res || "LARP Rich Presence broadcasted to Discord.", "success");
      await onRefreshIpcStatus();
    } catch (err) {
      showToast(`Broadcast failed: ${String(err)}`, "error");
    } finally {
      setIsBroadcasting(false);
    }
  };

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

  interface ValorantLiveStateResult {
    isRunning: boolean;
    sessionState: string;
    partyState: string;
    queueId?: string;
    mapName?: string;
    mapSplash?: string;
    allyScore?: number;
    enemyScore?: number;
    partySize: number;
    maxPartySize: number;
    recommendedTopLine: string;
    recommendedBottomLine: string;
    recommendedLargeImage: string;
    recommendedSmallImage: string;
    recommendedSmallText: string;
    lockfilePath?: string;
  }

  // Auto advance rounds & rotate maps logic
  const advanceSimulationStep = (forceNext = false) => {
    setDynamicSimState((prev) => {
      let { phase, mapIndex, round, allyScore, enemyScore, secondsInPhase } = prev;
      const speed = current.progressionSpeed || "fast";
      const secondsPerRound = speed === "fast" ? 18 : 95;

      secondsInPhase += 1;

      if (!forceNext && secondsInPhase < secondsPerRound) {
        return { ...prev, secondsInPhase };
      }

      // Transition logic
      secondsInPhase = 0;
      let newDetails = current.details;
      let newState = current.state;
      let newLargeImage = current.largeImage;
      let newLargeText = current.largeText;

      const isValorant =
        current.activityName?.toLowerCase().includes("valorant") ||
        current.appId === "700136079562375258";

      if (phase === "queue") {
        phase = "agent_select";
        const mapName = isValorant ? VALORANT_MAP_OPTIONS[mapIndex % VALORANT_MAP_OPTIONS.length].name : "Competitive";
        newDetails = `Competitive — ${mapName}`;
        newState = "Agent Select · Locking In";
      } else if (phase === "agent_select") {
        phase = "ingame";
        round = 1;
        allyScore = Math.random() > 0.4 ? 1 : 0;
        enemyScore = allyScore === 1 ? 0 : 1;
        const mapName = isValorant ? VALORANT_MAP_OPTIONS[mapIndex % VALORANT_MAP_OPTIONS.length].name : "Competitive";
        newDetails = `Competitive — ${mapName}`;
        newState = `In Match · Round 1 (${allyScore} - ${enemyScore})`;
      } else if (phase === "ingame") {
        round += 1;
        // Weighted scoring for realistic close games
        if (Math.random() > 0.45) {
          allyScore += 1;
        } else {
          enemyScore += 1;
        }

        const mapName = isValorant ? VALORANT_MAP_OPTIONS[mapIndex % VALORANT_MAP_OPTIONS.length].name : "Match";
        newDetails = `Competitive — ${mapName}`;

        // Match end condition (Valorant: first to 13, win by 2 if overtime)
        const isMatchPoint = (allyScore === 12 || enemyScore === 12) && Math.abs(allyScore - enemyScore) >= 1;
        const isOvertime = allyScore >= 12 && enemyScore >= 12;
        const isMatchWon = (allyScore >= 13 || enemyScore >= 13) && Math.abs(allyScore - enemyScore) >= 2;

        if (isMatchWon || round > 28) {
          phase = "postgame";
          const outcome = allyScore > enemyScore ? "Victory" : "Defeat";
          newState = `Match Finished · ${outcome} (${allyScore} - ${enemyScore})`;
        } else if (isOvertime) {
          newState = `In Match · Overtime (${allyScore} - ${enemyScore})`;
        } else if (isMatchPoint) {
          newState = `In Match · Match Point (${allyScore} - ${enemyScore})`;
        } else {
          newState = `In Match · Round ${round} (${allyScore} - ${enemyScore})`;
        }
      } else if (phase === "postgame") {
        // Rotate to next map
        phase = "queue";
        mapIndex = (mapIndex + 1) % VALORANT_MAP_OPTIONS.length;
        round = 1;
        allyScore = 0;
        enemyScore = 0;

        if (isValorant && current.autoRotateMaps !== false) {
          const nextMap = VALORANT_MAP_OPTIONS[mapIndex];
          newLargeImage = nextMap.splash;
          newLargeText = nextMap.name;
          newDetails = `Competitive — Queueing`;
          newState = `In Queue · Finding Match`;
        } else {
          newDetails = "Competitive — Matchmaking";
          newState = "Queueing (01:15)";
        }
      }

      // Update current profile state and silently broadcast over IPC if currently broadcasting.
      // Most one-second ticks do not change any visible field; returning the same object avoids a
      // full composer re-render and a redundant Discord IPC frame per second.
      setCurrent((old) => {
        const unchanged =
          old.details === newDetails &&
          old.state === newState &&
          old.largeImage === newLargeImage &&
          old.largeText === newLargeText;
        if (unchanged) return old;
        if (activeBroadcastProfileId !== null && ipcStatus?.is_connected) {
          sendPresenceUpdate({
            details: newDetails,
            state: newState,
            largeImage: newLargeImage,
            largeText: newLargeText,
          }).catch(() => {});
        }
        return {
          ...old,
          details: newDetails,
          state: newState,
          largeImage: newLargeImage,
          largeText: newLargeText,
        };
      });

      return {
        phase,
        mapIndex,
        round,
        allyScore,
        enemyScore,
        secondsInPhase,
        matchStartTime: prev.matchStartTime,
      };
    });
  };

  // Continuous loop for Dynamic Match Progression and Riot lockfile auto-polling
  useEffect(() => {
    if (!current.dynamicProgressionEnabled && !current.autoSyncRiot) {
      return;
    }

    const interval = setInterval(async () => {
      // 1. If live Riot sync enabled, check if live game client is running
      if (current.autoSyncRiot) {
        try {
          const live = await invoke<ValorantLiveStateResult>("get_valorant_live_state");
          if (live.isRunning) {
            setCurrent((prev) => {
              if (
                prev.details === live.recommendedTopLine &&
                prev.state === live.recommendedBottomLine &&
                prev.largeImage === live.recommendedLargeImage
              ) {
                return prev;
              }
              const updated = {
                ...prev,
                details: live.recommendedTopLine,
                state: live.recommendedBottomLine,
                largeImage: live.recommendedLargeImage,
                largeText: live.mapName || "VALORANT",
                smallImage: live.recommendedSmallImage,
                smallText: live.recommendedSmallText,
                partyCurrent: live.partySize,
                partyMax: live.maxPartySize,
              };
              if (activeBroadcastProfileId !== null && ipcStatus?.is_connected) {
                sendPresenceUpdate(updated).catch(() => {});
              }
              return updated;
            });
            setValorantLockfileInfo(live.lockfilePath ? `Syncing Live: ${live.sessionState}` : "Live client linked");
            return; // Live client takes priority over synthetic simulation
          } else {
            setValorantLockfileInfo("Live client idle · Running simulation");
          }
        } catch {
          // Ignore polling errors
        }
      }

      // 2. Synthetic dynamic match progression
      if (current.dynamicProgressionEnabled) {
        advanceSimulationStep(false);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [
    current.dynamicProgressionEnabled,
    current.autoSyncRiot,
    current.progressionSpeed,
    current.autoRotateMaps,
    activeBroadcastProfileId,
    ipcStatus?.is_connected,
  ]);

  const handleSyncValorantLiveState = async () => {
    setIsSyncingValorant(true);
    try {
      const state = await invoke<ValorantLiveStateResult>("get_valorant_live_state");
      if (state.isRunning) {
        setCurrent((prev) => ({
          ...prev,
          activityName: "VALORANT",
          appId: "700136079562375258",
          details: state.recommendedTopLine,
          state: state.recommendedBottomLine,
          largeImage: state.recommendedLargeImage,
          largeText: state.mapName || "VALORANT",
          smallImage: state.recommendedSmallImage,
          smallText: state.recommendedSmallText,
          partyEnabled: true,
          partyCurrent: state.partySize,
          partyMax: state.maxPartySize,
        }));
        setValorantLockfileInfo(state.lockfilePath ? `Connected: ${state.sessionState}` : "Live client linked");
        showToast(`Synced live Valorant state (${state.sessionState}: ${state.recommendedTopLine})!`, "success");
      } else {
        setValorantLockfileInfo("Valorant not detected locally");
        showToast("Riot Client / Valorant is not currently running. Use the dynamic presets below!", "info");
      }
    } catch (err) {
      setValorantLockfileInfo(null);
      showToast(`Riot sync error: ${String(err)}`, "error");
    } finally {
      setIsSyncingValorant(false);
    }
  };

  // Vault management.
  const handleSaveProfile = () => {
    const existingIndex = vault.findIndex((p) => p.id === current.id);
    if (existingIndex >= 0) {
      const updated = [...vault];
      updated[existingIndex] = current;
      setVault(updated);
      showToast(`Updated "${current.name}" in the vault.`, "success");
    } else {
      setVault((prev) => [current, ...prev]);
      showToast(`Saved "${current.name}" to the vault.`, "success");
    }
  };

  const handleSaveAsNew = () => {
    const newName = `${current.name} (Copy)`;
    const newId = `larp-${crypto.randomUUID()}`;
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
    showToast("Profile removed from the vault.", "info");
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
    } catch {
      showToast("Export failed.", "error");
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
          showToast(`Imported ${parsed.length} profiles into the vault.`, "success");
        } else {
          showToast("Invalid JSON profile list format.", "error");
        }
      } catch {
        showToast("Failed to parse the JSON file.", "error");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const isBroadcastLive =
    activeBroadcastProfileId !== null && Boolean(ipcStatus?.is_connected);
  const activeQuestQuickPicks = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return activeQuests
      .filter((quest) => {
        if (!query) return true;
        return (
          quest.name.toLowerCase().includes(query) ||
          quest.id.includes(query) ||
          (quest.questReward ?? "").toLowerCase().includes(query)
        );
      })
      .slice(0, 4);
  }, [activeQuests, searchQuery]);

  const isPresetHours = (hours: number) =>
    current.timeMode === "backdated" &&
    current.backdateHours === hours &&
    current.backdateMinutes === 0;

  return (
    <div className="flex flex-1 flex-col gap-5 pb-16">
      {/* View header */}
      <header className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <span className="eyebrow">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                ipcStatus?.is_connected ? "live-dot bg-[var(--success)]" : "bg-[var(--text-tertiary)]"
              }`}
            />
            Rich presence studio
            <span className="eyebrow-rule" aria-hidden="true" />
            <span className="text-[var(--text-secondary)]">25,296 games + custom titles</span>
          </span>
          <h1 className="mt-2 text-[23px] font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
            LARP Studio
          </h1>
          <p className="mt-0.5 max-w-2xl text-[11px] leading-5 text-[var(--text-secondary)]">
            Broadcast authentic console or PC presence, custom games, unreleased titles, and playtime to Discord.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-1.5">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                ipcStatus?.is_connected ? "live-dot bg-[var(--success)]" : "bg-[var(--text-tertiary)]"
              }`}
            />
            <span className="font-mono text-[10.5px] text-[var(--text-secondary)]">
              {ipcStatus?.is_connected
                ? ipcStatus.socket_path
                  ? ipcStatus.socket_path.split("/").pop() || "Connected"
                  : "Active"
                : "Socket ready"}
            </span>
          </div>
          <Button compact onClick={handleSaveProfile} icon={<Check className="h-3.5 w-3.5" />}>
            Save
          </Button>
          <Button compact onClick={handleSaveAsNew} icon={<Copy className="h-3.5 w-3.5" />}>
            Duplicate
          </Button>
          <Button compact onClick={handleExportJson} icon={<Download className="h-3.5 w-3.5" />} aria-label="Export vault JSON" />
          <label className="cursor-pointer">
            <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
            <span
              className="flex h-[26px] w-[34px] items-center justify-center rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
              title="Import vault JSON"
            >
              <Upload className="h-3.5 w-3.5" />
            </span>
          </label>
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        {/* LEFT: 4-card consumer composer */}
        <div className="space-y-4 xl:col-span-7">
          {/* CARD 1 — Game & platform presets */}
          <section className="step-card p-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="step-index">01</span>
                <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                  Game &amp; platform
                </span>
              </div>
              <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
                Presets
              </span>
            </div>

            <div ref={searchAnchorRef} className="relative mt-3.5">
              <div className="flex items-center gap-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 shadow-[inset_0_1px_2px_rgba(0,0,0,0.16)] focus-within:border-[var(--border-strong)]">
                <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" />
                <input
                  ref={gameInputRef}
                  value={searchQuery.length > 0 ? searchQuery : current.activityName || ""}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrent((prev) => ({ ...prev, activityName: e.target.value }));
                  }}
                  onFocus={() => {
                    if (searchQuery.trim().length > 0 || activeQuestQuickPicks.length > 0) {
                      setIsSearchOpen(true);
                    }
                  }}
                  onClick={() => {
                    if (searchQuery.trim().length > 0 || activeQuestQuickPicks.length > 0) {
                      setIsSearchOpen(true);
                    }
                  }}
                  placeholder="Search GTA VI, Valorant, Half-Life 3, or any game..."
                  className="h-[var(--control-height)] min-w-0 flex-1 border-0 bg-transparent font-mono text-[12px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-tertiary)]"
                  aria-label="Search games or type a custom title"
                />
                {isSearchingCatalog && (
                  <span className="h-3 w-3 shrink-0 animate-spin rounded-full border border-[var(--border-strong)] border-t-[var(--text-primary)]" />
                )}
              </div>

              <Popover
                anchor={searchAnchorRef.current}
                open={isSearchOpen}
                onClose={() => setIsSearchOpen(false)}
                ariaLabel="Game search results"
              >
                <div className="p-1.5">
                  {activeQuestQuickPicks.length > 0 && (
                    <>
                      <div className="px-2 pb-1 pt-1 font-mono text-[8px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
                        New Quest Added
                      </div>
                      {activeQuestQuickPicks.map((quest) => (
                        <button
                          key={quest.id}
                          type="button"
                          onClick={() => handleSelectLiveQuest(quest)}
                          className="flex w-full items-center justify-between gap-3 rounded px-2 py-2 text-left text-[11px] transition-colors hover:bg-[var(--surface-hover)]"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--success)]" />
                            <span className="truncate font-medium text-[var(--text-primary)]">
                              {quest.name}
                            </span>
                          </span>
                          <span className="shrink-0 font-mono text-[9px] text-[var(--text-tertiary)]">
                            {quest.questReward ?? "Live"}
                          </span>
                        </button>
                      ))}
                    </>
                  )}

                  {searchResults.length > 0 && (
                    <div className="px-2 pb-1 pt-1 font-mono text-[8px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
                      Catalog · {searchResults.length} matches
                    </div>
                  )}
                  {searchResults.map((game) => (
                    <button
                      key={game.id}
                      type="button"
                      onClick={() => handleSelectGame(game)}
                      className="flex w-full items-center justify-between gap-3 rounded px-2 py-2 text-left text-[11px] transition-colors hover:bg-[var(--surface-hover)]"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        {game.icon_hash ? (
                          <img
                            src={`https://cdn.discordapp.com/app-icons/${game.id}/${game.icon_hash}.png`}
                            alt=""
                            className="h-6 w-6 shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] object-cover"
                          />
                        ) : (
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] font-mono text-[9px] text-[var(--text-tertiary)]">
                            {game.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <span className="truncate font-medium text-[var(--text-primary)]">{game.name}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[9px] text-[var(--text-tertiary)]">{game.id}</span>
                    </button>
                  ))}

                  {searchQuery.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleUseCustomTitle(searchQuery.trim())}
                      className="mt-1 flex w-full items-center gap-2 border-t border-[var(--border-subtle)] px-2 pb-1 pt-2 text-left text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:text-[var(--text-secondary)]"
                    >
                      <Plus className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        Use &quot;{searchQuery.trim()}&quot; as a custom title
                      </span>
                    </button>
                  )}
                </div>
              </Popover>
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(["desktop", "ps5", "xbox", "ps4"] as LarpPlatform[]).map((plt) => {
                const conf = CONSOLE_PLATFORMS[plt];
                const Icon = conf.icon;
                const isSelected = currentPlatform === plt;
                const isLocked = plt !== "desktop" && !consoleConsent;
                return (
                  <button
                    key={plt}
                    type="button"
                    onClick={() => handleSelectPlatform(plt)}
                    className="larp-chip justify-center"
                    data-active={isSelected}
                    aria-pressed={isSelected}
                    title={isLocked ? `${conf.label} — accept the console disclosure first` : conf.label}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    {conf.shortLabel}
                    {isLocked && <Lock className="h-2.5 w-2.5 shrink-0 opacity-60" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>

            {!consoleConsent && (
              <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[9.5px] leading-tight text-[var(--text-tertiary)]">
                <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Console presets are locked until you accept the simulation disclosure.</span>
                <button
                  type="button"
                  onClick={openConsoleConsent}
                  className="font-medium text-[var(--text-secondary)] underline decoration-[var(--border-strong)] underline-offset-2 transition-colors hover:text-[var(--text-primary)]"
                >
                  Review
                </button>
              </div>
            )}

            <div className="mt-3.5">
              <SegmentedControl
                ariaLabel="Activity type"
                value={String(current.activityType) as "0" | "2" | "3" | "5"}
                onChange={(val) => setCurrent({ ...current, activityType: Number(val) as 0 | 2 | 3 | 5 })}
                options={[
                  { value: "0", label: "Playing" },
                  { value: "3", label: "Watching" },
                  { value: "2", label: "Listening" },
                  { value: "5", label: "Competing" },
                ]}
              />
            </div>

            {/* Dynamic Valorant Live Reader & Stage Selector (when playing or broadcasting Valorant) */}
            {(current.activityName?.toLowerCase().includes("valorant") || current.appId === "700136079562375258") && (
              <div className="mt-3.5 space-y-3 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3.5">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
                  <div className="flex items-center gap-2">
                    <ValorantIcon className="h-3.5 w-3.5 text-[var(--text-primary)]" />
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
                      Valorant Dynamic Matchmaker &amp; Sync
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSyncValorantLiveState}
                    disabled={isSyncingValorant}
                    className="larp-chip h-6 text-[10px] font-medium"
                    title="Read local Riot Client lockfile & sync live match"
                  >
                    <Radio className={`h-3 w-3 ${isSyncingValorant ? "animate-spin" : ""}`} />
                    {isSyncingValorant ? "Syncing Riot..." : "Sync Live Client"}
                  </button>
                </div>

                {valorantLockfileInfo && (
                  <div className="flex items-center justify-between font-mono text-[9px] text-[var(--text-tertiary)]">
                    <span>Client Status:</span>
                    <span className="text-[var(--text-secondary)]">{valorantLockfileInfo}</span>
                  </div>
                )}

                {/* Dynamic Match Progression & Map Rotation Controls */}
                <div className="space-y-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                      <div>
                        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-primary)]">
                          Dynamic Match Progression
                        </span>
                        <p className="text-[9px] text-[var(--text-tertiary)]">
                          Auto-advances rounds, scores &amp; rotates maps continuously
                        </p>
                      </div>
                    </div>
                    <Switch
                      checked={current.dynamicProgressionEnabled ?? true}
                      onCheckedChange={(checked) =>
                        setCurrent((prev) => ({ ...prev, dynamicProgressionEnabled: checked }))
                      }
                      label="Enable dynamic match progression"
                    />
                  </div>

                  {current.dynamicProgressionEnabled !== false && (
                    <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
                          Pacing &amp; Speed
                        </span>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => setCurrent((prev) => ({ ...prev, progressionSpeed: "fast" }))}
                            className="larp-chip text-[9px] py-0.5 px-2"
                            data-active={(current.progressionSpeed || "fast") === "fast"}
                          >
                            Fast Showcase (~18s/rnd)
                          </button>
                          <button
                            type="button"
                            onClick={() => setCurrent((prev) => ({ ...prev, progressionSpeed: "realistic" }))}
                            className="larp-chip text-[9px] py-0.5 px-2"
                            data-active={current.progressionSpeed === "realistic"}
                          >
                            Realistic (~95s/rnd)
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
                          Auto-Rotate Maps
                        </span>
                        <Switch
                          checked={current.autoRotateMaps ?? true}
                          onCheckedChange={(checked) =>
                            setCurrent((prev) => ({ ...prev, autoRotateMaps: checked }))
                          }
                          label="Auto-rotate maps when match ends"
                        />
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
                          Live Riot Auto-Polling
                        </span>
                        <Switch
                          checked={current.autoSyncRiot ?? false}
                          onCheckedChange={(checked) =>
                            setCurrent((prev) => ({ ...prev, autoSyncRiot: checked }))
                          }
                          label="Auto-sync from live Riot client lockfile"
                        />
                      </div>

                      <div className="flex items-center justify-between rounded bg-[var(--surface-raised)] px-2.5 py-1.5 font-mono text-[9.5px]">
                        <span className="text-[var(--text-secondary)]">
                          Phase: <span className="text-[var(--accent-primary)] uppercase">{dynamicSimState.phase}</span> (R{dynamicSimState.round} · {dynamicSimState.allyScore}-{dynamicSimState.enemyScore})
                        </span>
                        <button
                          type="button"
                          onClick={() => advanceSimulationStep(true)}
                          className="flex items-center gap-1 rounded bg-[var(--surface-sunken)] px-2 py-0.5 text-[9px] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                          title="Force next simulated round"
                        >
                          <FastForward className="h-3 w-3" />
                          Next Round
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Cover Artwork: Official Red Icon vs Map Splash Art */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
                      Cover Art Style
                    </span>
                    <span className="font-mono text-[8px] text-[var(--text-tertiary)]">Riot Official vs Map Splash</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCurrent((prev) => ({
                          ...prev,
                          largeImage: OFFICIAL_VALORANT_ICON,
                          largeText: "VALORANT",
                        }));
                      }}
                      className="larp-chip text-[10px]"
                      data-active={current.largeImage === OFFICIAL_VALORANT_ICON}
                    >
                      <img src={OFFICIAL_VALORANT_ICON} alt="" className="h-3 w-3 shrink-0 rounded object-cover" />
                      Official Emblem (Red)
                    </button>
                    {VALORANT_MAP_OPTIONS.slice(0, 4).map((map) => (
                      <button
                        key={map.name}
                        type="button"
                        onClick={() => {
                          setCurrent((prev) => ({
                            ...prev,
                            largeImage: map.splash,
                            largeText: map.name,
                          }));
                        }}
                        className="larp-chip text-[10px]"
                        data-active={current.largeImage === map.splash}
                      >
                        {map.name} Splash
                      </button>
                    ))}
                  </div>
                </div>

                {/* Match Phase / Stage Quick Selector */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
                      Simulate Match State
                    </span>
                    <span className="font-mono text-[8px] text-[var(--text-tertiary)]">1-Click Updates</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {VALORANT_STAGE_OPTIONS.map((stg) => {
                      const isActive = current.state === stg.state;
                      return (
                        <button
                          key={stg.label}
                          type="button"
                          onClick={() => {
                            setCurrent((prev) => ({
                              ...prev,
                              details: stg.details,
                              state: stg.state,
                            }));
                          }}
                          className="larp-chip text-[10px]"
                          data-active={isActive}
                        >
                          {stg.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* In-Game Map Selector */}
                <div className="space-y-1.5">
                  <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
                    Select Map Splash
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {VALORANT_MAP_OPTIONS.map((map) => {
                      const isActive = current.largeImage === map.splash;
                      return (
                        <button
                          key={map.name}
                          type="button"
                          onClick={() => {
                            setCurrent((prev) => ({
                              ...prev,
                              largeImage: map.splash,
                              largeText: map.name,
                              details: prev.details.includes("—") ? `${prev.details.split("—")[0].trim()} — ${map.name}` : `Competitive — ${map.name}`,
                            }));
                          }}
                          className="larp-chip text-[10px]"
                          data-active={isActive}
                        >
                          {map.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Competitive Rank Badge Selector */}
                <div className="space-y-1.5">
                  <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
                    Select Rank Badge
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {VALORANT_RANK_OPTIONS.map((rank) => {
                      const isActive = current.smallImage === rank.icon;
                      return (
                        <button
                          key={rank.tier}
                          type="button"
                          onClick={() => {
                            setCurrent((prev) => ({
                              ...prev,
                              smallImage: rank.icon,
                              smallText: rank.tier,
                            }));
                          }}
                          className="larp-chip text-[10px]"
                          data-active={isActive}
                        >
                          <img src={rank.icon} alt="" className="h-3 w-3 shrink-0 object-contain" />
                          {rank.tier}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            <div className="mt-3.5 border-t border-[var(--border-subtle)] pt-3">
              <div className="flex items-center justify-between">
                <span className="section-label">Launch-day presets</span>
                <span className="font-mono text-[8.5px] text-[var(--text-tertiary)]">
                  {CURATED_PRESETS.length} curated
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CURATED_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setCurrent(preset);
                      showToast(`Loaded preset "${preset.name}".`, "info");
                    }}
                    className="larp-chip"
                    data-active={current.id === preset.id}
                  >
                    {current.id === preset.id && <Check className="h-3 w-3 shrink-0" />}
                    {preset.name}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* CARD 2 — Status lines */}
          <section className="step-card p-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="step-index">02</span>
                <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                  Status lines
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCurrent({ ...current, partyEnabled: !current.partyEnabled })}
                className="larp-chip"
                data-active={current.partyEnabled}
                aria-pressed={current.partyEnabled}
                title="Toggle squad size display"
              >
                <Users className="h-3 w-3 shrink-0" />
                {current.partyEnabled
                  ? `Squad (${current.partyCurrent}/${current.partyMax})`
                  : "Squad"}
              </button>
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-[var(--text-secondary)]" htmlFor="larp-top-line">
                  Top line
                </label>
                <input
                  id="larp-top-line"
                  ref={topLineRef}
                  value={current.details}
                  onChange={(e) => setCurrent({ ...current, details: e.target.value })}
                  placeholder="Story Mode — Leonida"
                  maxLength={128}
                  className="ui-input"
                />
                <p className="text-[9px] text-[var(--text-tertiary)]">
                  Leave blank for a pure PSN / Xbox console look.
                </p>
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-medium text-[var(--text-secondary)]" htmlFor="larp-bottom-line">
                  Bottom line
                </label>
                <input
                  id="larp-bottom-line"
                  ref={bottomLineRef}
                  value={current.state}
                  onChange={(e) => setCurrent({ ...current, state: e.target.value })}
                  maxLength={128}
                  className="ui-input"
                  placeholder={
                    isConsolePresence
                      ? `Auto: ${CONSOLE_PLATFORMS[currentPlatform].badgeText}`
                      : "Vice City"
                  }
                />
                <p className="text-[9px] text-[var(--text-tertiary)]">Location, chapter, or lobby.</p>
              </div>
            </div>

            {current.partyEnabled && (
              <div className="mt-3 flex items-center gap-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2">
                <Users className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" />
                <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
                  Squad
                </span>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={current.partyCurrent}
                  onChange={(e) =>
                    setCurrent({ ...current, partyCurrent: Math.max(1, parseInt(e.target.value) || 1) })
                  }
                  className="ui-input h-7 w-14 text-center"
                  title="Current squad size"
                  aria-label="Current squad size"
                />
                <span className="font-mono text-[10px] text-[var(--text-tertiary)]">/</span>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={current.partyMax}
                  onChange={(e) =>
                    setCurrent({ ...current, partyMax: Math.max(1, parseInt(e.target.value) || 1) })
                  }
                  className="ui-input h-7 w-14 text-center"
                  title="Max squad size"
                  aria-label="Max squad size"
                />
              </div>
            )}
          </section>

          {/* CARD 3 — Time machine */}
          <section ref={timeSectionRef} className="step-card p-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="step-index">03</span>
                <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                  Time machine
                </span>
              </div>
              <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
                <PreviewClock
                  timeMode={current.timeMode}
                  backdateHours={current.backdateHours}
                  backdateMinutes={current.backdateMinutes}
                  countdownMinutes={current.countdownMinutes}
                  fallback="Hidden"
                />
              </span>
            </div>

            <div className="mt-3.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setCurrent({ ...current, timeMode: "elapsed" });
                  setShowCustomTimeInputs(false);
                }}
                className="larp-chip"
                data-active={current.timeMode === "elapsed"}
              >
                <Clock className="h-3 w-3 shrink-0" />
                Live (00:00)
              </button>
              <button
                type="button"
                onClick={() => {
                  setCurrent({ ...current, timeMode: "backdated", backdateHours: 2, backdateMinutes: 0 });
                  setShowCustomTimeInputs(false);
                }}
                className="larp-chip"
                data-active={isPresetHours(2)}
              >
                +2h
              </button>
              <button
                type="button"
                onClick={() => {
                  setCurrent({ ...current, timeMode: "backdated", backdateHours: 12, backdateMinutes: 0 });
                  setShowCustomTimeInputs(false);
                }}
                className="larp-chip"
                data-active={isPresetHours(12)}
              >
                +12h
              </button>
              <button
                type="button"
                onClick={() => {
                  setCurrent({ ...current, timeMode: "backdated", backdateHours: 100, backdateMinutes: 0 });
                  setShowCustomTimeInputs(false);
                }}
                className="larp-chip"
                data-active={isPresetHours(100)}
              >
                +100h
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCustomTimeInputs(true);
                  if (current.timeMode === "off" || current.timeMode === "elapsed") {
                    setCurrent({ ...current, timeMode: "backdated", backdateHours: 5, backdateMinutes: 0 });
                  }
                }}
                className="larp-chip"
                data-active={
                  showCustomTimeInputs ||
                  current.timeMode === "countdown" ||
                  (current.timeMode === "backdated" && ![2, 12, 100].includes(current.backdateHours))
                }
              >
                Custom
              </button>
              <button
                type="button"
                onClick={() => {
                  setCurrent({ ...current, timeMode: "off" });
                  setShowCustomTimeInputs(false);
                }}
                className="larp-chip"
                data-active={current.timeMode === "off"}
              >
                Hidden
              </button>
            </div>

            {(showCustomTimeInputs ||
              (current.timeMode === "backdated" && ![2, 12, 100].includes(current.backdateHours)) ||
              current.timeMode === "countdown") && (
              <div className="mt-3 space-y-3 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-medium text-[var(--text-primary)]">
                    Fine-tune playtime or countdown
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setCurrent({ ...current, timeMode: "backdated" })}
                      className={`rounded px-2 py-0.5 font-mono text-[10px] transition-colors ${
                        current.timeMode === "backdated"
                          ? "bg-[var(--text-primary)] text-[var(--text-inverted)]"
                          : "text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
                      }`}
                    >
                      Backdate
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrent({ ...current, timeMode: "countdown" })}
                      className={`rounded px-2 py-0.5 font-mono text-[10px] transition-colors ${
                        current.timeMode === "countdown"
                          ? "bg-[var(--text-primary)] text-[var(--text-inverted)]"
                          : "text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
                      }`}
                    >
                      Countdown
                    </button>
                  </div>
                </div>

                {current.timeMode === "countdown" ? (
                  <div className="space-y-1.5">
                    <label className="text-[10.5px] text-[var(--text-secondary)]" htmlFor="larp-countdown">
                      Minutes remaining — Discord shows &quot;XX:XX remaining&quot;
                    </label>
                    <input
                      id="larp-countdown"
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
                      className="ui-input w-32 font-mono"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[10.5px] text-[var(--text-secondary)]" htmlFor="larp-hours">
                        Hours elapsed
                      </label>
                      <input
                        id="larp-hours"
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
                        className="ui-input w-28 font-mono"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[10.5px] text-[var(--text-secondary)]" htmlFor="larp-minutes">
                        Minutes elapsed
                      </label>
                      <input
                        id="larp-minutes"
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
                        className="ui-input w-28 font-mono"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* CARD 4 — Cover art & optional links */}
          <section className="step-card p-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div className="flex items-center gap-2.5">
                <span className="step-index">04</span>
                <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                  Cover art &amp; links
                </span>
              </div>
              <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
                Visuals
              </span>
            </div>

            <div className="mt-3.5 space-y-1.5">
              <label className="text-[11px] font-medium text-[var(--text-secondary)]" htmlFor="larp-artwork">
                Custom image or GIF URL
              </label>
              <input
                id="larp-artwork"
                ref={artworkInputRef}
                value={current.largeImage}
                onChange={(e) => setCurrent({ ...current, largeImage: e.target.value })}
                placeholder="https://... (official game icon is used when blank)"
                className="ui-input font-mono"
              />
              <p className="text-[9px] text-[var(--text-tertiary)]">
                Accepts a direct https image or GIF. The official Discord game icon fills in automatically.
              </p>
            </div>

            <div className="mt-3.5">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">Corner badge</span>
              <div className="mt-2 flex flex-wrap gap-2">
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
                    className="larp-chip"
                    data-active={current.smallImage === CONSOLE_PLATFORMS[currentPlatform]?.badgeUrl}
                  >
                    <PresenceIcon className="h-3 w-3 shrink-0" />
                    Console badge
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCurrent({ ...current, smallImage: "", smallText: "" })}
                  className="larp-chip"
                  data-active={!current.smallImage}
                >
                  None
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
                  className="larp-chip"
                  data-active={current.smallImage === PRESET_BADGES.LIVE.url}
                >
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                  LIVE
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
                  className="larp-chip"
                  data-active={current.smallImage === PRESET_BADGES.RANKED.url}
                >
                  RANKED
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
                  className="larp-chip"
                  data-active={current.smallImage === PRESET_BADGES.DEV.url}
                >
                  DEV
                </button>
              </div>
            </div>

            <div className="mt-3.5 border-t border-[var(--border-subtle)] pt-3">
              <button
                type="button"
                onClick={() => setLinksOpen((value) => !value)}
                className="larp-chip w-full justify-between"
                data-active={current.buttonsEnabled}
                aria-expanded={linksOpen || current.buttonsEnabled}
              >
                <span className="flex items-center gap-2">
                  <Link2 className="h-3 w-3 shrink-0" />
                  {current.buttonsEnabled ? "Profile link buttons on" : "Profile link buttons"}
                </span>
                <span className="font-mono text-[9px] opacity-70">
                  {currentPlatform === "desktop" ? "1-2 links" : "off on consoles"}
                </span>
              </button>

              {(linksOpen || current.buttonsEnabled) && (
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className="text-[10.5px] text-[var(--text-secondary)]" htmlFor="larp-btn1-label">
                        Button label (max 32 chars)
                      </label>
                      <input
                        id="larp-btn1-label"
                        ref={button1LabelRef}
                        value={current.button1.label}
                        onFocus={() => setCurrent((prev) => ({ ...prev, buttonsEnabled: true }))}
                        onChange={(e) =>
                          setCurrent({ ...current, button1: { ...current.button1, label: e.target.value } })
                        }
                        placeholder="Join Game Server"
                        maxLength={32}
                        className="ui-input"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[10.5px] text-[var(--text-secondary)]" htmlFor="larp-btn1-url">
                        Destination URL (https://)
                      </label>
                      <input
                        id="larp-btn1-url"
                        value={current.button1.url}
                        onFocus={() => setCurrent((prev) => ({ ...prev, buttonsEnabled: true }))}
                        onChange={(e) =>
                          setCurrent({ ...current, button1: { ...current.button1, url: e.target.value } })
                        }
                        placeholder="https://discord.gg/..."
                        className="ui-input font-mono"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2">
                    <span className="text-[10.5px] text-[var(--text-secondary)]">Second button</span>
                    <Switch
                      checked={current.button2Enabled}
                      onCheckedChange={(checked) => setCurrent({ ...current, button2Enabled: checked })}
                      label="Enable second button"
                    />
                  </div>

                  {current.button2Enabled && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <input
                        value={current.button2.label}
                        onChange={(e) =>
                          setCurrent({ ...current, button2: { ...current.button2, label: e.target.value } })
                        }
                        placeholder="View website"
                        maxLength={32}
                        className="ui-input"
                        aria-label="Second button label"
                      />
                      <input
                        value={current.button2.url}
                        onChange={(e) =>
                          setCurrent({ ...current, button2: { ...current.button2, url: e.target.value } })
                        }
                        placeholder="https://..."
                        className="ui-input font-mono"
                        aria-label="Second button URL"
                      />
                    </div>
                  )}

                  <p className="text-[9px] leading-4 text-[var(--text-tertiary)]">
                    Buttons are disabled automatically on PS5, Xbox, and PS4 presets so console cards stay
                    consistent — turn them on here only if you want them.
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* RIGHT — sticky live preview + broadcast controls + loadouts */}
        <div className="space-y-4 xl:col-span-5 xl:sticky xl:top-4">
          <section className="step-card p-4">
            <div className="flex items-center justify-between">
              <span className="section-label">Broadcast controls</span>
              {ipcStatus?.available_slots && ipcStatus.available_slots.length > 1 && onSelectSocketSlot && (
                <div className="flex items-center gap-1.5 font-mono text-[10px] text-[var(--text-tertiary)]">
                  <span>Slot</span>
                  <select
                    value={preferredSocketSlot ?? ipcStatus.available_slots[0]}
                    onChange={(e) => onSelectSocketSlot(Number(e.target.value))}
                    className="ui-select h-6 w-[104px] text-[10px]"
                    aria-label="Target IPC socket slot"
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

            <div className="mt-3 flex gap-2">
              <Button
                variant="primary"
                className="flex-1"
                disabled={isBroadcasting}
                onClick={handleBroadcast}
                icon={<Radio className="h-3.5 w-3.5" />}
              >
                {isBroadcasting
                  ? "Broadcasting..."
                  : isBroadcastLive
                    ? "Broadcasting live"
                    : "Broadcast LARP"}
              </Button>
              {ipcStatus?.is_connected && (
                <Button
                  variant="danger"
                  disabled={isBroadcasting}
                  onClick={handleStop}
                  icon={<Square className="h-3.5 w-3.5 fill-current" />}
                >
                  Stop
                </Button>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
              <span className="text-[10.5px] text-[var(--text-secondary)]">
                Resume active LARP on app launch
              </span>
              <Switch checked={autoResume} onCheckedChange={setAutoResume} label="Resume active LARP on app launch" />
            </div>
          </section>

          <section>
            <div className="flex items-center justify-between px-1">
              <span className="section-label">Live Discord preview</span>
              <span className="font-mono text-[9px] text-[var(--text-tertiary)]">Click elements to edit</span>
            </div>

            {/* Discord console-style "Playing on …" presence header */}
            <div className="mt-3 flex items-center gap-1.5 px-1 text-[13px] font-medium leading-none text-[var(--text-primary)]">
              <span>{activityHeaderLabel}</span>
              <PresenceIcon className="h-[13px] w-[13px] shrink-0" />
            </div>

            {/* Authentic Discord dark card */}
            <div className="larp-preview mt-2 select-none p-4 text-white">
              <div className="flex items-start gap-3.5">
                <div
                  className="group relative shrink-0 cursor-pointer"
                  onClick={() => focusInput(artworkInputRef)}
                  title="Click to change artwork"
                >
                  <div className="relative h-16 w-16 overflow-hidden rounded-lg border border-white/15 bg-white/5 transition-transform group-hover:scale-[1.03]">
                    {current.largeImage && !largeImgFailed ? (
                      <img
                        src={current.largeImage}
                        alt=""
                        onError={() => setLargeImgFailed(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-white/5 font-mono text-base font-semibold text-white/50">
                        {(current.activityName || "LQ").slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>

                  {current.smallImage && !smallImgFailed && (
                    <div
                      className="absolute -bottom-1.5 -right-1.5 h-6 w-6 overflow-hidden rounded-full border-2 border-[#111214] bg-white/10 transition-transform group-hover:scale-110"
                      title={current.smallText || "Status badge"}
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

                <div className="min-w-0 flex-1 space-y-0.5 pt-0.5 text-xs">
                  <div
                    onClick={() => focusInput(gameInputRef)}
                    className="larp-preview-click -mx-1 truncate px-1 text-[15px] font-bold leading-tight text-white"
                    title="Click to edit the game"
                  >
                    {current.activityName || "Select a game..."}
                  </div>

                  {current.details?.trim() &&
                    current.details.trim().toLowerCase() !==
                      (current.activityName || "").trim().toLowerCase() && (
                      <div
                        onClick={() => focusInput(topLineRef)}
                        className="larp-preview-click -mx-1 truncate px-1 text-white/75"
                        title="Click to edit the top line"
                      >
                        {current.details}
                      </div>
                    )}

                  {(current.state?.trim() || isConsolePresence || (current.partyEnabled && current.partyCurrent > 0)) && (
                    <div
                      onClick={() => focusInput(bottomLineRef)}
                      className="larp-preview-click -mx-1 truncate px-1 text-white/55"
                      title="Click to edit the bottom line"
                    >
                      {current.state?.trim() ||
                        (isConsolePresence ? CONSOLE_PLATFORMS[currentPlatform].badgeText : "")}
                      {current.partyEnabled && current.partyCurrent > 0 && (
                        <span>
                          {current.state?.trim() || isConsolePresence ? " " : ""}({current.partyCurrent} of{" "}
                          {current.partyMax})
                        </span>
                      )}
                    </div>
                  )}

                  <div
                    onClick={() => focusInput(timeSectionRef)}
                    className={`larp-preview-click -mx-1 flex items-center gap-1 px-1 ${
                      isPlayingGame
                        ? "text-[13px] font-semibold text-emerald-400"
                        : "font-mono text-[11px] text-white/45"
                    }`}
                    title="Click to edit playtime"
                  >
                    {isPlayingGame && <GameActivityGlyph className="h-3.5 w-3.5 shrink-0" />}
                    <PreviewClock
                      timeMode={current.timeMode}
                      backdateHours={current.backdateHours}
                      backdateMinutes={current.backdateMinutes}
                      countdownMinutes={current.countdownMinutes}
                      fallback="00:00 elapsed"
                      compact={isPlayingGame}
                    />
                  </div>
                </div>
            </div>

              {/* Status pill for unindexed custom titles when stock Discord is in use */}
              {Boolean(
                current.activityName &&
                  !activeQuests.some(
                    (q) =>
                      q.name.toLowerCase() ===
                      (current.activityName ?? "").toLowerCase()
                  ) &&
                  !CURATED_PRESETS.some(
                    (p) =>
                      (p.activityName ?? "").toLowerCase() ===
                      (current.activityName ?? "").toLowerCase()
                  ) &&
                  !ipcStatus?.socket_path?.toLowerCase().includes("arrpc")
              ) && (
                <div className="mt-2.5 flex items-center gap-1.5 rounded border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[9px] text-white/60">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                  <span className="truncate">
                    Stock Discord enforces verified App IDs · Vesktop and process runners show custom titles
                  </span>
                </div>
              )}

              {isConsolePresence && (
                <div className="mt-2.5 flex items-center gap-1.5 rounded border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[9px] leading-tight text-white/55">
                  <PresenceIcon className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    "Playing on {CONSOLE_PLATFORMS[currentPlatform].presenceLabel}" is console-only ·
                    platform name + crest attached
                  </span>
                </div>
              )}

              {current.buttonsEnabled && (
                <div className="mt-3 space-y-1.5 border-t border-white/5 pt-3">
                  {current.button1.label.trim() && (
                    <div
                      onClick={() => focusInput(button1LabelRef)}
                      className="larp-preview-click w-full px-3 py-1.5 text-center text-xs font-medium text-white"
                    >
                      {current.button1.label}
                    </div>
                  )}
                  {current.button2Enabled && current.button2.label.trim() && (
                    <div
                      onClick={() => focusInput(button1LabelRef)}
                      className="larp-preview-click w-full px-3 py-1.5 text-center text-xs font-medium text-white"
                    >
                      {current.button2.label}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          <section>
            <div className="flex items-center justify-between px-1">
              <span className="section-label">Saved loadouts</span>
              <span className="font-mono text-[9px] text-[var(--text-tertiary)]">
                {vault.length} profile{vault.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {vault.map((preset) => {
                const isSelected = preset.id === current.id;
                const isBroadcastingThis =
                  activeBroadcastProfileId === preset.id && ipcStatus?.is_connected;
                return (
                  <span
                    key={preset.id}
                    className="group relative inline-flex items-center overflow-hidden rounded-[var(--control-radius)] border border-[var(--border-subtle)]"
                  >
                    <button
                      type="button"
                      onClick={() => setCurrent(preset)}
                      className={`flex items-center gap-2 py-1.5 pl-2.5 pr-2 text-[11px] transition-colors ${
                        isSelected
                          ? "bg-[var(--text-primary)] font-medium text-[var(--text-inverted)]"
                          : "bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                      aria-pressed={isSelected}
                    >
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          isBroadcastingThis ? "live-dot bg-[var(--success)]" : isSelected ? "bg-current" : "bg-[var(--text-tertiary)]"
                        }`}
                      />
                      <span className="max-w-[160px] truncate">{preset.name}</span>
                    </button>
                    {vault.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteProfile(preset.id)}
                        className="flex h-full w-6 items-center justify-center bg-transparent text-[var(--text-tertiary)] opacity-0 transition-all hover:text-[var(--danger)] group-hover:opacity-100"
                        title="Delete profile"
                        aria-label={`Delete profile ${preset.name}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                );
              })}
            </div>
          </section>

          <div className="flex items-start gap-2.5 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3 text-[10px] leading-5 text-[var(--text-secondary)] orbit-visual-extra">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" />
            <span>
              Application ID, hover tooltips, and the console badge are attached automatically by the
              backend — the composer stays clean. Presence writes to the local Discord socket only.
            </span>
          </div>
        </div>
      </div>

      <Dialog
        open={consoleConsentOpen}
        onOpenChange={(open) => {
          if (!open) handleDeclineConsoleConsent();
        }}
        title="Console presence disclosure"
        description="Read this before enabling PlayStation or Xbox presence."
        icon={<Lock className="h-4 w-4" />}
        size="md"
        footer={
          <DialogActions
            secondary={
              <Button variant="ghost" onClick={handleDeclineConsoleConsent}>
                Cancel
              </Button>
            }
            primary={
              <Button
                variant="primary"
                disabled={!consoleConsentChecked}
                onClick={handleAcceptConsoleConsent}
                icon={<Check className="h-3.5 w-3.5" />}
              >
                Agree &amp; enable
              </Button>
            }
          />
        }
      >
        <div className="space-y-3 text-[11.5px] leading-5 text-[var(--text-secondary)]">
          <p>
            LunarQuest&apos;s console presets are <strong>cosmetic Rich Presence</strong>. They never
            connect to PlayStation Network or Xbox Live, and they cannot make Discord show the{" "}
            <code className="font-mono text-[10.5px]">Playing on PlayStation</code> header — Discord
            reserves that line for genuinely console-linked accounts.
          </p>
          <ul className="space-y-2">
            <li className="flex gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
              <span>Discord renders the platform name and the PS/Xbox crest on your activity card.</span>
            </li>
            <li className="flex gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
              <span>Console-only Discord Quests are skipped, so this does not farm console campaigns.</span>
            </li>
            <li className="flex gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
              <span>You can stop the broadcast or switch back to PC at any time.</span>
            </li>
          </ul>
          <p className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2 text-[10.5px] leading-5 text-[var(--text-tertiary)]">
            Misrepresenting your platform may violate Discord&apos;s Terms of Service. You accept that
            risk yourself; LunarQuest does not guarantee your account&apos;s safety.
          </p>
          <label className="flex cursor-pointer items-start gap-2.5 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3 py-2.5 text-[11px] leading-5 text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={consoleConsentChecked}
              onChange={(event) => setConsoleConsentChecked(event.target.checked)}
              className="mt-1 h-3.5 w-3.5 shrink-0 accent-[var(--text-primary)]"
            />
            <span>
              I understand this is a cosmetic simulation, not a PlayStation or Xbox connection, and I
              accept the risk.
            </span>
          </label>
        </div>
      </Dialog>
    </div>
  );
};
