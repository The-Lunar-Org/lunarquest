import React from "react";
import { HardDrive, Sparkles } from "lucide-react";
import type { LedgerSummary } from "../../types";

interface LocalVaultProps {
  local: LedgerSummary;
  error: boolean;
}

export const LocalVault: React.FC<LocalVaultProps> = ({ local, error }) => (
  <div className="space-y-3">
    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
      {[
        { label: "Local quests", value: local.totalQuests.toLocaleString(), detail: "Lifetime completions" },
        { label: "Local orbs", value: local.totalOrbs.toLocaleString(), detail: "Lifetime local rewards" },
        {
          label: "Local time",
          value: `${Math.floor(local.totalMinutes / 60)}h ${String(local.totalMinutes % 60).padStart(2, "0")}m`,
          detail: "Session execution time",
        },
        {
          label: "Vault entries",
          value: local.entries.length.toLocaleString(),
          detail: error ? "Ledger offline" : "Stored on this device",
        },
      ].map((metric) => (
        <div key={metric.label} className="surface-card rounded-[var(--control-radius)] border border-[var(--border-subtle)] p-3.5">
          <div className="section-label whitespace-nowrap">{metric.label}</div>
          <div className="mt-2 font-mono text-[20px] tabular-nums tracking-[-0.04em] text-[var(--text-primary)]">
            {metric.value}
          </div>
          <div className="mt-1 whitespace-nowrap text-[9px] text-[var(--text-tertiary)]">{metric.detail}</div>
        </div>
      ))}
    </div>

    <div className="surface-card overflow-hidden rounded-[var(--window-radius)] border border-[var(--border-subtle)]">
      {local.entries.length === 0 ? (
        <div className="p-8 text-center">
          <HardDrive className="mx-auto h-8 w-8 text-[var(--text-tertiary)] opacity-50" />
          <h3 className="mt-2 text-[13px] font-semibold text-[var(--text-primary)]">Local vault empty</h3>
          <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-[var(--text-secondary)]">
            Complete any quest from Quests or Video Quests to write your first local ledger entry. This stays on
            this device and never needs the leaderboard.
          </p>
        </div>
      ) : (
        <div className="max-h-[520px] overflow-auto">
          <table className="w-full text-left text-[11px]">
            <thead className="sticky top-0 bg-[var(--surface-sunken)]">
              <tr className="border-b border-[var(--border-subtle)] font-mono text-[8.5px] uppercase tracking-[0.09em] text-[var(--text-tertiary)]">
                <th className="min-w-[160px] px-3 py-2.5 whitespace-nowrap">Game</th>
                <th className="min-w-[140px] px-3 py-2.5 whitespace-nowrap">Completed</th>
                <th className="min-w-[80px] px-3 py-2.5 text-center whitespace-nowrap">Duration</th>
                <th className="min-w-[80px] px-3 py-2.5 text-right whitespace-nowrap">Orbs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {local.entries.map((entry) => (
                <tr key={entry.key} className="hover:bg-[var(--surface-hover)]">
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <HardDrive className="h-3 w-3 shrink-0 text-[var(--text-tertiary)]" />
                      <span className="truncate font-semibold text-[var(--text-primary)]">{entry.gameName}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[var(--text-secondary)] whitespace-nowrap">
                    {new Date(entry.completedAt * 1000).toLocaleString()}
                  </td>
                  <td className="px-3 py-2.5 text-center font-mono tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                    {entry.durationMinutes} min
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">
                      <Sparkles className="h-3 w-3 text-[var(--text-tertiary)]" />
                      {entry.orbs.toLocaleString()}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-3 py-2 font-mono text-[9px] text-[var(--text-tertiary)]">
        <span>{local.entries.length} local records</span>
        <span>100% offline · stored on this device</span>
      </div>
    </div>
  </div>
);
