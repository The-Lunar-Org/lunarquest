import React, { useEffect, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  AlertTriangle,
  ArrowDownCircle,
  Check,
  CheckCircle2,
  DownloadCloud,
  ExternalLink,
  History,
  Power,
  RefreshCw,
  ShieldCheck,
  WifiOff,
} from "lucide-react";
import { Button } from "./ui/Button";
import { Dialog, DialogActions } from "./ui/Dialog";
import type { UseUpdaterReturn } from "../hooks/useUpdater";

interface UpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentVersion: string;
  openChangelog?: () => void;
  updater?: UseUpdaterReturn;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  return `${mb.toFixed(1)} MB`;
}

/**
 * Software Update modal. Three honest states, driven by the real Tauri updater:
 *   1. Up to date (vX.Y.Z) — check() returned no release.
 *   2. Live 1-click Download & Install — signed release with progress bar.
 *   3. Offline / error — the release channel was unreachable, with a real retry
 *      plus a direct link to the public downloads page.
 */
export const UpdateModal: React.FC<UpdateModalProps> = ({
  isOpen,
  onClose,
  currentVersion,
  openChangelog,
  updater,
}) => {
  const state = updater?.state;

  useEffect(() => {
    if (isOpen && updater && state?.phase === "idle") {
      void updater.checkForUpdates();
    }
  }, [isOpen, state?.phase, updater]);

  const phase = state?.phase ?? "idle";
  const checking = phase === "checking";
  const downloading = phase === "downloading";
  const downloaded = phase === "downloaded";
  const available = phase === "available";
  const upToDate = phase === "not-available";
  const errored = phase === "error";
  const mismatch = phase === "install-mismatch";

  const downloadsUrl = "https://lunarquest.pages.dev/downloads/";

  return (
    <Dialog
      open={isOpen}
      onOpenChange={onClose}
      title="Software update"
      description={`Installed build v${currentVersion.replace(/^v/, "")}.`}
      icon={<DownloadCloud className="h-4 w-4" />}
      size="md"
      footer={
        <DialogActions
          leading={
            <button
              type="button"
              onClick={openChangelog}
              className="flex items-center gap-1.5 text-[10px] text-[var(--text-tertiary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <History className="h-3 w-3" />
              Version history
            </button>
          }
          secondary={
            errored ? (
              <Button variant="ghost" onClick={() => void openUrl(downloadsUrl)} icon={<ExternalLink className="h-3.5 w-3.5" />}>
                Downloads page
              </Button>
            ) : null
          }
          primary={
            downloaded ? (
              <Button variant="primary" icon={<Power className="h-3.5 w-3.5" />} onClick={() => void updater?.relaunchApp()}>
                Restart now
              </Button>
            ) : downloading ? (
              <Button disabled>
                {state?.phase === "downloading" ? `${state.percent}%` : "Downloading"}
              </Button>
            ) : (
              <Button onClick={onClose}>Done</Button>
            )
          }
        />
      }
    >
      <div className="min-h-[132px] space-y-4">
        <div className="flex items-center justify-between gap-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-1.5">
          <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--text-tertiary)]">
            Channel · {updater?.channel === "beta" ? "Beta" : "Stable"}
          </span>
          <span className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--text-tertiary)]">
            <ShieldCheck className="h-3 w-3" />
            Minisign verified
          </span>
        </div>

        {/* State 1 — up to date */}
        {upToDate && (
          <div className="flex flex-col items-center justify-center gap-3 py-6 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-sunken)] text-[var(--text-primary)]">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                Up to date (v{currentVersion.replace(/^v/, "")})
              </div>
              <p className="mt-1 text-[10.5px] leading-5 text-[var(--text-secondary)]">
                LunarQuest is officially retired at v3.0.0. No further official updates will be released.
                Any future updates come from community forks — verify source code and checksums carefully before installing.
              </p>
            </div>
            <Button
              compact
              variant="ghost"
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              disabled={checking}
              onClick={() => void updater?.checkForUpdates()}
            >
              Check again
            </Button>
          </div>
        )}

        {/* State 2 — release available / downloading / downloaded */}
        {(available || downloading || downloaded) && (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3 rounded-[var(--control-radius)] border border-[var(--border-strong)] bg-[var(--surface-sunken)] px-3.5 py-3">
              <div className="min-w-0">
                <div className="section-label">
                  {downloaded ? "Ready to install" : "New release"}
                </div>
                <div className="mt-1 font-mono text-[20px] leading-none tracking-tight text-[var(--text-primary)]">
                  v{(state?.phase === "available" || state?.phase === "downloaded"
                    ? state.version
                    : currentVersion
                  ).replace(/^v/, "")}
                </div>
                <div className="mt-1 font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
                  current v{currentVersion.replace(/^v/, "")}
                </div>
              </div>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--text-primary)] text-[var(--text-inverted)]">
                <ArrowDownCircle className="h-4 w-4" />
              </span>
            </div>

            {state?.phase === "available" && state.notes && (
              <div className="max-h-40 overflow-y-auto rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3 text-[10.5px] leading-5 text-[var(--text-secondary)] select-text">
                <div className="section-label mb-1.5">Release notes</div>
                {state.notes}
              </div>
            )}

            {downloading && state?.phase === "downloading" && (
              <div className="space-y-2">
                <div className="h-[6px] overflow-hidden rounded-full bg-[var(--surface-sunken)]">
                  <div
                    className="h-full rounded-full bg-[var(--text-primary)] transition-[width] duration-300"
                    style={{ width: `${Math.max(2, state.percent)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
                  <span>
                    {formatBytes(state.bytesDownloaded)}
                    {state.totalBytes > 0 ? ` / ${formatBytes(state.totalBytes)}` : ""}
                  </span>
                  <span>
                    {state.bytesPerSec > 0 ? `${formatBytes(state.bytesPerSec)}/s` : "starting"}
                  </span>
                </div>
              </div>
            )}

            {!downloaded && !downloading && available && (
              <Button
                variant="primary"
                className="w-full"
                icon={<ArrowDownCircle className="h-4 w-4" />}
                onClick={() => void updater?.downloadAndInstall()}
              >
                Download &amp; Install
              </Button>
            )}

            <p className="text-[9.5px] leading-4 text-[var(--text-tertiary)]">
              The installer is Minisign-verified by the Tauri updater before it is applied. Downloading
              continues in the background while this window stays open.
            </p>
          </div>
        )}

        {/* State 3 — offline / error */}
        {errored && state?.phase === "error" && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-[var(--control-radius)] border border-[color-mix(in_srgb,var(--warning)_40%,var(--border-subtle))] bg-[color-mix(in_srgb,var(--warning)_5%,var(--surface-sunken))] px-3.5 py-3">
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
              <div className="min-w-0">
                <div className="text-[11.5px] font-medium text-[var(--text-primary)]">
                  {/network|unreachable|fetch|connect|timeout/i.test(state.message)
                    ? "Release channel unreachable"
                    : "Update encountered an issue"}
                </div>
                <p className="mt-1 break-words text-[10px] leading-5 text-[var(--text-secondary)]">
                  {state.message}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                icon={<DownloadCloud className="h-3.5 w-3.5" />}
                onClick={() => void openUrl(downloadsUrl)}
              >
                Download Standalone Installer
              </Button>
              <Button
                icon={<RefreshCw className="h-3.5 w-3.5" />}
                disabled={checking}
                onClick={() => void updater?.checkForUpdates()}
              >
                Try again
              </Button>
              <Button
                variant="ghost"
                icon={<Check className="h-3.5 w-3.5" />}
                onClick={() => updater?.dismissError()}
              >
                Dismiss
              </Button>
            </div>
            <p className="text-[9.5px] leading-4 text-[var(--text-tertiary)]">
              Offline or failed updates will not affect your running quests, runners, or local IPC. You can update anytime via the standalone installer.
            </p>
          </div>
        )}

        {/* Anti-loop diagnostic — an install was attempted but the running
            binary is still older, so auto-update prompting is halted. */}
        {mismatch && state?.phase === "install-mismatch" && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-[var(--control-radius)] border border-[var(--border-strong)] bg-[var(--surface-sunken)] px-3.5 py-3">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
              <div className="min-w-0">
                <div className="text-[11.5px] font-medium text-[var(--text-primary)]">
                  Update install mismatch
                </div>
                <p className="mt-1 break-words text-[10px] leading-5 text-[var(--text-secondary)]">
                  Update v{state.version} installed to a different path or version mismatch
                  detected
                  {state.currentVersion ? ` — this app still reports v${state.currentVersion}` : ""}.
                  Check install folder. Automatic update prompts are paused to prevent a loop;
                  reinstall manually from the downloads page if needed.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                icon={<ExternalLink className="h-3.5 w-3.5" />}
                onClick={() => void openUrl(downloadsUrl)}
              >
                Download Standalone Installer
              </Button>
              <Button
                icon={<RefreshCw className="h-3.5 w-3.5" />}
                disabled={checking}
                onClick={() => void (updater?.retryUpdate ? updater.retryUpdate() : updater?.checkForUpdates())}
              >
                Retry update
              </Button>
              <Button variant="ghost" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        )}

        {/* Idle / checking */}
        {(phase === "idle" || checking) && (
          <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
            <span className="h-5 w-5 animate-spin rounded-full border border-[var(--border-strong)] border-t-[var(--text-primary)]" />
            <div className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
              {checking ? "Checking the signed release channel" : "Preparing update check"}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
};
