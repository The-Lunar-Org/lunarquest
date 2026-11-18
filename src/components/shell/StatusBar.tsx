import React from "react";
import { usePlatform } from "../../platform/PlatformProvider";
import { CURRENT_VERSION } from "../../data/changelog";

interface StatusBarProps {
  activeCount: number;
  ipcConnected: boolean;
  discordRunning: boolean;
  clientLabel?: string | null;
  arpcActive?: boolean;
  onOpenSettings: () => void;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  activeCount,
  ipcConnected,
  discordRunning,
  clientLabel,
  arpcActive,
  onOpenSettings,
}) => {
  const { actualOs, os, isPreviewProfile, arch } = usePlatform();
  const platformName = os === "macos" ? "macOS" : os === "windows" ? "Windows" : "Linux";
  const actualName = actualOs === "macos" ? "macOS" : actualOs === "windows" ? "Windows" : "Linux";
  const detectedLabel = clientLabel && clientLabel !== "Discord offline" ? clientLabel : "Discord";
  const arpcMatch = /^(.*)\s+\(arRPC\)$/i.exec(detectedLabel);
  const clientStatusText = discordRunning
    ? arpcMatch
      ? `${arpcMatch[1]} detected (arRPC)`
      : `${detectedLabel} detected${arpcActive && !/arRPC/i.test(detectedLabel) ? " · arRPC" : ""}`
    : "Discord offline";

  return (
    <footer className="status-bar shrink-0 whitespace-nowrap px-5" aria-live="polite">
      <span className="flex items-center gap-1.5">
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            activeCount > 0 ? "live-dot bg-[var(--success)]" : "bg-[var(--text-tertiary)]"
          }`}
        />
        {activeCount > 0 ? `${activeCount} active` : "Idle"}
      </span>
      <span className="h-3 w-px bg-[var(--divider)]" />
      <span className="flex items-center gap-1.5">
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            ipcConnected ? "live-dot bg-[var(--success)]" : "bg-[var(--text-tertiary)]"
          }`}
        />
        IPC {ipcConnected ? "connected" : "ready"}
      </span>
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="h-3 w-px bg-[var(--divider)]" />
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            discordRunning ? "live-dot bg-[var(--success)]" : "bg-[var(--text-tertiary)]"
          }`}
        />
        <span className="max-w-[240px] truncate" title={clientStatusText}>
          {clientStatusText}
        </span>
      </span>

      <span className="ml-auto flex shrink-0 whitespace-nowrap items-center gap-3 pr-1.5">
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
