import React from "react";
import { usePlatform } from "../../platform/PlatformProvider";
import { useAppVersion } from "../../lib/appVersion";

interface StatusBarProps {
  activeCount: number;
  ipcConnected: boolean;
  discordRunning: boolean;
  clientLabel?: string | null;
  arpcActive?: boolean;
  onOpenSettings: () => void;
}

/**
 * Bottom telemetry bar. Layout contract: the left activity cluster, the right
 * platform/version cluster, and every divider are `flex-shrink: 0` with
 * `white-space: nowrap` so they can never compress or clip. The Discord client
 * label is the only flexible lane (min-width: 0) and truncates with an
 * ellipsis when the window is narrower than the full string.
 */
export const StatusBar: React.FC<StatusBarProps> = ({
  activeCount,
  ipcConnected,
  discordRunning,
  clientLabel,
  arpcActive,
  onOpenSettings,
}) => {
  const { actualOs, os, isPreviewProfile, arch } = usePlatform();
  const appVersion = useAppVersion();
  const platformName = os === "macos" ? "macOS" : os === "windows" ? "Windows" : "Linux";
  const actualName = actualOs === "macos" ? "macOS" : actualOs === "windows" ? "Windows" : "Linux";
  const detectedLabel = clientLabel && clientLabel !== "Discord offline" ? clientLabel : "Discord";
  const arpcMatch = /^(.*)\s+\(arRPC\)$/i.exec(detectedLabel);
  const clientStatusText = discordRunning
    ? arpcMatch
      ? `${arpcMatch[1]} (arRPC)`
      : `${detectedLabel}${arpcActive && !/arRPC/i.test(detectedLabel) ? " · arRPC" : ""}`
    : "Discord offline";

  return (
    <footer className="status-bar" aria-live="polite">
      <span className="status-bar-cluster">
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            activeCount > 0 ? "live-dot bg-[var(--success)]" : "bg-[var(--text-tertiary)]"
          }`}
        />
        {activeCount > 0 ? `${activeCount} active` : "Idle"}
      </span>
      <span className="status-bar-cluster" aria-hidden="true">
        <span className="h-3 w-px bg-[var(--divider)]" />
      </span>
      <span className="status-bar-cluster">
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            ipcConnected ? "live-dot bg-[var(--success)]" : "bg-[var(--text-tertiary)]"
          }`}
        />
        IPC {ipcConnected ? "connected" : "ready"}
      </span>
      <span className="status-bar-flow">
        <span className="h-3 w-px shrink-0 bg-[var(--divider)]" aria-hidden="true" />
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            discordRunning ? "live-dot bg-[var(--success)]" : "bg-[var(--text-tertiary)]"
          }`}
        />
        <span className="min-w-0 truncate" title={clientStatusText}>
          {clientStatusText}
        </span>
      </span>

      <span className="status-bar-cluster ml-auto">
        {isPreviewProfile && (
          <span className="rounded border border-[var(--border-strong)] px-1.5 py-0.5 text-[9px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
            Preview · {platformName}
          </span>
        )}
        <button
          type="button"
          onClick={onOpenSettings}
          className="transition-colors hover:text-[var(--text-primary)]"
        >
          {platformName} · {arch === "unknown" ? "native" : arch}
          {actualName !== platformName ? ` · host ${actualName}` : ""}
        </button>
        <span>v{appVersion}</span>
      </span>
    </footer>
  );
};
