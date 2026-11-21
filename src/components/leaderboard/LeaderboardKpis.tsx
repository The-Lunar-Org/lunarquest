import React from "react";
import { Activity, Award, Clock, Sparkles, Users } from "lucide-react";
import type { LeaderboardStats } from "../../lib/leaderboardApi";

interface LeaderboardKpisProps {
  stats: LeaderboardStats;
  status: "live" | "in_build" | "offline" | "loading";
}

export const LeaderboardKpis: React.FC<LeaderboardKpisProps> = ({ stats, status }) => {
  const metrics = [
    {
      label: "Total quests",
      value: stats.totalQuests,
      detail: `${stats.desktopQuests} desktop / ${stats.videoQuests} video`,
      icon: Award,
    },
    {
      label: "Orbs claimed",
      value: stats.totalOrbs,
      detail: "Verified rewards unlocked",
      icon: Sparkles,
    },
    {
      label: "Runners",
      value: stats.totalUsers,
      detail: `${stats.desktopRunners} desktop / ${stats.extensionUsers} extension`,
      icon: Users,
    },
    {
      label: "Emulated time",
      value: stats.totalHours,
      suffix: "h",
      detail: "Verified playtime",
      icon: Clock,
    },
  ];

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {metrics.map((metric) => (
          <div
            key={metric.label}
            className="kpi-card surface-card rounded-[var(--control-radius)] border border-[var(--border-subtle)] p-3.5"
            data-spotlight
          >
            <div className="flex items-start justify-between gap-2">
              <span className="section-label whitespace-nowrap">{metric.label}</span>
              <span className="flex h-6 w-6 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]">
                <metric.icon className="h-3.5 w-3.5" />
              </span>
            </div>
            <div className="mt-2 font-mono text-[22px] tabular-nums tracking-[-0.04em] text-[var(--text-primary)]">
              {metric.value.toLocaleString()}
              {metric.suffix || ""}
            </div>
            <div className="mt-1 whitespace-nowrap text-[9px] text-[var(--text-tertiary)]">{metric.detail}</div>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
        <span className="flex items-center gap-1.5">
          <Activity className="h-3 w-3" />
          {status === "live" ? "Live edge totals" : status === "in_build" ? "Ledger in build" : status === "offline" ? "Edge unavailable" : "Connecting"}
        </span>
        <span className="tabular-nums">{stats.activeNow} active now</span>
      </div>
    </div>
  );
};
