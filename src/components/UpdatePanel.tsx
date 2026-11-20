/**
 * UpdatePanel — inline "Software Update" card for the Settings > About section.
 *
 * Renders current version, last-checked timestamp, update lifecycle state,
 * action buttons, and a dev-only debug toggle to preview all UI states.
 * Pure monochrome aesthetic matching the design system.
 */

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  AlertCircle,
  Check,
  Download,
  ExternalLink,
  RotateCw,
  Terminal,
} from "lucide-react";
import type { UseUpdaterReturn } from "../hooks/useUpdater";
import { Button } from "./ui/Button";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTimestamp(date: Date | null): string {
  if (!date) return "Never";
  return date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}

// ---------------------------------------------------------------------------
// Progress bar (1px hairline, monochrome)
// ---------------------------------------------------------------------------

interface PanelProgressBarProps {
  percent: number;
}
const PanelProgressBar: React.FC<PanelProgressBarProps> = ({ percent }) => (
  <div
    role="progressbar"
    aria-valuenow={percent}
    aria-valuemin={0}
    aria-valuemax={100}
    className="mt-2 h-px w-full overflow-hidden rounded-full bg-white/10"
  >
    <motion.div
      className="h-full bg-white"
      initial={{ width: 0 }}
      animate={{ width: `${percent}%` }}
      transition={{ ease: "linear", duration: 0.3 }}
    />
  </div>
);

// ---------------------------------------------------------------------------
// UpdatePanel
// ---------------------------------------------------------------------------

export interface UpdatePanelProps extends UseUpdaterReturn {
  currentVersion: string;
}

export const UpdatePanel: React.FC<UpdatePanelProps> = ({
  currentVersion,
  state,
  checkForUpdates,
  downloadAndInstall,
  relaunchApp,
  retryUpdate,
  dismissError,
  dismissUpdate,
  isDev,
  setDevState,
}) => {
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const prevPhase = useRef(state.phase);

  // Record last-checked timestamp when we transition out of "checking"
  useEffect(() => {
    if (
      prevPhase.current === "checking" &&
      state.phase !== "checking"
    ) {
      setLastChecked(new Date());
    }
    prevPhase.current = state.phase;
  }, [state.phase]);

  const isChecking = state.phase === "checking";

  return (
    <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-4">
      {/* Header row */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="section-label">Software update</div>
          <div className="mt-0.5 font-mono text-[10.5px] text-[var(--text-tertiary)]">
            Installed:{" "}
            <span className="text-[var(--text-secondary)]">v{currentVersion}</span>
            {lastChecked && (
              <span className="ml-2 opacity-60">
                · Checked at {formatTimestamp(lastChecked)}
              </span>
            )}
          </div>
        </div>
        <Button
          compact
          variant="ghost"
          icon={
            <RotateCw
              className={`h-3.5 w-3.5 transition-transform ${isChecking ? "animate-spin" : ""}`}
            />
          }
          disabled={isChecking || state.phase === "downloading"}
          onClick={() => void checkForUpdates()}
          aria-label="Check for updates"
        >
          {isChecking ? "Checking" : "Check"}
        </Button>
      </div>

      {/* State body */}
      <AnimatePresence mode="wait">
        {/* not-available */}
        {state.phase === "not-available" && (
          <motion.div
            key="not-available"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="mt-3 flex items-center gap-2 text-[10.5px] text-[var(--text-secondary)]"
          >
            <Check className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" strokeWidth={1.5} />
            <span>
              You are running the latest version
              <span className="ml-1 font-mono text-[var(--text-tertiary)]">
                (v{state.currentVersion})
              </span>
              .
            </span>
          </motion.div>
        )}

        {/* available */}
        {state.phase === "available" && (
          <motion.div
            key="available"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="mt-3 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold text-[var(--text-primary)]">
                  Update available
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-[var(--text-tertiary)]">
                  v{currentVersion}
                  <span className="mx-1 opacity-50">→</span>
                  v{state.version}
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button compact variant="ghost" onClick={dismissUpdate}>
                  Later
                </Button>
                <Button
                  compact
                  icon={<Download className="h-3 w-3" strokeWidth={1.5} />}
                  onClick={() => void downloadAndInstall()}
                >
                  Download
                </Button>
              </div>
            </div>
            {state.notes && (
              <p className="text-[10px] leading-5 text-[var(--text-tertiary)] line-clamp-3">
                {state.notes.replace(/#+\s/g, "").slice(0, 300)}
              </p>
            )}
          </motion.div>
        )}

        {/* downloading */}
        {state.phase === "downloading" && (
          <motion.div
            key="downloading"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="mt-3"
          >
            <div className="flex items-center justify-between text-[10.5px]">
              <span className="text-[var(--text-secondary)]">Downloading update</span>
              <span className="font-mono text-[var(--text-tertiary)]">
                {state.percent}%
              </span>
            </div>
            <PanelProgressBar percent={state.percent} />
            <div className="mt-1 flex justify-between font-mono text-[9.5px] text-[var(--text-tertiary)]">
              <span>
                {formatBytes(state.bytesDownloaded)}
                {state.totalBytes > 0 ? ` / ${formatBytes(state.totalBytes)}` : ""}
              </span>
              <span>{formatBytes(state.bytesPerSec)}/s</span>
            </div>
          </motion.div>
        )}

        {/* downloaded */}
        {state.phase === "downloaded" && (
          <motion.div
            key="downloaded"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="mt-3 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 text-[10.5px] text-[var(--text-secondary)]">
              <Terminal className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" strokeWidth={1.5} />
              <span>
                v{state.version} staged — restart to apply.
              </span>
            </div>
            <Button
              compact
              icon={<RotateCw className="h-3 w-3" strokeWidth={1.5} />}
              onClick={() => void relaunchApp()}
            >
              Restart
            </Button>
          </motion.div>
        )}

        {/* install-mismatch — anti-loop diagnostic (monochrome) */}
        {state.phase === "install-mismatch" && (
          <motion.div
            key="install-mismatch"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="mt-3 flex items-start gap-2"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" strokeWidth={1.5} />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] leading-5 text-[var(--text-secondary)]">
                Update v{state.version} installed to a different path or version mismatch detected
                {state.currentVersion ? ` — this app still reports v${state.currentVersion}` : ""}.
                Check install folder.
              </p>
              <div className="mt-1.5 flex gap-2">
                <Button
                  compact
                  variant="secondary"
                  icon={<RotateCw className="h-3 w-3" strokeWidth={1.5} />}
                  onClick={() => void retryUpdate()}
                >
                  Retry
                </Button>
                <Button
                  compact
                  variant="secondary"
                  icon={<ExternalLink className="h-3 w-3" strokeWidth={1.5} />}
                  onClick={() => void openUrl("https://lunarquest.pages.dev/downloads/")}
                >
                  Downloads
                </Button>
                <Button compact variant="ghost" onClick={dismissUpdate}>
                  Dismiss
                </Button>
              </div>
            </div>
          </motion.div>
        )}

        {/* error */}
        {state.phase === "error" && (
          <motion.div
            key="error"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="mt-3 flex items-start gap-2"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" strokeWidth={1.5} />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] leading-5 text-[var(--text-secondary)]">
                {state.message.slice(0, 200)}
              </p>
              <div className="mt-1.5 flex gap-2">
                <Button
                  compact
                  variant="secondary"
                  icon={<ExternalLink className="h-3 w-3" strokeWidth={1.5} />}
                  onClick={() => void openUrl("https://lunarquest.pages.dev/downloads/")}
                >
                  Downloads
                </Button>
                {state.retryable && (
                  <Button compact variant="ghost" onClick={() => void checkForUpdates()}>
                    Retry
                  </Button>
                )}
                <Button compact variant="ghost" onClick={dismissError}>
                  Dismiss
                </Button>
              </div>
            </div>
          </motion.div>
        )}

        {/* idle / checking — no body content; header row covers it */}
        {(state.phase === "idle" || state.phase === "checking") && (
          <motion.div
            key="idle"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.1 }}
            className="mt-2 text-[10px] text-[var(--text-tertiary)]"
          >
            {isChecking ? "Contacting update server\u2026" : "No recent check."}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dev-only debug toggle to preview and simulate all update states */}
      {isDev && (
        <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">
          <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-[var(--text-tertiary)]">
            <span>Dev state preview</span>
            <span className="font-mono lowercase text-[var(--text-secondary)]">active: {state.phase}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setDevState({ phase: "idle" })}
              className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-tertiary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              idle
            </button>
            <button
              type="button"
              onClick={() => setDevState({ phase: "checking" })}
              className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-tertiary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              checking
            </button>
            <button
              type="button"
              onClick={() =>
                setDevState({
                  phase: "available",
                  version: currentVersion,
                  notes: "• Automated updater pipeline integrated\n• Signed binary distribution\n• Performance enhancements",
                  pubDate: new Date().toISOString(),
                })
              }
              className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-tertiary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              available
            </button>
            <button
              type="button"
              onClick={() =>
                setDevState({
                  phase: "downloading",
                  percent: 64,
                  bytesDownloaded: 28 * 1024 * 1024,
                  totalBytes: 44 * 1024 * 1024,
                  bytesPerSec: 4.2 * 1024 * 1024,
                })
              }
              className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-tertiary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              downloading
            </button>
            <button
              type="button"
              onClick={() => setDevState({ phase: "downloaded", version: currentVersion })}
              className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-tertiary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              downloaded
            </button>
            <button
              type="button"
              onClick={() =>
                setDevState({
                  phase: "not-available",
                  currentVersion,
                })
              }
              className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-tertiary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              not-available
            </button>
            <button
              type="button"
              onClick={() =>
                setDevState({
                  phase: "error",
                  message: "Could not reach update server. Signature verification or network error.",
                  retryable: true,
                })
              }
              className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-tertiary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              error
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
