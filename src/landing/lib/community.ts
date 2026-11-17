import { useEffect, useState } from "react";

export type CommunityStatus = "loading" | "live" | "building" | "offline";

export interface CommunityStats {
  totalUsers: number;
  totalOrbs: number;
  totalQuests: number;
  totalHours: number;
  activeNow: number;
  status: CommunityStatus;
}

const INITIAL_STATS: CommunityStats = {
  totalUsers: 0,
  totalOrbs: 0,
  totalQuests: 0,
  totalHours: 0,
  activeNow: 0,
  status: "loading",
};

const STAT_ENDPOINTS = ["/api/stats", "https://lunarquest-leaderboard.pages.dev/api/stats"];

export function useCommunityStats(): CommunityStats {
  const [stats, setStats] = useState<CommunityStats>(INITIAL_STATS);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let resolved = false;

    const timeout = window.setTimeout(() => {
      if (!active || resolved) return;
      setStats((current) => ({ ...current, status: "offline" }));
      controller.abort();
    }, 2600);

    const loadStats = async () => {
      for (const endpoint of STAT_ENDPOINTS) {
        try {
          const response = await fetch(endpoint, {
            headers: { Accept: "application/json" },
            signal: controller.signal,
          });
          if (!response.ok) continue;

          const payload = await response.json();
          if (!active || !payload?.success || !payload?.stats) continue;

          resolved = true;
          window.clearTimeout(timeout);

          const next = payload.stats;
          setStats({
            totalUsers: Number(next.totalUsers) || 0,
            totalOrbs: Number(next.totalOrbs) || 0,
            totalQuests: Number(next.totalQuests) || 0,
            totalHours: Number(next.totalHours) || 0,
            activeNow: Number(next.activeNow) || 0,
            status: payload.leaderboardStatus === "in_build" ? "building" : "live",
          });
          return;
        } catch {
          continue;
        }
      }
    };

    loadStats();

    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  return stats;
}
