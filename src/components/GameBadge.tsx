import React, { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Gamepad2, Flame, Crosshair, Shield, Zap, Car, Compass, Swords, Skull, Trophy } from "lucide-react";

interface GameBadgeProps {
  name: string;
  iconUrl?: string | null;
  appId?: string | number | null;
  size?: number; // size in px, default 40
  className?: string;
}

// Preset visual styles for top Quest games
const GAME_PRESETS: Record<
  string,
  {
    bg: string;
    border: string;
    text: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    accentColor: string;
  }
> = {
  asphalt: {
    bg: "from-amber-500 via-orange-600 to-red-700",
    border: "border-orange-500/40",
    text: "text-white",
    label: "A9",
    icon: Car,
    accentColor: "#f97316",
  },
  delta: {
    bg: "from-emerald-700 via-zinc-800 to-stone-900",
    border: "border-emerald-500/40",
    text: "text-emerald-300",
    label: "DF",
    icon: Crosshair,
    accentColor: "#10b981",
  },
  warhammer: {
    bg: "from-blue-900 via-indigo-950 to-slate-900",
    border: "border-sky-500/40",
    text: "text-sky-300",
    label: "SM2",
    icon: Skull,
    accentColor: "#38bdf8",
  },
  space_marine: {
    bg: "from-blue-900 via-indigo-950 to-slate-900",
    border: "border-sky-500/40",
    text: "text-sky-300",
    label: "SM2",
    icon: Skull,
    accentColor: "#38bdf8",
  },
  genshin: {
    bg: "from-amber-400 via-yellow-600 to-amber-800",
    border: "border-amber-400/40",
    text: "text-white",
    label: "GEN",
    icon: Compass,
    accentColor: "#fbbf24",
  },
  star_rail: {
    bg: "from-indigo-600 via-purple-700 to-violet-950",
    border: "border-purple-400/40",
    text: "text-purple-200",
    label: "HSR",
    icon: Zap,
    accentColor: "#c084fc",
  },
  honkai: {
    bg: "from-indigo-600 via-purple-700 to-violet-950",
    border: "border-purple-400/40",
    text: "text-purple-200",
    label: "HSR",
    icon: Zap,
    accentColor: "#c084fc",
  },
  zenless: {
    bg: "from-lime-400 via-emerald-600 to-teal-900",
    border: "border-lime-400/40",
    text: "text-black",
    label: "ZZZ",
    icon: Flame,
    accentColor: "#a3e635",
  },
  finals: {
    bg: "from-rose-600 via-red-700 to-neutral-900",
    border: "border-rose-500/40",
    text: "text-white",
    label: "FIN",
    icon: Trophy,
    accentColor: "#f43f5e",
  },
  lethal: {
    bg: "from-amber-600 via-orange-800 to-neutral-950",
    border: "border-amber-500/40",
    text: "text-amber-200",
    label: "LC",
    icon: Skull,
    accentColor: "#d97706",
  },
  fortnite: {
    bg: "from-blue-500 via-indigo-600 to-cyan-500",
    border: "border-blue-400/40",
    text: "text-white",
    label: "FN",
    icon: Shield,
    accentColor: "#3b82f6",
  },
  valorant: {
    bg: "from-rose-500 via-red-600 to-zinc-900",
    border: "border-rose-400/40",
    text: "text-white",
    label: "VAL",
    icon: Crosshair,
    accentColor: "#ef4444",
  },
  apex: {
    bg: "from-red-600 via-amber-700 to-zinc-900",
    border: "border-red-400/40",
    text: "text-white",
    label: "APX",
    icon: Flame,
    accentColor: "#dc2626",
  },
  warcraft: {
    bg: "from-amber-600 via-yellow-700 to-blue-950",
    border: "border-amber-400/40",
    text: "text-amber-200",
    label: "WoW",
    icon: Swords,
    accentColor: "#f59e0b",
  },
  cyberpunk: {
    bg: "from-yellow-400 via-amber-500 to-cyan-600",
    border: "border-yellow-400/50",
    text: "text-black",
    label: "CP",
    icon: Zap,
    accentColor: "#eab308",
  },
  warframe: {
    bg: "from-cyan-600 via-blue-800 to-slate-950",
    border: "border-cyan-400/40",
    text: "text-cyan-200",
    label: "WF",
    icon: Swords,
    accentColor: "#06b6d4",
  },
  minecraft: {
    bg: "from-emerald-600 via-green-800 to-stone-900",
    border: "border-emerald-500/40",
    text: "text-emerald-100",
    label: "MC",
    icon: Shield,
    accentColor: "#10b981",
  },
};

// Deterministic color palette for any game in the 25,000+ catalog
const PALETTES = [
  { from: "from-sky-600", to: "to-blue-950", border: "border-sky-500/30", text: "text-sky-300" },
  { from: "from-purple-600", to: "to-indigo-950", border: "border-purple-500/30", text: "text-purple-300" },
  { from: "from-emerald-600", to: "to-teal-950", border: "border-emerald-500/30", text: "text-emerald-300" },
  { from: "from-amber-600", to: "to-orange-950", border: "border-amber-500/30", text: "text-amber-300" },
  { from: "from-rose-600", to: "to-red-950", border: "border-rose-500/30", text: "text-rose-300" },
  { from: "from-cyan-600", to: "to-slate-900", border: "border-cyan-500/30", text: "text-cyan-300" },
  { from: "from-fuchsia-600", to: "to-zinc-950", border: "border-fuchsia-500/30", text: "text-fuchsia-300" },
];

function getGameInitials(name: string): string {
  if (!name) return "GM";
  const clean = name.replace(/[^a-zA-Z0-9\s]/g, " ").trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    return words[0].slice(0, 3).toUpperCase();
  }
  if (words.length === 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return (words[0][0] + words[1][0] + words[2][0]).toUpperCase();
}

function getGamePresetKey(name: string): string | null {
  const lower = name.toLowerCase();
  for (const key of Object.keys(GAME_PRESETS)) {
    if (lower.includes(key.replace("_", " "))) {
      return key;
    }
  }
  return null;
}

export const GameBadge: React.FC<GameBadgeProps> = ({
  name,
  iconUrl,
  appId,
  size = 40,
  className = "",
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(iconUrl || null);
  const [isResolving, setIsResolving] = useState(false);

  // Sync when prop updates
  useEffect(() => {
    setResolvedUrl(iconUrl || null);
    setImgFailed(false);
  }, [iconUrl]);

  // Proactively extract real logo using Discord API if missing
  useEffect(() => {
    if (!resolvedUrl && appId && !imgFailed && !isResolving) {
      setIsResolving(true);
      invoke<string>("fetch_game_icon_from_discord", { appId: String(appId) })
        .then((fresh) => {
          if (fresh) {
            setResolvedUrl(fresh);
            setImgFailed(false);
          }
        })
        .catch(() => {})
        .finally(() => setIsResolving(false));
    }
  }, [appId, resolvedUrl, imgFailed, isResolving]);

  const handleImageError = () => {
    // If the image failed and we have an appId, attempt a live API extraction recovery before falling back
    if (appId && !isResolving) {
      setIsResolving(true);
      invoke<string>("fetch_game_icon_from_discord", { appId: String(appId) })
        .then((fresh) => {
          if (fresh && fresh !== resolvedUrl) {
            setResolvedUrl(fresh);
            setImgFailed(false);
          } else {
            setImgFailed(true);
          }
        })
        .catch(() => {
          setImgFailed(true);
        })
        .finally(() => setIsResolving(false));
    } else {
      setImgFailed(true);
    }
  };

  const presetKey = getGamePresetKey(name);
  const preset = presetKey ? GAME_PRESETS[presetKey] : null;

  // Hash-based fallback for arbitrary catalog games
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash << 5) - hash + name.charCodeAt(i);
    hash |= 0;
  }
  const palette = PALETTES[Math.abs(hash) % PALETTES.length];
  const initials = preset?.label || getGameInitials(name);
  const IconComponent = preset?.icon || Gamepad2;

  // If resolvedUrl exists and hasn't failed, show the image
  const canShowImage = Boolean(resolvedUrl) && !imgFailed;

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative rounded-xl overflow-hidden shrink-0 flex items-center justify-center select-none shadow-md ${className}`}
    >
      {canShowImage && (
        <img
          src={resolvedUrl!}
          alt={name}
          className="w-full h-full object-cover rounded-xl"
          loading="lazy"
          onError={handleImageError}
        />
      )}

      {/* Stylized Badge (shown if no image or image failed to load) */}
      {!canShowImage && (
        <div
          className={`w-full h-full bg-gradient-to-br ${
            preset ? preset.bg : `${palette.from} ${palette.to}`
          } border ${
            preset ? preset.border : palette.border
          } flex flex-col items-center justify-center relative p-0.5 group`}
        >
          {/* Subtle Glow Overlay */}
          <div className="absolute inset-0 bg-white/[0.04] backdrop-blur-[1px]" />

          {/* Central Logo / Initials */}
          <span
            className={`font-mono font-bold tracking-tight text-[11px] leading-none ${
              preset ? preset.text : palette.text
            } drop-shadow-sm z-10`}
          >
            {initials}
          </span>

          {/* Mini Glyph in corner */}
          <IconComponent
            className={`w-2.5 h-2.5 absolute bottom-1 right-1 opacity-70 z-10 ${
              preset ? preset.text : palette.text
            }`}
          />
        </div>
      )}
    </div>
  );
};
