import React from "react";
import { Award, Laptop, Puzzle, Sparkles, Trophy, User } from "lucide-react";
import type { LeaderboardRow } from "../../lib/leaderboardApi";
import { Button } from "../ui/Button";

interface RankingsTableProps {
  rows: LeaderboardRow[];
  currentHandle: string;
  loading: boolean;
  hasMore: boolean;
  status: "live" | "in_build" | "offline" | "loading";
  onLoadMore: () => void;
  onRefresh: () => void;
}

const initials = (value: string): string =>
  String(value || "LQ")
    .replace(/[^a-z0-9]/gi, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "LQ";

const PodiumCard: React.FC<{ row?: LeaderboardRow; rank: number }> = ({ row, rank }) => {
  const primary = rank === 1;
  return (
    <article
      className={`surface-card relative overflow-hidden rounded-[var(--control-radius)] border p-4 ${
        primary
          ? "border-[var(--text-primary)] bg-[var(--surface-active)] sm:-translate-y-1"
          : "border-[var(--border-subtle)] bg-[var(--surface-raised)]"
      }`}
      data-spotlight
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
          <Trophy className="h-3 w-3" />
          Rank {String(rank).padStart(2, "0")}
        </span>
        <span className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[8px] uppercase text-[var(--text-tertiary)]">
          {row?.platform || "Open"}
        </span>
      </div>
      <div className="mt-3 flex items-center gap-2.5">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[7px] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
          {row ? initials(row.displayName) : "—"}
        </span>
        <div className="min-w-0">
          <h3 className="truncate font-mono text-[13px] font-semibold text-[var(--text-primary)]">
            {row ? `@${row.displayName}` : "Open slot"}
          </h3>
          <p className="truncate text-[9.5px] text-[var(--text-tertiary)]">
            {row?.favoriteGame || "Awaiting verified runner"}
          </p>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 font-mono text-[10px] text-[var(--text-secondary)]">
        <span>
          <strong className="text-[var(--text-primary)]">{row?.totalQuests ?? 0}</strong> quests
        </span>
        <span className="flex items-center gap-1 text-[var(--text-primary)]">
          <Sparkles className="h-3 w-3 text-[var(--text-tertiary)]" />
          {(row?.totalOrbs ?? 0).toLocaleString()}
        </span>
      </div>
    </article>
  );
};

export const RankingsTable: React.FC<RankingsTableProps> = ({
  rows,
  currentHandle,
  loading,
  hasMore,
  status,
  onLoadMore,
  onRefresh,
}) => {
  const podium = rows.slice(0, 3);
  const cleanHandle = currentHandle.toLowerCase();

  return (
    <div className="space-y-3">
      <div className="grid gap-2.5 sm:grid-cols-3">
        <PodiumCard row={podium[1]} rank={2} />
        <PodiumCard row={podium[0]} rank={1} />
        <PodiumCard row={podium[2]} rank={3} />
      </div>

      <div className="surface-card overflow-hidden rounded-[var(--window-radius)] border border-[var(--border-subtle)]">
        {rows.length === 0 && loading ? (
          <div className="divide-y divide-[var(--border-subtle)]" role="status" aria-label="Loading verified records">
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="flex items-center gap-3 px-3 py-3">
                <span className="skeleton-block h-4 w-8 rounded" />
                <span className="skeleton-block h-4 flex-1 rounded" />
                <span className="skeleton-block hidden h-4 w-20 rounded sm:block" />
                <span className="skeleton-block h-4 w-16 rounded" />
              </div>
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center">
            <Trophy className="mx-auto h-8 w-8 text-[var(--text-tertiary)] opacity-50" />
            <h3 className="mt-2 text-[13px] font-semibold text-[var(--text-primary)]">
              {status === "offline" ? "Cloud leaderboard unreachable" : "Awaiting verified records"}
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-[var(--text-secondary)]">
              {status === "offline"
                ? "Check your connection or Cloudflare edge availability. Your local vault remains available offline."
                : "Opt in from Privacy and complete a quest. Nothing is seeded or substituted."}
            </p>
            <div className="mt-4 flex justify-center">
              <Button compact onClick={onRefresh}>
                Sync with edge
              </Button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-sunken)] font-mono text-[8.5px] uppercase tracking-[0.09em] text-[var(--text-tertiary)]">
                  <th className="w-12 px-3 py-2.5 text-center whitespace-nowrap">Rank</th>
                  <th className="min-w-[160px] px-3 py-2.5 whitespace-nowrap">Runner</th>
                  <th className="min-w-[90px] px-3 py-2.5 whitespace-nowrap">Platform</th>
                  <th className="min-w-[70px] px-3 py-2.5 text-center whitespace-nowrap">Quests</th>
                  <th className="min-w-[80px] px-3 py-2.5 whitespace-nowrap">Time</th>
                  <th className="min-w-[90px] px-3 py-2.5 whitespace-nowrap">Orbs</th>
                  <th className="min-w-[130px] px-3 py-2.5 whitespace-nowrap">Featured</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {rows.map((row, index) => {
                  const isCurrent = cleanHandle && row.displayName.toLowerCase() === cleanHandle;
                  return (
                    <tr
                      key={row.id}
                      className={`row-enter transition-colors hover:bg-[var(--surface-hover)] ${
                        isCurrent ? "bg-[var(--surface-active)]" : ""
                      }`}
                    >
                      <td className="px-3 py-2.5 text-center font-mono text-[9px] tabular-nums text-[var(--text-tertiary)] whitespace-nowrap">
                        {String(index + 1).padStart(2, "0")}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] font-mono text-[8px] text-[var(--text-secondary)]">
                            {initials(row.displayName)}
                          </span>
                          <span className="truncate font-semibold text-[var(--text-primary)]">@{row.displayName}</span>
                          {isCurrent && (
                            <span className="rounded border border-[var(--border-strong)] px-1 py-0.2 font-mono text-[7.5px] uppercase tracking-[0.08em] text-[var(--text-primary)]">
                              You
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[8.5px] text-[var(--text-tertiary)]">
                          {row.platform === "Extension" ? <Puzzle className="h-3 w-3" /> : <Laptop className="h-3 w-3" />}
                          {row.platform}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-semibold tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                        {row.totalQuests}
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                        {Math.floor(row.totalMinutes / 60)}h {String(row.totalMinutes % 60).padStart(2, "0")}m
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums font-semibold text-[var(--text-primary)] whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Sparkles className="h-3 w-3 text-[var(--text-tertiary)]" />
                          {row.totalOrbs.toLocaleString()}
                        </span>
                      </td>
                      <td className="max-w-[200px] truncate px-3 py-2.5 text-[var(--text-secondary)] whitespace-nowrap">
                        <span className="rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-1.5 py-0.5 text-[10px]">
                          {row.favoriteGame}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-col gap-2 border-t border-[var(--border-subtle)] px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
          <span className="font-mono text-[9px] text-[var(--text-tertiary)]">
            {rows.length} verified record{rows.length === 1 ? "" : "s"}
            {hasMore ? " · more available" : ""}
          </span>
          <div className="flex items-center gap-1.5">
            {hasMore && (
              <Button compact variant="secondary" disabled={loading} onClick={onLoadMore}>
                {loading ? "Loading" : "Load more"}
              </Button>
            )}
            <Button compact variant="ghost" disabled={loading} onClick={onRefresh}>
              Refresh
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
