import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Car,
  Compass,
  Crosshair,
  Flame,
  Gamepad2,
  Shield,
  Skull,
  Swords,
  Trophy,
  Zap,
} from "lucide-react";

interface GameBadgeProps {
  name: string;
  iconUrl?: string | null;
  appId?: string | number | null;
  size?: number;
  className?: string;
}

const GAME_ICONS: Array<{ key: string; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: "asphalt", label: "A9", icon: Car },
  { key: "delta", label: "DF", icon: Crosshair },
  { key: "warhammer", label: "SM2", icon: Skull },
  { key: "space marine", label: "SM2", icon: Skull },
  { key: "genshin", label: "GEN", icon: Compass },
  { key: "star rail", label: "HSR", icon: Zap },
  { key: "honkai", label: "HSR", icon: Zap },
  { key: "zenless", label: "ZZZ", icon: Flame },
  { key: "finals", label: "FIN", icon: Trophy },
  { key: "lethal", label: "LC", icon: Skull },
  { key: "fortnite", label: "FN", icon: Shield },
  { key: "valorant", label: "VAL", icon: Crosshair },
  { key: "apex", label: "APX", icon: Flame },
  { key: "warcraft", label: "WOW", icon: Swords },
  { key: "cyberpunk", label: "CP", icon: Zap },
  { key: "warframe", label: "WF", icon: Swords },
  { key: "minecraft", label: "MC", icon: Shield },
];

function getGameInitials(name: string): string {
  if (!name) return "GM";
  const clean = name.replace(/[^a-zA-Z0-9\s]/g, " ").trim();
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 0) return "GM";
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return (words[0][0] + words[1][0] + (words[2]?.[0] ?? "")).toUpperCase();
}

function getGamePreset(name: string) {
  const lower = name.toLowerCase();
  return GAME_ICONS.find((preset) => lower.includes(preset.key)) ?? null;
}

export const GameBadge: React.FC<GameBadgeProps> = ({
  name,
  iconUrl,
  appId,
  size = 40,
  className = "",
}) => {
  const [imageFailed, setImageFailed] = useState(false);
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(iconUrl || null);
  const [isResolving, setIsResolving] = useState(false);

  useEffect(() => {
    setResolvedUrl(iconUrl || null);
    setImageFailed(false);
  }, [iconUrl]);

  useEffect(() => {
    if (!resolvedUrl && appId && !imageFailed && !isResolving) {
      setIsResolving(true);
      invoke<string>("fetch_game_icon_from_discord", { appId: String(appId) })
        .then((fresh) => {
          if (fresh) {
            setResolvedUrl(fresh);
            setImageFailed(false);
          }
        })
        .catch(() => undefined)
        .finally(() => setIsResolving(false));
    }
  }, [appId, resolvedUrl, imageFailed, isResolving]);

  const handleImageError = () => {
    if (appId && !isResolving) {
      setIsResolving(true);
      invoke<string>("fetch_game_icon_from_discord", { appId: String(appId) })
        .then((fresh) => {
          if (fresh && fresh !== resolvedUrl) {
            setResolvedUrl(fresh);
            setImageFailed(false);
          } else {
            setImageFailed(true);
          }
        })
        .catch(() => setImageFailed(true))
        .finally(() => setIsResolving(false));
    } else {
      setImageFailed(true);
    }
  };

  const preset = getGamePreset(name);
  const IconComponent = preset?.icon ?? Gamepad2;
  const canShowImage = Boolean(resolvedUrl) && !imageFailed;

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative shrink-0 select-none overflow-hidden rounded-[calc(var(--control-radius)+1px)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] ${className}`}
    >
      {canShowImage ? (
        <img
          src={resolvedUrl!}
          alt={name}
          className="h-full w-full object-cover"
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={handleImageError}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <span className="font-mono text-[10px] font-semibold tracking-tight text-[var(--text-secondary)]">
            {preset?.label ?? getGameInitials(name)}
          </span>
          <IconComponent className="absolute bottom-0.5 right-0.5 h-2 w-2 text-[var(--text-tertiary)]" />
        </div>
      )}
    </div>
  );
};
