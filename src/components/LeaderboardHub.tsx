import React, { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Award,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Globe2,
  HardDrive,
  Laptop,
  Layers,
  Lock,
  Medal,
  Puzzle,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
  Users,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { CommunityLeaderboardStats, LeaderboardUser, LedgerSummary } from "../types";
import {
  getSavedHandle,
  isLeaderboardOptedIn,
  LEADERBOARD_API_ORIGIN,
  setLeaderboardOptIn,
  getMachineUsername,
  updateMachineUsername,
} from "../lib/telemetry";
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

/** Monochrome count-up for edge totals. Respects the reduced-motion preference. */
const AnimatedNumber: React.FC<{ value: number; suffix?: string }> = ({ value, suffix = "" }) => {
  const [display, setDisplay] = useState(value);
  const previous = useRef(value);

  useEffect(() => {
    const from = previous.current;
    const to = value;
    previous.current = value;
    if (from === to) {
      setDisplay(to);
      return;
    }
    const reduced =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.reducedMotion === "reduce";
    if (reduced) {
      setDisplay(to);
      return;
    }
    const started = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - started) / 520);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(from + (to - from) * eased));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return (
    <>
      {display.toLocaleString()}
      {suffix}
    </>
  );
};

type LeaderboardStatus = "loading" | "live" | "building" | "offline";
type ActiveTab = "community" | "vault";
type PlatformFilter = "all" | "Desktop" | "Extension";
type SortBy = "quests" | "orbs" | "minutes";

interface RawLeaderboardUser {
  id?: string;
  display_name?: string;
  username?: string;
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

export const LeaderboardHub: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>("community");
  const [users, setUsers] = useState<LeaderboardUser[]>([]);
  const [stats, setStats] = useState<CommunityLeaderboardStats>(EMPTY_STATS);
  const [leaderboardStatus, setLeaderboardStatus] = useState<LeaderboardStatus>("loading");
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortBy>("quests");
  const [isLoading, setIsLoading] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState(new Date());

  // Privacy drawer state
  const [showPrivacyTray, setShowPrivacyTray] = useState(false);
  const [optedIn, setOptedIn] = useState(isLeaderboardOptedIn);
  const [consentChecked, setConsentChecked] = useState(isLeaderboardOptedIn);
  const [handle, setHandle] = useState(getMachineUsername);
  const [handleError, setHandleError] = useState<string | null>(null);
  const [isSavingHandle, setIsSavingHandle] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Local ledger state
  const [localLedger, setLocalLedger] = useState<LedgerSummary | null>(null);
  const [localLedgerError, setLocalLedgerError] = useState(false);

  const flashSaved = () => {
    setSaveSuccess(true);
    window.setTimeout(() => setSaveSuccess(false), 2200);
  };

  const consentText =
    "I agree to share my public alias, platform, and completed quest statistics on the public LunarQuest leaderboard.";

  const toggleOptIn = (enabled: boolean) => {
    if (enabled && !consentChecked) return;
    setOptedIn(enabled);
    if (!enabled) setConsentChecked(false);
    setLeaderboardOptIn(enabled, handle);
    flashSaved();
  };

  const saveHandle = async (event: React.FormEvent) => {
    event.preventDefault();
    setHandleError(null);
    setIsSavingHandle(true);
    try {
      const clean = handle.trim().toLowerCase();
      const res = await updateMachineUsername(clean);
      if (!res.success) {
        setHandleError(res.error || "Failed to update handle");
      } else {
        const oldHandle = currentHandleClean;
        setHandle(clean);
        setLeaderboardOptIn(optedIn, clean);
        flashSaved();
        setUsers((prev) =>
          prev.map((u) => {
            if (oldHandle && u.displayName.toLowerCase().includes(oldHandle)) {
              return { ...u, displayName: clean };
            }
            return u;
          })
        );
        void fetchEdgeLeaderboard();
      }
    } finally {
      setIsSavingHandle(false);
    }
  };

  const fetchEdgeLeaderboard = async () => {
    setIsLoading(true);
    try {
      const hosts = [LEADERBOARD_API_ORIGIN];
      let loaded = false;

      for (const host of hosts) {
        try {
          const t = Date.now();
          const [leaderboardResponse, statsResponse] = await Promise.all([
            fetch(`${host}/api/leaderboard?_t=${t}`, { cache: "no-store" }),
            fetch(`${host}/api/stats?_t=${t}`, { cache: "no-store" }),
          ]);
          if (!leaderboardResponse.ok || !statsResponse.ok) continue;

          const leaderboardData = (await leaderboardResponse.json()) as RawLeaderboardResponse;
          const statsData = (await statsResponse.json()) as RawStatsResponse;

          if (leaderboardData.success && Array.isArray(leaderboardData.users)) {
            const mappedUsers: LeaderboardUser[] = leaderboardData.users.map((user) => ({
              id: String(user.id ?? ""),
              displayName: String(user.username || user.display_name || "Astronaut Runner")
                .replace(/#\d+$/, "")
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
          // Fail gracefully to next host
        }
      }

      if (!loaded) {
        setLeaderboardStatus("offline");
      }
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

  // Filter & sort leaderboard users
  const sortedUsers = useMemo(() => {
    const list = [...users];
    list.sort((a, b) => {
      if (sortBy === "orbs") return b.totalOrbs - a.totalOrbs;
      if (sortBy === "minutes") return b.totalMinutes - a.totalMinutes;
      return b.totalQuests - a.totalQuests;
    });
    return list.map((user, index) => ({ ...user, rank: index + 1 }));
  }, [users, sortBy]);

  const filteredUsers = useMemo(() => {
    return sortedUsers.filter((user) => {
      const matchesPlatform = platformFilter === "all" || user.platform === platformFilter;
      const query = searchQuery.toLowerCase().trim();
      return (
        matchesPlatform &&
        (!query ||
          user.displayName.toLowerCase().includes(query) ||
          user.favoriteGame.toLowerCase().includes(query))
      );
    });
  }, [sortedUsers, platformFilter, searchQuery]);

  // Top 3 Podium
  const podiumTop3 = useMemo(() => {
    return sortedUsers.slice(0, 3);
  }, [sortedUsers]);

  const local = localLedger ?? { totalQuests: 0, totalMinutes: 0, totalOrbs: 0, entries: [] };

  const currentHandleClean = handle.replace(/#\d+$/, "").trim().toLowerCase();

  return (
    <div className="space-y-4">
      {/* ── Top Header & Tab Strip ── */}
      <header className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="flex items-center gap-2 text-[18px] font-semibold tracking-tight text-[var(--text-primary)]">
              <Trophy className="h-4 w-4 text-amber-400" />
              Leaderboard & Vault
            </h1>

            {/* Status indicator pill */}
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider ${
                leaderboardStatus === "live"
                  ? "border-[color-mix(in_srgb,var(--success)_35%,transparent)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] text-[var(--success)]"
                  : leaderboardStatus === "loading"
                    ? "border-[color-mix(in_srgb,var(--warning)_35%,transparent)] bg-[color-mix(in_srgb,var(--warning)_10%,transparent)] text-[var(--warning)]"
                    : leaderboardStatus === "building"
                      ? "border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] text-[var(--accent)]"
                      : "border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-[var(--danger)]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  leaderboardStatus === "live"
                    ? "bg-[var(--success)] animate-pulse"
                    : leaderboardStatus === "loading"
                      ? "bg-[var(--warning)] animate-spin"
                      : "bg-[var(--text-tertiary)]"
                }`}
              />
              {leaderboardStatus === "live"
                ? "Cloud Live"
                : leaderboardStatus === "loading"
                  ? "Syncing"
                  : leaderboardStatus === "building"
                    ? "Building"
                    : "Offline"}
            </span>

            {local.entries.length > 0 && (
              <span className="hidden items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-0.5 font-mono text-[9px] text-[var(--text-secondary)] md:inline-flex">
                <HardDrive className="h-3 w-3 text-cyan-400" />
                {local.entries.length} Local
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            Explore global community rankings, top runners, and your device-bound private quest vault.
          </p>
        </div>

        {/* Global actions: Refresh + Privacy Drawer Toggle */}
        <div className="flex items-center gap-2">
          <Button
            compact
            variant={showPrivacyTray ? "primary" : "secondary"}
            icon={<Shield className="h-3.5 w-3.5" />}
            onClick={() => setShowPrivacyTray(!showPrivacyTray)}
          >
            {optedIn ? "My Public ID" : "Privacy & Opt-In"}
            {showPrivacyTray ? <ChevronUp className="h-3 w-3 ml-1" /> : <ChevronDown className="h-3 w-3 ml-1" />}
          </Button>

          <Button
            compact
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />}
            disabled={isLoading}
            onClick={() => {
              void fetchEdgeLeaderboard();
              void refreshLocalLedger();
            }}
          >
            {isLoading ? "Syncing…" : "Refresh"}
          </Button>
        </div>
      </header>

      {/* ── Collapsible Privacy & Erasure Tray ── */}
      {showPrivacyTray && (
        <div className="surface-card rounded-[var(--window-radius)] border border-[var(--border-subtle)] p-4 shadow-xl transition-all animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-start justify-between border-b border-[var(--border-subtle)] pb-3 mb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[var(--success)]" />
              <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                Privacy, Identity & Self-Service Erasure
              </span>
            </div>
            <span className="font-mono text-[9px] text-[var(--text-tertiary)]">
              GDPR Art. 6(1)(a) & Art. 17 Compliant
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {/* Identity & Opt-In */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {optedIn ? (
                    <span className="flex h-2 w-2 rounded-full bg-[var(--success)]" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
                  )}
                  <span className="text-[11px] font-medium text-[var(--text-primary)]">
                    {optedIn ? "Leaderboard Telemetry Active" : "Leaderboard Telemetry Off"}
                  </span>
                </div>
                <Button
                  compact
                  variant={optedIn ? "danger" : "primary"}
                  disabled={!optedIn && !consentChecked}
                  onClick={() => toggleOptIn(!optedIn)}
                >
                  {optedIn ? "Withdraw Consent" : "Opt In to Cloud"}
                </Button>
              </div>

              {!optedIn ? (
                <label className="flex items-start gap-2 rounded bg-[var(--surface-sunken)] p-2.5 text-[10px] leading-relaxed text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(event) => setConsentChecked(event.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[var(--accent)]"
                  />
                  <span>{consentText}</span>
                </label>
              ) : (
                <form onSubmit={saveHandle} className="space-y-1.5">
                  <label className="text-[10px] text-[var(--text-tertiary)]">
                    Machine Username (Unique on Global Rankings)
                  </label>
                  <div className="flex gap-2">
                    <Input
                      value={handle}
                      onChange={(event) => {
                        setHandle(event.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""));
                        setHandleError(null);
                      }}
                      maxLength={24}
                      className="font-mono text-[11px]"
                      placeholder="lunar-xxxx"
                    />
                    <Button type="submit" compact disabled={isSavingHandle}>
                      {isSavingHandle ? "Saving…" : "Save"}
                    </Button>
                  </div>
                  {handleError && (
                    <p className="font-mono text-[9px] text-[var(--danger)]">
                      {handleError}
                    </p>
                  )}
                  {saveSuccess && (
                    <p className="flex items-center gap-1 font-mono text-[9px] text-[var(--success)]">
                      <CheckCircle2 className="h-3 w-3" /> Machine username registered &amp; synced with edge.
                    </p>
                  )}
                </form>
              )}

              <p className="text-[9.5px] leading-relaxed text-[var(--text-tertiary)]">
                We never store Discord passwords, authentication tokens, cookies, or IP addresses. Your stats are strictly anonymized and cryptographically salted.
              </p>
            </div>

            {/* Erasure Panel */}
            <div className="rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
              <ErasurePanel
                onErased={() => {
                  setOptedIn(false);
                  setConsentChecked(false);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ── Main Tab Navigation ── */}
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab("community")}
            className={`flex items-center gap-2 px-3 py-2 text-[12px] font-medium transition-colors border-b-2 ${
              activeTab === "community"
                ? "border-[var(--accent)] text-[var(--text-primary)]"
                : "border-transparent text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
            }`}
          >
            <Globe2 className="h-3.5 w-3.5 text-indigo-400" />
            Community Top 100
            {users.length > 0 && (
              <span className="rounded-full bg-[var(--surface-sunken)] px-1.5 py-0.2 font-mono text-[9px] text-[var(--text-secondary)]">
                {users.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("vault")}
            className={`flex items-center gap-2 px-3 py-2 text-[12px] font-medium transition-colors border-b-2 ${
              activeTab === "vault"
                ? "border-cyan-400 text-[var(--text-primary)]"
                : "border-transparent text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
            }`}
          >
            <HardDrive className="h-3.5 w-3.5 text-cyan-400" />
            Personal Local Vault
            <span className="rounded-full bg-[var(--surface-sunken)] px-1.5 py-0.2 font-mono text-[9px] text-[var(--text-secondary)]">
              {local.entries.length}
            </span>
          </button>
        </div>

        <div className="hidden text-[10px] text-[var(--text-tertiary)] sm:block font-mono">
          Last sync: {lastRefreshed.toLocaleTimeString()}
        </div>
      </div>

      {/* ── TAB 1: COMMUNITY LEADERBOARD ── */}
      {activeTab === "community" && (
        <div className="space-y-4">
          {/* Global KPI Metrics */}
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {[
              {
                label: "Total quests completed",
                numeric: stats.totalQuests,
                suffix: "",
                icon: Award,
                detail: "Verified edge completions",
                color: "text-amber-400",
              },
              {
                label: "Community orbs claimed",
                numeric: stats.totalOrbs,
                suffix: "",
                icon: Sparkles,
                detail: "Total rewards unlocked",
                color: "text-purple-400",
              },
              {
                label: "Active community runners",
                numeric: stats.totalUsers,
                suffix: "",
                icon: Users,
                detail: `${stats.desktopRunners} desktop · ${stats.extensionUsers} extension`,
                color: "text-blue-400",
              },
              {
                label: "Emulated time",
                numeric: stats.totalHours,
                suffix: "h",
                icon: Clock,
                detail: "Total verified playtime",
                color: "text-emerald-400",
              },
            ].map((metric) => (
              <div
                key={metric.label}
                className="kpi-card surface-card rounded-[var(--control-radius)] p-3.5 transition-all"
                data-spotlight
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="section-label whitespace-nowrap">{metric.label}</span>
                  <span className="flex h-6 w-6 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)]">
                    <metric.icon className={`h-3.5 w-3.5 ${metric.color}`} />
                  </span>
                </div>
                <div className="mt-2 font-mono text-[22px] tabular-nums tracking-[-0.04em] text-[var(--text-primary)]">
                  <AnimatedNumber value={metric.numeric} suffix={metric.suffix} />
                </div>
                <div className="mt-1 whitespace-nowrap text-[9px] text-[var(--text-tertiary)]">{metric.detail}</div>
              </div>
            ))}
          </div>

          {/* Top 3 Podium (Only when at least 1 user exists) */}
          {podiumTop3.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-3">
              {/* Silver #2 */}
              {podiumTop3[1] && (
                <div
                  className="surface-card relative overflow-hidden rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-4 transition-all hover:border-[var(--border-strong)]"
                  data-spotlight
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 rounded-full bg-[var(--surface-sunken)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                      <Medal className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                      RANK 02
                    </span>
                    <span className="rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-1.5 py-0.5 font-mono text-[8px] uppercase text-[var(--text-tertiary)]">
                      {podiumTop3[1].platform}
                    </span>
                  </div>
                  <div className="mt-3">
                    <h3 className="truncate font-mono text-[14px] font-semibold text-[var(--text-primary)]">
                      @{podiumTop3[1].displayName}
                    </h3>
                    <p className="truncate text-[10px] text-[var(--text-tertiary)] mt-0.5">
                      {podiumTop3[1].favoriteGame}
                    </p>
                  </div>
                  <div className="mt-3.5 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 font-mono text-[11px]">
                    <span className="text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-primary)]">{podiumTop3[1].totalQuests}</strong> quests
                    </span>
                    <span className="flex items-center gap-1 text-[var(--text-primary)] font-medium">
                      <Sparkles className="h-3 w-3 text-[var(--text-tertiary)]" />
                      {podiumTop3[1].totalOrbs.toLocaleString()} orbs
                    </span>
                  </div>
                </div>
              )}

              {/* Gold #1 (Champion) */}
              {podiumTop3[0] && (
                <div
                  className="surface-card relative overflow-hidden rounded-[var(--control-radius)] border border-white/20 bg-[var(--surface-active)] p-4 transition-all hover:border-white/40 shadow-sm sm:-translate-y-1"
                  data-spotlight
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[10px] font-bold text-white border border-white/20">
                      <Trophy className="h-3.5 w-3.5 text-white" />
                      RANK 01
                    </span>
                    <span className="rounded border border-white/20 bg-white/10 px-1.5 py-0.5 font-mono text-[8px] uppercase text-white font-medium">
                      {podiumTop3[0].platform}
                    </span>
                  </div>
                  <div className="mt-3">
                    <h3 className="truncate font-mono text-[15px] font-bold text-white">
                      @{podiumTop3[0].displayName}
                    </h3>
                    <p className="truncate text-[10.5px] text-white/70 mt-0.5">
                      {podiumTop3[0].favoriteGame}
                    </p>
                  </div>
                  <div className="mt-3.5 flex items-center justify-between border-t border-white/10 pt-2.5 font-mono text-[11.5px]">
                    <span className="text-white/80">
                      <strong className="text-white">{podiumTop3[0].totalQuests}</strong> quests
                    </span>
                    <span className="flex items-center gap-1 text-white font-bold">
                      <Sparkles className="h-3.5 w-3.5 text-white/70" />
                      {podiumTop3[0].totalOrbs.toLocaleString()} orbs
                    </span>
                  </div>
                </div>
              )}

              {/* Bronze #3 */}
              {podiumTop3[2] && (
                <div
                  className="surface-card relative overflow-hidden rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-4 transition-all hover:border-[var(--border-strong)]"
                  data-spotlight
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 rounded-full bg-[var(--surface-sunken)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-tertiary)] border border-[var(--border-subtle)]">
                      <Medal className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
                      RANK 03
                    </span>
                    <span className="rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-1.5 py-0.5 font-mono text-[8px] uppercase text-[var(--text-tertiary)]">
                      {podiumTop3[2].platform}
                    </span>
                  </div>
                  <div className="mt-3">
                    <h3 className="truncate font-mono text-[14px] font-semibold text-[var(--text-primary)]">
                      @{podiumTop3[2].displayName}
                    </h3>
                    <p className="truncate text-[10px] text-[var(--text-tertiary)] mt-0.5">
                      {podiumTop3[2].favoriteGame}
                    </p>
                  </div>
                  <div className="mt-3.5 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 font-mono text-[11px]">
                    <span className="text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-primary)]">{podiumTop3[2].totalQuests}</strong> quests
                    </span>
                    <span className="flex items-center gap-1 text-[var(--text-primary)] font-medium">
                      <Sparkles className="h-3 w-3 text-[var(--text-tertiary)]" />
                      {podiumTop3[2].totalOrbs.toLocaleString()} orbs
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Search, Filter & Sort Controls */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <SegmentedControl
              ariaLabel="Platform filter"
              value={platformFilter}
              onChange={setPlatformFilter}
              options={[
                { value: "all", label: "All Platforms" },
                { value: "Desktop", label: "Desktop", icon: <Laptop className="h-3.5 w-3.5" /> },
                { value: "Extension", label: "Extension", icon: <Puzzle className="h-3.5 w-3.5" /> },
              ]}
            />

            <div className="flex w-full items-center gap-2 sm:w-auto">
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search runner or game…"
                ariaLabel="Search community leaderboard"
                wrapperClassName="min-w-0 flex-1 sm:w-56"
              />

              <div className="w-[140px] shrink-0">
                <Select
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value as SortBy)}
                  aria-label="Sort rankings"
                  className="w-full"
                >
                  <option value="quests">Most Quests</option>
                  <option value="orbs">Most Orbs</option>
                  <option value="minutes">Most Time</option>
                </Select>
              </div>
            </div>
          </div>

          {/* Leaderboard Table */}
          <div className="surface-card overflow-hidden rounded-[var(--window-radius)] border border-[var(--border-subtle)]">
            {filteredUsers.length === 0 && isLoading && users.length === 0 && !searchQuery && platformFilter === "all" ? (
              <div className="divide-y divide-[var(--border-subtle)]" aria-label="Loading verified records" role="status">
                {Array.from({ length: 5 }, (_, index) => (
                  <div key={index} className="flex items-center gap-3 px-3 py-3">
                    <span className="skeleton-block h-4 w-8 rounded" />
                    <span className="skeleton-block h-4 flex-1 rounded" />
                    <span className="skeleton-block hidden h-4 w-20 rounded sm:block" />
                    <span className="skeleton-block h-4 w-16 rounded" />
                    <span className="skeleton-block hidden h-4 w-24 rounded md:block" />
                  </div>
                ))}
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="p-8 text-center">
                <Trophy className="mx-auto h-8 w-8 text-[var(--text-tertiary)] opacity-50" />
                <h3 className="mt-2 text-[13px] font-semibold text-[var(--text-primary)]">
                  {searchQuery || platformFilter !== "all"
                    ? "No matching runners found"
                    : leaderboardStatus === "offline"
                      ? "Cloud leaderboard is currently unreachable"
                      : "Awaiting verified records"}
                </h3>
                <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {leaderboardStatus === "offline"
                    ? "Check your internet connection or Cloudflare edge availability. You can still view your local quest history in the Personal Local Vault tab."
                    : "Complete any live quest from LARP Studio or Quests with telemetry enabled to appear on the global community leaderboard!"}
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  <Button
                    compact
                    icon={<RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />}
                    disabled={isLoading}
                    onClick={() => void fetchEdgeLeaderboard()}
                  >
                    Sync with Edge
                  </Button>
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-sunken)] font-mono text-[8.5px] uppercase tracking-[0.09em] text-[var(--text-tertiary)]">
                      <th className="w-12 px-3 py-2.5 text-center whitespace-nowrap">Rank</th>
                      <th className="min-w-[140px] px-3 py-2.5 whitespace-nowrap">Runner</th>
                      <th className="min-w-[80px] px-3 py-2.5 whitespace-nowrap">Platform</th>
                      <th className="min-w-[70px] px-3 py-2.5 text-center whitespace-nowrap">Quests</th>
                      <th className="min-w-[80px] px-3 py-2.5 whitespace-nowrap">Time</th>
                      <th className="min-w-[90px] px-3 py-2.5 whitespace-nowrap">Orbs</th>
                      <th className="min-w-[140px] px-3 py-2.5 whitespace-nowrap">Featured Game</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {filteredUsers.map((user, index) => {
                      const isCurrentUser =
                        currentHandleClean &&
                        user.displayName.toLowerCase().includes(currentHandleClean);

                      return (
                        <tr
                          key={user.id}
                          style={{ animationDelay: `${Math.min(index, 24) * 16}ms` }}
                          className={`row-enter transition-colors hover:bg-[var(--surface-hover)] ${
                            isCurrentUser
                              ? "bg-[color-mix(in_srgb,var(--accent)_8%,transparent)] font-medium"
                              : ""
                          }`}
                        >
                          <td className="px-3 py-2.5 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex min-w-6 items-center justify-center rounded px-1.5 py-0.5 font-mono text-[9px] ${
                                (user.rank ?? 0) === 1
                                  ? "bg-white/10 text-white font-bold border border-white/20"
                                  : (user.rank ?? 0) === 2
                                    ? "bg-white/5 text-[var(--text-secondary)] font-semibold border border-[var(--border-subtle)]"
                                    : (user.rank ?? 0) === 3
                                      ? "bg-white/5 text-[var(--text-tertiary)] font-medium border border-[var(--border-subtle)]"
                                      : "text-[var(--text-tertiary)]"
                              }`}
                            >
                              {(user.rank ?? 0) < 10 ? `0${user.rank ?? 0}` : user.rank}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)]">
                                {user.platform === "Extension" ? (
                                  <Puzzle className="h-3 w-3 text-cyan-400" />
                                ) : (
                                  <Laptop className="h-3 w-3 text-indigo-400" />
                                )}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-semibold text-[var(--text-primary)]">
                                  {user.displayName}
                                </span>
                                {isCurrentUser && (
                                  <span className="rounded bg-[var(--accent)] px-1 py-0.2 font-mono text-[8px] uppercase tracking-wider text-black font-bold">
                                    YOU
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            <span className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[8.5px] text-[var(--text-tertiary)]">
                              {user.platform === "Extension" ? "Extension" : "Desktop"}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-center font-mono font-semibold text-[var(--text-primary)] whitespace-nowrap">
                            {user.totalQuests}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-[var(--text-secondary)] whitespace-nowrap">
                            {Math.floor(user.totalMinutes / 60)}h {user.totalMinutes % 60}m
                          </td>
                          <td className="px-3 py-2.5 font-mono text-purple-300 font-semibold whitespace-nowrap">
                            <span className="flex items-center gap-1">
                              <Sparkles className="h-3 w-3 text-purple-400" />
                              {user.totalOrbs.toLocaleString()}
                            </span>
                          </td>
                          <td className="max-w-[200px] truncate px-3 py-2.5 text-[var(--text-secondary)] whitespace-nowrap">
                            <span className="rounded bg-[var(--surface-sunken)] px-1.5 py-0.5 border border-[var(--border-subtle)] text-[10px]">
                              {user.favoriteGame}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-col gap-1 border-t border-[var(--border-subtle)] px-3 py-2 font-mono text-[9px] text-[var(--text-tertiary)] sm:flex-row sm:items-center sm:justify-between">
              <span className="whitespace-nowrap">
                Showing {filteredUsers.length} of {users.length} verified community records
              </span>
              <span className="whitespace-nowrap">Synced with Edge ({lastRefreshed.toLocaleTimeString()})</span>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: PERSONAL LOCAL VAULT ── */}
      {activeTab === "vault" && (
        <div className="space-y-4">
          {/* Local KPI Metrics */}
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {[
              {
                label: "Local quests completed",
                value: local.totalQuests.toLocaleString(),
                icon: Award,
                detail: "Lifetime completions on this device",
                color: "text-cyan-400",
              },
              {
                label: "Local orbs claimed",
                value: local.totalOrbs.toLocaleString(),
                icon: Sparkles,
                detail: "Lifetime local rewards",
                color: "text-purple-400",
              },
              {
                label: "Local emulated time",
                value: `${Math.floor(local.totalMinutes / 60)}h ${local.totalMinutes % 60}m`,
                icon: Clock,
                detail: "Total session execution time",
                color: "text-amber-400",
              },
              {
                label: "Vault entries stored",
                value: local.entries.length.toLocaleString(),
                icon: HardDrive,
                detail: localLedgerError ? "Ledger offline" : "Saved in SQLite/JSON",
                color: "text-emerald-400",
              },
            ].map((metric) => (
              <div
                key={metric.label}
                className="kpi-card surface-card rounded-[var(--control-radius)] p-3.5 transition-all"
                data-spotlight
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="section-label whitespace-nowrap">{metric.label}</span>
                  <span className="flex h-6 w-6 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)]">
                    <metric.icon className={`h-3.5 w-3.5 ${metric.color}`} />
                  </span>
                </div>
                <div className="mt-2 font-mono text-[22px] tabular-nums tracking-[-0.04em] text-[var(--text-primary)]">
                  {metric.value}
                </div>
                <div className="mt-1 whitespace-nowrap text-[9px] text-[var(--text-tertiary)]">{metric.detail}</div>
              </div>
            ))}
          </div>

          {/* Local Vault Information Banner */}
          <div className="surface-card flex items-start gap-3 rounded-[var(--control-radius)] p-3.5 border border-cyan-500/20 bg-cyan-950/10">
            <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
            <div>
              <div className="text-[11px] font-semibold text-[var(--text-primary)]">
                Cryptographic Hardware Local Ledger
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-[var(--text-secondary)]">
                Quests completed on this computer are appended to your local device ledger. This data lives directly on your disk, requires zero network connectivity to track, and is never shared unless you explicitly opt in to the cloud leaderboard.
              </p>
            </div>
          </div>

          {/* Local Vault Entries Table */}
          <div className="surface-card overflow-hidden rounded-[var(--window-radius)] border border-[var(--border-subtle)]">
            {local.entries.length === 0 ? (
              <div className="p-8 text-center">
                <HardDrive className="mx-auto h-8 w-8 text-[var(--text-tertiary)] opacity-50" />
                <h3 className="mt-2 text-[13px] font-semibold text-[var(--text-primary)]">
                  Local Vault Empty
                </h3>
                <p className="mx-auto mt-1 max-w-sm text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  You haven&apos;t recorded any completed quests on this device yet. Complete any quest from LARP Studio or Quests to log your first local entry!
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-sunken)] font-mono text-[8.5px] uppercase tracking-[0.09em] text-[var(--text-tertiary)]">
                      <th className="min-w-[140px] px-3 py-2.5 whitespace-nowrap">Game Title</th>
                      <th className="min-w-[130px] px-3 py-2.5 whitespace-nowrap">Completed Date</th>
                      <th className="min-w-[90px] px-3 py-2.5 text-center whitespace-nowrap">Duration</th>
                      <th className="min-w-[90px] px-3 py-2.5 text-right whitespace-nowrap">Orbs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {local.entries.map((entry) => (
                      <tr key={entry.key} className="transition-colors hover:bg-[var(--surface-hover)]">
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)]">
                              <HardDrive className="h-3 w-3 text-cyan-400" />
                            </span>
                            <span className="truncate font-semibold text-[var(--text-primary)]">
                              {entry.gameName}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[var(--text-secondary)]">
                          {new Date(entry.completedAt * 1000).toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono text-[var(--text-secondary)]">
                          {entry.durationMinutes} min
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-purple-300 font-semibold">
                          <span className="inline-flex items-center gap-1">
                            <Sparkles className="h-3 w-3 text-purple-400" />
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
              <span>{local.entries.length} local ledger records</span>
              <span>100% offline & private · Stored on this device</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
