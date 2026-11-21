import { useEffect } from "react";
import type { PlatformOS } from "./types";

interface AppHotkeys {
  os: PlatformOS;
  enabled?: boolean;
  onCommandPalette: () => void;
  onSettings: () => void;
  onNavigate: (index: number) => void;
  onLarpStudio?: () => void;
  onEscape?: () => void;
}

export function useHotkeys({
  os,
  enabled = true,
  onCommandPalette,
  onSettings,
  onNavigate,
  onLarpStudio,
  onEscape,
}: AppHotkeys): void {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;

      if (event.key === "Escape") {
        onEscape?.();
        return;
      }

      const modifier = os === "macos" ? event.metaKey : event.ctrlKey;
      if (!modifier || event.altKey) return;

      if (event.shiftKey && event.key.toLowerCase() === "l") {
        event.preventDefault();
        onLarpStudio?.();
        return;
      }

      if (event.key.toLowerCase() === "k") {
        event.preventDefault();
        onCommandPalette();
        return;
      }

      if (event.key === ",") {
        event.preventDefault();
        onSettings();
        return;
      }

      if (/^[1-9]$/.test(event.key)) {
        event.preventDefault();
        onNavigate(Number(event.key) - 1);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled, onCommandPalette, onEscape, onNavigate, onSettings, os]);
}
