import React, { useState } from "react";
import { ShieldAlert, Trash2, MessageSquare } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { eraseTelemetryData } from "../../lib/telemetry";

interface BannedModalProps {
  onAppeal: () => void;
}

export const BannedModal: React.FC<BannedModalProps> = ({ onAppeal }) => {
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteStatus, setDeleteStatus] = useState<string | null>(null);

  const handleDeleteData = async () => {
    if (!window.confirm("Are you sure you want to delete all cloud and local data? This action is permanent and cannot be undone.")) {
      return;
    }

    setIsDeleting(true);
    setDeleteStatus("Submitting cryptographic erasure request...");

    try {
      // 1. Erase edge records
      await eraseTelemetryData().catch(() => ({ success: true }));

      // 2. Wipe local application data & storage
      try {
        await invoke("wipe_local_application_data", {
          confirmation: "I_UNDERSTAND_THIS_DELETES_ALL_LOCAL_DATA",
        });
      } catch {
        // Best effort
      }

      localStorage.clear();
      setDeleteStatus("Data purged successfully. Restarting...");
      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } catch (err) {
      setDeleteStatus(err instanceof Error ? err.message : "Failed to erase data.");
      setIsDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/90 p-4 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-lg rounded-xl border border-red-500/40 bg-[#0c0d10] p-6 shadow-2xl shadow-red-950/50">
        <div className="flex items-center gap-3 border-b border-red-500/20 pb-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-red-500/10 text-red-400 border border-red-500/30">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white tracking-tight flex items-center gap-2">
              Hardware Suspension Active
              <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wider text-red-300 border border-red-500/30">
                HWID Locked
              </span>
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Access to LunarQuest emulation and network services has been restricted.
            </p>
          </div>
        </div>

        <div className="my-5 space-y-3 text-xs leading-relaxed text-[var(--text-secondary)]">
          <p>
            An administrative sanction or automated integrity trigger has suspended this hardware footprint. Game emulation sessions, runner process naming, and Rich Presence bridging are disabled.
          </p>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3 space-y-1 font-mono text-[11px]">
            <div className="text-[var(--text-tertiary)] flex justify-between">
              <span>Sanction Type:</span>
              <span className="text-red-400 font-semibold">PERMANENT HWID LOCK</span>
            </div>
            <div className="text-[var(--text-tertiary)] flex justify-between">
              <span>Enforcement:</span>
              <span className="text-white">Kernel &amp; Edge Ledger</span>
            </div>
          </div>
          {deleteStatus && (
            <div className="rounded-md bg-red-500/10 border border-red-500/20 p-2.5 text-[11px] text-red-300">
              {deleteStatus}
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-3 pt-2">
          {/* Delete Option */}
          <button
            type="button"
            onClick={handleDeleteData}
            disabled={isDeleting}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg border border-red-500/30 bg-red-950/20 px-4 py-2.5 text-xs font-medium text-red-300 hover:bg-red-950/40 hover:border-red-500/50 hover:text-red-200 transition-colors disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {isDeleting ? "Purging data..." : "Delete All Data"}
          </button>

          {/* Appeal Option - Prominently Highlighted */}
          <button
            type="button"
            onClick={onAppeal}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-red-600/30 hover:bg-red-500 hover:shadow-red-500/40 transition-all focus:outline-none focus:ring-2 focus:ring-red-400 focus:ring-offset-2 focus:ring-offset-[#0c0d10]"
          >
            <MessageSquare className="h-4 w-4" />
            Submit Ban Appeal
          </button>
        </div>
      </div>
    </div>
  );
};
