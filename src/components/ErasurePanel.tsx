import React, { useState } from "react";
import { Check, Copy, Eye, EyeOff, KeyRound, Trash2 } from "lucide-react";
import {
  eraseLeaderboardData,
  getDeviceId,
  getErasureToken,
  setLeaderboardOptIn,
} from "../lib/telemetry";
import { invoke } from "@tauri-apps/api/core";
import { Button } from "./ui/Button";

interface ErasurePanelProps {
  onErased?: () => void;
  className?: string;
}

const MASK = "••••••••••••••••";

export const ErasurePanel: React.FC<ErasurePanelProps> = ({ onErased, className }) => {
  const [deviceId, setDeviceId] = useState<string>(() => getDeviceId());
  const [erasureToken, setErasureToken] = useState<string>(() => getErasureToken());
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState<"id" | "token" | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [statusTone, setStatusTone] = useState<"neutral" | "success" | "error">("neutral");

  const copyValue = async (kind: "id" | "token", value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 1800);
    } catch {
      setStatus("Clipboard access was denied. Reveal the value and copy it manually.");
      setStatusTone("error");
    }
  };

  const handleErase = async () => {
    if (busy) return;
    setBusy(true);
    setStatus("Sending device-bound erasure request…");
    setStatusTone("neutral");
    try {
      const result = await eraseLeaderboardData();
      setStatus(result.message);
      setStatusTone(result.success ? "success" : "error");
      if (result.success) {
        setLeaderboardOptIn(false);
        // Clear mirrored identifiers from the native settings store as well, so the next launch
        // cannot silently re-associate the device with the erased record.
        try {
          const current = await invoke<Record<string, unknown>>("get_app_settings");
          if (current) {
            await invoke("save_app_settings", {
              settings: {
                ...current,
                deviceId: null,
                erasureToken: null,
                machineUsername: null,
                leaderboardOptIn: false,
              },
            });
          }
        } catch {
          // The edge record is already erased; local cleanup is best-effort.
        }
        setDeviceId(getDeviceId());
        setErasureToken(getErasureToken());
        onErased?.();
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Erasure failed.");
      setStatusTone("error");
    } finally {
      setBusy(false);
    }
  };

  const renderRow = (
    label: string,
    value: string,
    kind: "id" | "token",
    copyLabel: string
  ) => (
    <div className="flex min-w-0 items-center gap-2">
      <span className="w-[92px] shrink-0 font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
        {label}
      </span>
      <code
        className="min-w-0 flex-1 truncate font-mono text-[10px] text-[var(--text-secondary)] select-text"
        title={revealed ? value : "Hidden — press Show to reveal"}
      >
        {revealed ? value : MASK}
      </code>
      <Button
        compact
        variant="ghost"
        icon={copied === kind ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        onClick={() => void copyValue(kind, value)}
      >
        {copied === kind ? "Copied" : copyLabel}
      </Button>
    </div>
  );

  return (
    <div
      className={`space-y-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3 ${className ?? ""}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
          <span className="section-label">Erasure key</span>
        </div>
        <Button
          compact
          variant="ghost"
          icon={revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          aria-pressed={revealed}
          onClick={() => setRevealed((value) => !value)}
        >
          {revealed ? "Hide" : "Show"}
        </Button>
      </div>

      <p className="text-[10px] leading-5 text-[var(--text-secondary)]">
        These anonymous values are generated on this device. They authorize erasure of your public edge
        record; the server stores only one-way salted hashes. Keep them private.
      </p>

      {renderRow("Device ID", deviceId, "id", "Copy Erasure ID")}
      {renderRow("Erasure token", erasureToken, "token", "Copy token")}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button
          compact
          variant="danger"
          disabled={busy}
          icon={<Trash2 className="h-3.5 w-3.5" />}
          onClick={() => void handleErase()}
        >
          {busy ? "Deleting…" : "Delete All Cloud & Local Data"}
        </Button>
        <span className="text-[9.5px] leading-4 text-[var(--text-tertiary)]">
          Erases every per-user edge row and local privacy identifiers. No support ticket required.
        </span>
      </div>

      <p
        role="status"
        aria-live="polite"
        className={`min-h-[14px] text-[9.5px] leading-4 ${
          statusTone === "success"
            ? "text-[var(--success)]"
            : statusTone === "error"
              ? "text-[var(--danger)]"
              : "text-[var(--text-tertiary)]"
        }`}
      >
        {status}
      </p>
    </div>
  );
};
