import React from "react";
import { Circle } from "lucide-react";
import { usePlatform } from "../../platform/PlatformProvider";
import { CURRENT_VERSION } from "../../data/changelog";

interface StatusBarProps {
  activeCount: number;
  ipcConnected: boolean;
  discordRunning: boolean;
  onOpenSettings: () => void;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  activeCount,
  ipcConnected,
  discordRunning,
  onOpenSettings,
}) => {
  const { actualOs, os, isPreviewProfile, arch } = usePlatform();
  const platformName = os === "macos" ? "macOS" : os === "windows" ? "Windows" : "Linux";
  const actualName = actualOs === "macos" ? "macOS" : actualOs === "windows" ? "Windows" : "Linux";

  return (
    <footer className="status-bar">
      <span className="flex items-center gap-1.5">
        <Circle
          className={`h-2 w-2 ${activeCount > 0 ? "fill-[var(--success)] text-[var(--success)]" : "text-[var(--text-tertiary)]"}`}
        />
        {activeCount > 0 ? `${activeCount} active` : "Idle"}
      </span>
      <span className="flex items-center gap-1.5">
        <Circle
          className={`h-2 w-2 ${ipcConnected ? "fill-[var(--success)] text-[var(--success)]" : "text-[var(--text-tertiary)]"}`}
        />
        IPC {ipcConnected ? "connected" : "ready"}
      </span>
      <span className="hidden items-center gap-1.5 sm:flex">
        <Circle
          className={`h-2 w-2 ${discordRunning ? "fill-[var(--success)] text-[var(--success)]" : "text-[var(--text-tertiary)]"}`}
        />
        Discord {discordRunning ? "detected" : "offline"}
      </span>

      <span className="ml-auto flex items-center gap-3">
        {isPreviewProfile && (
          <span className="rounded border border-[var(--border-strong)] px-1.5 py-0.5 text-[9px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
            Preview · {platformName}
          </span>
        )}
        <button type="button" onClick={onOpenSettings} className="transition-colors hover:text-[var(--text-primary)]">
          {platformName} · {arch === "unknown" ? "native" : arch}
          {actualName !== platformName ? ` · host ${actualName}` : ""}
        </button>
        <span>v{CURRENT_VERSION}</span>
      </span>
    </footer>
  );
};
