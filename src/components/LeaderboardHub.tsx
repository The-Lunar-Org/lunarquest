import React, { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Award,
  CheckCircle2,
  Clock,
  HardDrive,
  Laptop,
  Layers,
  Lock,
  Puzzle,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sparkles,
  Trophy,
} from "lucide-react";
import { CommunityLeaderboardStats, LeaderboardUser, LedgerSummary } from "../types";
import { getSavedHandle, isLeaderboardOptedIn, LEADERBOARD_API_ORIGIN, setLeaderboardOptIn } from "../lib/telemetry";
import { ErasurePanel } from "./ErasurePanel";
import { Button } from "./ui/Button";
import { Input, Select } from "./ui/Input";
import { SearchInput } from "./ui/SearchInput";
import { SegmentedControl } from "./ui/SegmentedControl";

const EMPTY_STATS: CommunityLeaderboardStats = {
  totalUsers: 0,
  desktopRunners: 0,
  extensionUsers: 0,
  totalQuests: 0,
  totalHours: 0,
  totalOrbs: 0,
  activeNow: 0,
};

type LeaderboardStatus = "loading" | "live" | "building" | "offline";
type PlatformFilter = "all" | "Desktop" | "Extension";
type SortBy = "quests" | "orbs" | "minutes";

interface RawLeaderboardUser {
  id?: string;
  display_name?: string;
  total_quests?: number;
  total_minutes?: number;
  total_orbs?: number;
  platform?: string;
  favorite_game?: string;
}

interface RawLeaderboardResponse {
  success?: boolean;
  users?: RawLeaderboardUser[];
}

interface RawStatsResponse {
  success?: boolean;
  leaderboardStatus?: string;
  stats?: {
    totalUsers?: number;
    desktopRunners?: number;
    extensionUsers?: number;
    totalQuests?: number;
    totalHours?: number;
    totalOrbs?: number;
    activeNow?: number;
  };
}

const LedgerEmptyState: React.FC<{
  status: LeaderboardStatus;
  isLoading: boolean;
  filtered: boolean;
  onRetry: () => void;
}> = ({ status, isLoading, filtered, onRetry }) => {
  const message =
    status === "offline"
      ? "Edge ledger offline. No cached or synthetic records are substituted."
      : status === "building"
        ? "Leaderboard ingestion is in build. No synthetic records are displayed."
        : filtered
          ? "No verified records match the current filter."
          : "No verified community records are available yet.";

  return (
    <div className="ledger-empty relative overflow-hidden" role="status" aria-live="polite">
      <div className="ledger-empty-grid absolute inset-0 opacity-70" aria-hidden="true" />
      <div className="relative z-10 px-4 py-5 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--warning)]" />
              <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
                {status === "offline" ? "Offline state" : status === "building" ? "In build" : "Empty ledger"}
              </span>
            </div>
            <p className="mt-1.5 max-w-xl text-[11px] leading-5 text-[var(--text-secondary)]">{message}</p>
          </div>
          <Button
            compact
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />}
            disabled={isLoading}
            onClick={onRetry}
          >
            {isLoading ? "Retrying" : "Retry edge sync"}
          </Button>
        </div>

        <div className="mt-4 overflow-x-auto rounded-[var(--control-radius)] border border-[var(--border-subtle)]">
          <div className="grid grid-cols-[38px_minmax(140px,1.3fr)_100px_80px_90px] items-center gap-3 border-b border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2 font-mono text-[8px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
            <span>Rank</span>
            <span>Runner</span>
            <span>Platform</span>
            <span>Quests</span>
            <span>Orbs</span>
          </div>
          {Array.from({ length: 5 }, (_, index) => (
            <div
              key={index}
              className="grid grid-cols-[38px_minmax(140px,1.3fr)_100px_80px_90px] items-center gap-3 border-b border-[var(--border-subtle)] px-3 py-2.5 last:border-b-0"
              style={{ opacity: 1 - index * 0.12 }}
            >
              <span className="font-mono text-[9px] text-[var(--text-tertiary)]">#{index + 1}</span>
              <span className="flex items-center gap-2">
                <span className="h-6 w-6 rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)]" />
                <span className="h-1.5 w-24 rounded-full bg-[var(--border-strong)]" />
              </span>
              <span className="h-4 w-14 rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)]" />
              <span className="font-mono text-[9px] text-[var(--text-tertiary)]">—</span>
              <span className="font-mono text-[9px] text-[var(--text-tertiary)]">—</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const LeaderboardHub: React.FC = () => {
  const [users, setUsers] = useState<LeaderboardUser[]>([]);
  const [stats, setStats] = useState<CommunityLeaderboardStats>(EMPTY_STATS);
  const [leaderboardStatus, setLeaderboardStatus] = useState<LeaderboardStatus>("loading");
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortBy>("quests");
  const [isLoading, setIsLoading] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState(new Date());
  const [optedIn, setOptedIn] = useState(isLeaderboardOptedIn);
  const [consentChecked, setConsentChecked] = useState(isLeaderboardOptedIn);
  const [handle, setHandle] = useState(getSavedHandle);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [localLedger, setLocalLedger] = useState<LedgerSummary | null>(null);
  const [localLedgerError, setLocalLedgerError] = useState(false);

  const flashSaved = () => {
    setSaveSuccess(true);
    window.setTimeout(() => setSaveSuccess(false), 2200);
  };

  // Charter §4 / GDPR Art. 6(1)(a): consent must be an explicit, affirmative act.
  const consentText =
    "I agree to share my public alias, platform, and completed quest statistics on the public LunarQuest leaderboard.";

  const toggleOptIn = (enabled: boolean) => {
    if (enabled && !consentChecked) return;
    setOptedIn(enabled);
    if (!enabled) setConsentChecked(false);
    setLeaderboardOptIn(enabled, handle);
    flashSaved();
  };

  const saveHandle = (event: React.FormEvent) => {
    event.preventDefault();
    setLeaderboardOptIn(optedIn, handle);
    flashSaved();
  };

  const fetchEdgeLeaderboard = async () => {
    setIsLoading(true);
    try {
      const hosts = [LEADERBOARD_API_ORIGIN];
      let loaded = false;

      for (const host of hosts) {
        try {
          const [leaderboardResponse, statsResponse] = await Promise.all([
            fetch(`${host}/api/leaderboard`),
            fetch(`${host}/api/stats`),
          ]);
          if (!leaderboardResponse.ok || !statsResponse.ok) continue;

          const leaderboardData = (await leaderboardResponse.json()) as RawLeaderboardResponse;
          const statsData = (await statsResponse.json()) as RawStatsResponse;

          if (leaderboardData.success && Array.isArray(leaderboardData.users)) {
            const mappedUsers: LeaderboardUser[] = leaderboardData.users.map((user) => ({
              id: String(user.id ?? ""),
              displayName: String(user.display_name || "Astronaut Runner")
                .replace(/#\d+$/, "")
                .replace(/[_-]([a-zA-Z0-9]+)$/, " $1")
                .replace(/([a-z])([A-Z])/g, "$1 $2")
                .trim(),
              totalQuests: Number(user.total_quests) || 0,
              totalMinutes: Number(user.total_minutes) || 0,
              totalOrbs: Number(user.total_orbs) || 0,
              platform: String(user.platform || "").toLowerCase().includes("extension") ? "Extension" : "Desktop",
              favoriteGame: String(user.favorite_game || "General Quests"),
            }));
            setUsers(mappedUsers);
          }

          if (statsData.success && statsData.stats) {
            setStats({
              totalUsers: Number(statsData.stats.totalUsers) || 0,
              desktopRunners: Number(statsData.stats.desktopRunners) || 0,
              extensionUsers: Number(statsData.stats.extensionUsers) || 0,
              totalQuests: Number(statsData.stats.totalQuests) || 0,
              totalHours: Number(statsData.stats.totalHours) || 0,
              totalOrbs: Number(statsData.stats.totalOrbs) || 0,
              activeNow: Number(statsData.stats.activeNow) || 0,
            });
            setLeaderboardStatus(statsData.leaderboardStatus === "in_build" ? "building" : "live");
          }

          loaded = true;
          break;
        } catch {
          // Try the next edge host.
        }
      }

      if (!loaded) setLeaderboardStatus("offline");
      setLastRefreshed(new Date());
    } finally {
      setIsLoading(false);
    }
  };

  const refreshLocalLedger = async () => {
    try {
      const summary = await invoke<LedgerSummary>("get_local_ledger");
      setLocalLedger(summary);
      setLocalLedgerError(false);
    } catch {
      setLocalLedgerError(true);
    }
  };

  useEffect(() => {
    void fetchEdgeLeaderboard();
    void refreshLocalLedger();
  }, []);

  const filteredUsers = useMemo(() => {
    const result = users.filter((user) => {
      const matchesPlatform = platformFilter === "all" || user.platform === platformFilter;
      const query = searchQuery.toLowerCase();
      return (
        matchesPlatform &&
        (!query ||
          user.displayName.toLowerCase().includes(query) ||
          user.favoriteGame.toLowerCase().includes(query))
      );
    });

    result.sort((a, b) => {
      if (sortBy === "orbs") return b.totalOrbs - a.totalOrbs;
      if (sortBy === "minutes") return b.totalMinutes - a.totalMinutes;
      return b.totalQuests - a.totalQuests;
    });

    return result.map((user, index) => ({ ...user, rank: index + 1 }));
  }, [platformFilter, searchQuery, sortBy, users]);

  const localMode = leaderboardStatus === "offline" || leaderboardStatus === "building";
  const hasStats = leaderboardStatus === "live";
  const local = localLedger ?? { totalQuests: 0, totalMinutes: 0, totalOrbs: 0, entries: [] };
  const metricFallback = localMode ? "Local ledger" : "Awaiting verified records";
  const statusLabel = localMode
    ? "Local vault"
    : leaderboardStatus === "live"
      ? "Live"
      : leaderboardStatus === "loading"
        ? "Connecting"
        : "Offline";

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="flex items-center gap-2 text-[18px] font-semibold tracking-tight text-[var(--text-primary)]">
              <Trophy className="h-4 w-4 text-[var(--text-tertiary)]" />
              {localMode ? "Personal local vault" : "Community leaderboard"}
            </h1>
            <span className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[8.5px] uppercase text-[var(--text-tertiary)]">
              {statusLabel}
            </span>
            {localMode && (
              <span className="flex items-center gap-1 rounded-full border border-[color-mix(in_srgb,var(--success)_40%,var(--border-subtle))] px-1.5 py-0.5 font-mono text-[8.5px] uppercase text-[var(--success)]">
                <HardDrive className="h-3 w-3" />
                Local Ledger Active
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            {localMode
              ? "The cloud board is unreachable. Lifetime stats below come from this device and never need a server."
              : "Verified aggregate quest records. No synthetic entries are displayed."}
          </p>
        </div>
        <Button
          icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />}
          disabled={isLoading}
          onClick={() => {
            void fetchEdgeLeaderboard();
            void refreshLocalLedger();
          }}
        >
          {isLoading ? "Refreshing" : "Refresh"}
        </Button>
      </header>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_310px]">
        <div className="surface-card flex items-start gap-3 rounded-[var(--control-radius)] p-3.5" data-spotlight>
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" />
          <div>
            <div className="text-[11px] font-medium text-[var(--text-primary)]">Privacy-first records</div>
            <p className="mt-1 text-[10px] leading-5 text-[var(--text-secondary)]">
              Public handles and quest totals only. Discord snowflakes, discriminators, profile URLs, IP-derived
              locations, and activity schedules are excluded.
            </p>
          </div>
        </div>

        <div className="surface-card rounded-[var(--control-radius)] p-3.5" data-spotlight>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {optedIn ? (
                <Shield className="h-4 w-4 text-[var(--success)]" />
              ) : (
                <Lock className="h-4 w-4 text-[var(--text-tertiary)]" />
              )}
              <span className="text-[10.5px] font-medium text-[var(--text-primary)]">
                {optedIn ? "Telemetry opted in" : "Telemetry off"}
              </span>
              {saveSuccess && (
                <span className="flex items-center gap-1 font-mono text-[8.5px] text-[var(--success)]">
                  <CheckCircle2 className="h-3 w-3" />
                  Saved
                </span>
              )}
            </div>
            <Button
              compact
              variant={optedIn ? "danger" : "primary"}
              disabled={!optedIn && !consentChecked}
              onClick={() => toggleOptIn(!optedIn)}
            >
              {optedIn ? "Withdraw" : "Opt in"}
            </Button>
          </div>
          {!optedIn && (
            <label className="mt-2.5 flex items-start gap-2 text-[10px] leading-5 text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(event) => setConsentChecked(event.target.checked)}
                className="mt-1 h-3.5 w-3.5 shrink-0 accent-[var(--accent)]"
              />
              <span>{consentText}</span>
            </label>
          )}
          {optedIn && (
            <form onSubmit={saveHandle} className="mt-2.5 flex gap-1.5">
              <Input
                value={handle}
                onChange={(event) => setHandle(event.target.value)}
                maxLength={32}
                className="font-mono"
                aria-label="Public handle"
              />
              <Button type="submit" compact>
                Save
              </Button>
            </form>
          )}
        </div>
      </div>

      <ErasurePanel
        onErased={() => {
          setOptedIn(false);
          setConsentChecked(false);
        }}
      />

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {(localMode
          ? [
              {
                label: "Total quests",
                value: local.totalQuests.toLocaleString(),
                icon: Award,
                detail: "Local completions",
              },
              {
                label: "Orbs claimed",
                value: local.totalOrbs.toLocaleString(),
                icon: Sparkles,
                detail: "Local rewards",
              },
              {
                label: "Emulated time",
                value: `${Math.floor(local.totalMinutes / 60)}h ${local.totalMinutes % 60}m`,
                icon: Clock,
                detail: "Lifetime sessions",
              },
              {
                label: "Vault entries",
                value: local.entries.length.toLocaleString(),
                icon: HardDrive,
                detail: localLedgerError ? "Ledger unavailable" : "Stored on this device",
              },
            ]
          : [
              {
                label: "Total quests",
                value: hasStats ? stats.totalQuests.toLocaleString() : "—",
                icon: Award,
                detail: hasStats ? "Verified completions" : metricFallback,
              },
              {
                label: "Orbs claimed",
                value: hasStats ? stats.totalOrbs.toLocaleString() : "—",
                icon: Sparkles,
                detail: hasStats ? "Community rewards" : metricFallback,
              },
              {
                label: "Active runners",
                value: hasStats ? stats.totalUsers.toLocaleString() : "—",
                icon: Layers,
                detail: hasStats
                  ? `${stats.desktopRunners} desktop / ${stats.extensionUsers} extension`
                  : metricFallback,
              },
              {
                label: "Emulated time",
                value: hasStats ? `${stats.totalHours}h` : "—",
                icon: Clock,
                detail: hasStats ? "Cumulative sessions" : metricFallback,
              },
            ]
        ).map((metric) => (
          <div key={metric.label} className="kpi-card surface-card rounded-[var(--control-radius)] p-3.5" data-spotlight>
            <div className="relative z-10 flex items-start justify-between gap-2">
              <span className="section-label">{metric.label}</span>
              <span className="flex h-6 w-6 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-tertiary)]">
                <metric.icon className="h-3.5 w-3.5" />
              </span>
            </div>
            <div className="relative z-10 mt-2 font-mono text-[22px] tabular-nums tracking-[-0.04em] text-[var(--text-primary)]">
              {metric.value}
            </div>
            <div className="relative z-10 mt-1 text-[9px] text-[var(--text-tertiary)]">{metric.detail}</div>
          </div>
        ))}
      </div>

      {!localMode && (
        <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
          <SegmentedControl
            ariaLabel="Platform filter"
            value={platformFilter}
            onChange={setPlatformFilter}
            options={[
              { value: "all", label: "All platforms" },
              { value: "Desktop", label: "Desktop", icon: <Laptop className="h-3.5 w-3.5" /> },
              { value: "Extension", label: "Extension", icon: <Puzzle className="h-3.5 w-3.5" /> },
            ]}
          />
          <div className="flex w-full items-center gap-2 xl:w-auto">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search name or game"
              ariaLabel="Search leaderboard"
              wrapperClassName="min-w-0 flex-1 sm:w-56 sm:flex-none"
            />
            <div className="w-[132px] shrink-0">
              <Select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value as SortBy)}
                aria-label="Sort leaderboard"
                className="w-full"
              >
                <option value="quests">Most quests</option>
                <option value="orbs">Most orbs</option>
                <option value="minutes">Most time</option>
              </Select>
            </div>
          </div>
        </div>
      )}

      <div className="surface-card overflow-hidden rounded-[var(--window-radius)]" data-spotlight>
        {localMode ? (
          local.entries.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <HardDrive className="mx-auto h-5 w-5 text-[var(--text-tertiary)]" />
              <div className="mt-2 text-[12px] font-medium text-[var(--text-primary)]">Local vault ready</div>
              <p className="mx-auto mt-1 max-w-md text-[10.5px] leading-5 text-[var(--text-secondary)]">
                Completed quests are recorded on this device. Run a quest session and it will appear here —
                no server or sign-in required.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[10.5px]">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-sunken)] font-mono text-[8.5px] uppercase tracking-[0.09em] text-[var(--text-tertiary)]">
                    <th className="px-3 py-2.5">Game</th>
                    <th className="px-3 py-2.5">Completed</th>
                    <th className="px-3 py-2.5 text-center">Duration</th>
                    <th className="px-3 py-2.5 text-right">Orbs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {local.entries.map((entry) => (
                    <tr key={entry.key} className="transition-colors hover:bg-[var(--surface-hover)]">
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)]">
                            <HardDrive className="h-3 w-3 text-[var(--text-secondary)]" />
                          </span>
                          <span className="truncate font-medium text-[var(--text-primary)]">{entry.gameName}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[var(--text-secondary)]">
                        {new Date(entry.completedAt * 1000).toLocaleDateString()}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono text-[var(--text-secondary)]">
                        {entry.durationMinutes}m
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-[var(--text-secondary)]">
                        {entry.orbs.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : filteredUsers.length === 0 ? (
          <LedgerEmptyState
            status={leaderboardStatus}
            isLoading={isLoading}
            filtered={Boolean(searchQuery) || platformFilter !== "all"}
            onRetry={() => void fetchEdgeLeaderboard()}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[10.5px]">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-sunken)] font-mono text-[8.5px] uppercase tracking-[0.09em] text-[var(--text-tertiary)]">
                  <th className="w-12 px-3 py-2.5 text-center">Rank</th>
                  <th className="px-3 py-2.5">Runner</th>
                  <th className="px-3 py-2.5">Platform</th>
                  <th className="px-3 py-2.5 text-center">Quests</th>
                  <th className="px-3 py-2.5">Time</th>
                  <th className="px-3 py-2.5">Orbs</th>
                  <th className="px-3 py-2.5">Featured game</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredUsers.map((user) => (
                  <tr key={user.id} className="transition-colors hover:bg-[var(--surface-hover)]">
                    <td className="px-3 py-2.5 text-center">
                      <span
                        className={`inline-flex min-w-6 items-center justify-center rounded border px-1 py-0.5 font-mono text-[9px] ${
                          (user.rank ?? 0) <= 3
                            ? "border-[var(--border-strong)] bg-[var(--surface-sunken)] text-[var(--text-primary)]"
                            : "border-transparent text-[var(--text-tertiary)]"
                        }`}
                      >
                        {user.rank}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)]">
                          {user.platform === "Extension" ? (
                            <Puzzle className="h-3 w-3 text-[var(--text-secondary)]" />
                          ) : (
                            <Laptop className="h-3 w-3 text-[var(--text-secondary)]" />
                          )}
                        </span>
                        <span className="truncate font-medium text-[var(--text-primary)]">{user.displayName}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[8.5px] text-[var(--text-tertiary)]">
                        {user.platform === "Extension" ? "extension" : "desktop"}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-center font-mono text-[var(--text-primary)]">{user.totalQuests}</td>
                    <td className="px-3 py-2.5 font-mono text-[var(--text-secondary)]">
                      {Math.floor(user.totalMinutes / 60)}h {user.totalMinutes % 60}m
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[var(--text-secondary)]">
                      {user.totalOrbs.toLocaleString()}
                    </td>
                    <td className="max-w-[180px] truncate px-3 py-2.5 text-[var(--text-secondary)]">{user.favoriteGame}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-col gap-1 border-t border-[var(--border-subtle)] px-3 py-2 font-mono text-[9px] text-[var(--text-tertiary)] sm:flex-row sm:items-center sm:justify-between">
          <span>
            {localMode
              ? `${local.entries.length} local completions`
              : `${filteredUsers.length} of ${users.length} verified records`}
          </span>
          <span>
            {localMode
              ? "Local ledger · no server dependency"
              : `Synced ${lastRefreshed.toLocaleTimeString()}`}
          </span>
        </div>
      </div>
    </div>
  );
};
