/**
 * UpdateToast — floating bottom-right update notification.
 *
 * Design system: pure monochrome (#000, #0A0A0A, #171717, #FFF, #A3A3A3).
 * No accent colors. No emojis. lucide-react icons only.
 * Entrance/exit: framer-motion slide-and-fade from bottom-right.
 */

import React, { useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  Check,
  Download,
  RotateCw,
  X,
} from "lucide-react";
import type { UpdatePhase, UseUpdaterReturn } from "../hooks/useUpdater";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatSpeed(bytesPerSec: number): string {
  return formatBytes(bytesPerSec) + "/s";
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

interface ProgressBarProps {
  percent: number;
}
const ProgressBar: React.FC<ProgressBarProps> = ({ percent }) => (
  <div
    role="progressbar"
    aria-valuenow={percent}
    aria-valuemin={0}
    aria-valuemax={100}
    className="mt-3 h-px w-full overflow-hidden rounded-full bg-white/10"
  >
    <motion.div
      className="h-full bg-white"
      initial={{ width: 0 }}
      animate={{ width: `${percent}%` }}
      transition={{ ease: "linear", duration: 0.3 }}
    />
  </div>
);

interface ActionButtonProps {
  onClick: () => void;
  children: React.ReactNode;
  primary?: boolean;
}
const ActionButton: React.FC<ActionButtonProps> = ({ onClick, children, primary }) =>
  primary ? (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-[3px] border border-white bg-white px-2.5 py-1 font-mono text-[10px] font-medium text-black transition-colors hover:bg-transparent hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/40"
    >
      {children}
    </button>
  ) : (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-[3px] border border-white/15 bg-transparent px-2.5 py-1 font-mono text-[10px] font-medium text-[#A3A3A3] transition-colors hover:border-white/40 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/20"
    >
      {children}
    </button>
  );

// ---------------------------------------------------------------------------
// Toast body for each state
// ---------------------------------------------------------------------------

interface ToastBodyProps extends UseUpdaterReturn {
  state: UpdatePhase;
}

const ToastBody: React.FC<ToastBodyProps> = ({
  state,
  downloadAndInstall,
  relaunchApp,
  dismissError,
  dismissUpdate,
}) => {
  switch (state.phase) {
    case "available":
      return (
        <>
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5">
              <Download className="h-2.5 w-2.5 text-white" strokeWidth={1.5} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold leading-tight text-white">
                Update available
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-[#A3A3A3]">
                v{state.version}
              </p>
            </div>
            <button
              type="button"
              onClick={dismissUpdate}
              aria-label="Dismiss"
              className="ml-1 mt-0.5 shrink-0 text-[#A3A3A3] transition-colors hover:text-white"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>
          {state.notes && (
            <p className="mt-2 line-clamp-2 text-[10px] leading-5 text-[#A3A3A3]">
              {state.notes.replace(/#+\s/g, "").slice(0, 160)}
            </p>
          )}
          <div className="mt-3 flex gap-2">
            <ActionButton primary onClick={() => void downloadAndInstall()}>
              <Download className="h-2.5 w-2.5" strokeWidth={1.5} />
              Download update
            </ActionButton>
            <ActionButton onClick={dismissUpdate}>Later</ActionButton>
          </div>
        </>
      );

    case "downloading":
      return (
        <>
          <div className="flex items-center gap-2.5">
            <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5">
              <RotateCw className="h-2.5 w-2.5 animate-spin text-white" strokeWidth={1.5} />
            </div>
            <p className="text-[11px] font-semibold text-white">Downloading update</p>
          </div>
          <ProgressBar percent={state.percent} />
          <div className="mt-1.5 flex justify-between font-mono text-[9.5px] text-[#A3A3A3]">
            <span>
              {formatBytes(state.bytesDownloaded)}
              {state.totalBytes > 0 ? ` / ${formatBytes(state.totalBytes)}` : ""}
            </span>
            <span>
              {state.percent}% · {formatSpeed(state.bytesPerSec)}
            </span>
          </div>
        </>
      );

    case "downloaded":
      return (
        <>
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5">
              <Check className="h-2.5 w-2.5 text-white" strokeWidth={1.5} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold leading-tight text-white">
                Ready to install
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-[#A3A3A3]">
                v{state.version} staged — restart to apply
              </p>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <ActionButton primary onClick={() => void relaunchApp()}>
              <RotateCw className="h-2.5 w-2.5" strokeWidth={1.5} />
              Restart to apply
            </ActionButton>
          </div>
        </>
      );

    case "error":
      return (
        <>
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5">
              <AlertCircle className="h-2.5 w-2.5 text-white" strokeWidth={1.5} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold leading-tight text-white">
                Update failed
              </p>
              <p className="mt-0.5 text-[10px] leading-5 text-[#A3A3A3]">
                {state.message.slice(0, 120)}
              </p>
            </div>
            <button
              type="button"
              onClick={dismissError}
              aria-label="Dismiss error"
              className="ml-1 mt-0.5 shrink-0 text-[#A3A3A3] transition-colors hover:text-white"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>
          {state.message.includes("minisign") ? (
            <div className="mt-3 flex items-center gap-2">
              <a
                href="https://lunarquest.pages.dev/releases/latest"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-[3px] border border-white bg-white px-2.5 py-1 font-mono text-[10px] font-medium text-black transition-colors hover:bg-transparent hover:text-white"
              >
                Download Direct
              </a>
              <ActionButton onClick={dismissError}>Dismiss</ActionButton>
            </div>
          ) : (
            state.retryable && (
              <div className="mt-3">
                <ActionButton onClick={dismissError}>Dismiss</ActionButton>
              </div>
            )
          )}
        </>
      );

    default:
      return null;
  }
};

// ---------------------------------------------------------------------------
// Visibility predicate
// ---------------------------------------------------------------------------

function isVisible(state: UpdatePhase): boolean {
  return ["available", "downloading", "downloaded", "error"].includes(state.phase);
}

// ---------------------------------------------------------------------------
// UpdateToast
// ---------------------------------------------------------------------------

export type UpdateToastProps = UseUpdaterReturn;

export const UpdateToast: React.FC<UpdateToastProps> = (props) => {
  const visible = isVisible(props.state);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="update-toast"
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 24, x: 8 }}
          animate={{ opacity: 1, y: 0, x: 0 }}
          exit={{ opacity: 0, y: 16, x: 8 }}
          transition={{ type: "spring", damping: 28, stiffness: 320 }}
          className="fixed bottom-5 right-5 z-[9999] w-[300px] rounded-[6px] border border-white/8 bg-[#0A0A0A] p-3.5 shadow-[0_0_0_1px_rgba(255,255,255,0.03),0_8px_32px_rgba(0,0,0,0.6)]"
          style={{ backdropFilter: "blur(12px)" }}
        >
          <ToastBody {...props} />
        </motion.div>
      )}
    </AnimatePresence>
  );
};
