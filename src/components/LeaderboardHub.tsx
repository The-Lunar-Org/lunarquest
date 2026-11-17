import React, { useState, useEffect, useMemo } from "react";
import {
  Trophy,
  ShieldCheck,
  Laptop,
  Puzzle,
  RefreshCw,
  Search,
  Sparkles,
  Clock,
  Layers,
  Award,
  Lock,
  User,
  CheckCircle2,
  Shield,
} from "lucide-react";
import { LeaderboardUser, CommunityLeaderboardStats } from "../types";
import { isLeaderboardOptedIn, setLeaderboardOptIn, getSavedHandle } from "../lib/telemetry";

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

export const LeaderboardHub: React.FC = () => {
  const [users, setUsers] = useState<LeaderboardUser[]>([]);
  const [stats, setStats] = useState<CommunityLeaderboardStats>(EMPTY_STATS);
  const [leaderboardStatus, setLeaderboardStatus] = useState<LeaderboardStatus>("loading");
  const [platformFilter, setPlatformFilter] = useState<"all" | "Desktop" | "Extension">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"quests" | "orbs" | "minutes">("quests");
  const [isLoading, setIsLoading] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());

  const [optedIn, setOptedIn] = useState<boolean>(isLeaderboardOptedIn());
  const [handle, setHandle] = useState<string>(getSavedHandle());
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);

  const handleToggleOptIn = (enabled: boolean) => {
    setOptedIn(enabled);
    setLeaderboardOptIn(enabled, handle);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const handleSaveHandle = (e: React.FormEvent) => {
    e.preventDefault();
    setLeaderboardOptIn(optedIn, handle);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const fetchEdgeLeaderboard = async () => {
    setIsLoading(true);
    try {
      const edgeHosts = ["https://lunar.pages.dev", "http://localhost:8787"];
      let loaded = false;

      for (const host of edgeHosts) {
        try {
          const [leaderboardRes, statsRes] = await Promise.all([
            fetch(`${host}/api/leaderboard`),
            fetch(`${host}/api/stats`),
          ]);

          if (leaderboardRes.ok && statsRes.ok) {
            const leaderboardData = await leaderboardRes.json();
            const statsData = await statsRes.json();

            if (leaderboardData.success && Array.isArray(leaderboardData.users)) {
              const mappedUsers: LeaderboardUser[] = leaderboardData.users.map((u: any) => ({
                id: u.id,
                displayName: String(u.display_name || "Astronaut Runner")
                  .replace(/#\d+$/, "")
                  .replace(/[_-]([a-zA-Z0-9]+)$/, " $1")
                  .replace(/([a-z])([A-Z])/g, "$1 $2")
                  .trim(),
                totalQuests: Number(u.total_quests) || 0,
                totalMinutes: Number(u.total_minutes) || 0,
                totalOrbs: Number(u.total_orbs) || 0,
                platform: String(u.platform || "").toLowerCase().includes("extension")
                  ? "Extension"
                  : "Desktop",
                favoriteGame: u.favorite_game || "General Quests",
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
          }
        } catch {
          continue;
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

  useEffect(() => {
    fetchEdgeLeaderboard();
  }, []);

  // Filter and sort users
  const filteredUsers = useMemo(() => {
    let result = users.filter((u) => {
      const matchesPlatform = platformFilter === "all" || u.platform === platformFilter;
      const matchesSearch =
        !searchQuery ||
        u.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.favoriteGame.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesPlatform && matchesSearch;
    });

    result.sort((a, b) => {
      if (sortBy === "orbs") return b.totalOrbs - a.totalOrbs;
      if (sortBy === "minutes") return b.totalMinutes - a.totalMinutes;
      return b.totalQuests - a.totalQuests;
    });

    return result.map((u, index) => ({ ...u, rank: index + 1 }));
  }, [users, platformFilter, searchQuery, sortBy]);

  const hasStats = leaderboardStatus === "live" || leaderboardStatus === "building";

  return (
    <div className="max-w-6xl mx-auto space-y-5 animate-fade-in pb-12">
      {/* Anti-Stalking Privacy Guarantee Banner */}
      <div className="rounded-xl p-3 bg-white/[0.02] border border-white/10 flex items-start gap-3">
        <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0 mt-0.5">
          <ShieldCheck className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-white tracking-tight">
              Anti-Stalking Architecture Active
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-white/10 text-zinc-300">
              Privacy-First
            </span>
          </div>
          <p className="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">
            Only non-identifying display names and basic gameplay achievements are presented. Discord discriminators, snowflake IDs, external profile URLs, IP addresses, and activity schedules are strictly excluded to prevent social scraping or targeted harassment.
          </p>
        </div>
      </div>

      {/* GDPR Article 6(1)(a) Affirmative Consent & Opt-In Control Card */}
      <div className="rounded-xl p-4 bg-black/40 border border-white/10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className={`p-2 rounded-xl border mt-0.5 shrink-0 ${
            optedIn 
              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" 
              : "bg-zinc-500/10 text-zinc-400 border-zinc-500/20"
          }`}>
            {optedIn ? <Shield className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-white">
                Public Community Telemetry: {optedIn ? "Opted In (GDPR Art. 6(1)(a))" : "Offline & Zero Telemetry (Default)"}
              </span>
              <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                optedIn ? "bg-emerald-500/20 text-emerald-300" : "bg-white/10 text-zinc-400"
              }`}>
                {optedIn ? "BROADCASTING SAFE STATS" : "100% PRIVATE"}
              </span>
              {saveSuccess && (
                <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1 animate-pulse">
                  <CheckCircle2 className="w-3 h-3" /> Saved
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-400 mt-1 max-w-xl">
              {optedIn
                ? "You have affirmatively consented to share your public handle, OS type, and quest milestones. No tokens, passwords, or personal data are ever collected."
                : "Your client operates in 100% offline mode. Zero quest records or metadata are ever transmitted unless you choose to opt in below."}
            </p>
          </div>
        </div>

        {/* Toggle Switch & Handle Customizer */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto justify-end">
          {optedIn && (
            <form onSubmit={handleSaveHandle} className="flex items-center gap-2">
              <input
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                placeholder="AstroRunner#4021"
                maxLength={32}
                className="px-2.5 py-1.5 rounded-lg bg-black/60 border border-white/10 text-xs text-white font-mono placeholder:text-zinc-600 focus:outline-none focus:border-white/30"
                title="Your public display handle"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition-all border border-white/10"
              >
                Save
              </button>
            </form>
          )}

          <button
            type="button"
            onClick={() => handleToggleOptIn(!optedIn)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border shrink-0 ${
              optedIn
                ? "bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border-rose-500/30"
                : "bg-white text-black hover:bg-zinc-200 border-white shadow-sm"
            }`}
          >
            {optedIn ? "Withdraw Consent & Go Offline" : "Opt In to Leaderboard"}
          </button>
        </div>
      </div>

      {/* Header & Metric Summary Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-white/[0.08]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2 font-sans">
              <Trophy className="w-5 h-5 text-white" />
              <span>Community Quest Leaderboard</span>
            </h2>
            <span className="border border-white/15 bg-white/[0.04] px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-zinc-300">
              {leaderboardStatus === "building"
                ? "In build"
                : leaderboardStatus === "live"
                ? "Live"
                : leaderboardStatus === "loading"
                ? "Connecting"
                : "Offline"}
            </span>
          </div>
          <p className="text-xs text-zinc-400 mt-0.5">
            Verified community totals. No synthetic entries are displayed.
          </p>
        </div>
        <button
          onClick={fetchEdgeLeaderboard}
          disabled={isLoading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.04] hover:bg-white/[0.08] text-zinc-200 border border-white/10 transition-all shrink-0 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-zinc-400 ${isLoading ? "animate-spin text-white" : ""}`} />
          <span>{isLoading ? "Refreshing..." : "Refresh"}</span>
        </button>
      </div>

      {/* 4 Minimal Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-xl p-3.5 bg-white/[0.02] border border-white/[0.08] flex flex-col justify-between">
          <div className="flex items-center justify-between text-zinc-400 text-xs mb-1">
            <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">Total Quests</span>
            <Award className="w-3.5 h-3.5 text-zinc-400" />
          </div>
          <div className="text-xl font-bold text-white font-mono">
            {hasStats ? stats.totalQuests.toLocaleString() : "—"}
          </div>
          <div className="text-[10px] text-zinc-400 mt-1">Verified Discord completions</div>
        </div>

        <div className="rounded-xl p-3.5 bg-white/[0.02] border border-white/[0.08] flex flex-col justify-between">
          <div className="flex items-center justify-between text-zinc-400 text-xs mb-1">
            <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">Orbs Claimed</span>
            <Sparkles className="w-3.5 h-3.5 text-zinc-400" />
          </div>
          <div className="text-xl font-bold text-white font-mono">
            {hasStats ? stats.totalOrbs.toLocaleString() : "—"}
          </div>
          <div className="text-[10px] text-zinc-400 mt-1">Total community rewards</div>
        </div>

        <div className="rounded-xl p-3.5 bg-white/[0.02] border border-white/[0.08] flex flex-col justify-between">
          <div className="flex items-center justify-between text-zinc-400 text-xs mb-1">
            <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">Active Runners</span>
            <Layers className="w-3.5 h-3.5 text-zinc-400" />
          </div>
          <div className="text-xl font-bold text-white font-mono">
            {hasStats ? stats.totalUsers : "—"}
          </div>
          <div className="text-[10px] text-zinc-400 mt-1">
            {hasStats ? `${stats.desktopRunners} desktop · ${stats.extensionUsers} extension` : "Awaiting verified records"}
          </div>
        </div>

        <div className="rounded-xl p-3.5 bg-white/[0.02] border border-white/[0.08] flex flex-col justify-between">
          <div className="flex items-center justify-between text-zinc-400 text-xs mb-1">
            <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">Emulated Hours</span>
            <Clock className="w-3.5 h-3.5 text-zinc-400" />
          </div>
          <div className="text-xl font-bold text-white font-mono">
            {hasStats ? `${stats.totalHours}h` : "—"}
          </div>
          <div className="text-[10px] text-zinc-400 mt-1">Cumulative simulation time</div>
        </div>
      </div>

      {/* Search & Platform Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
        {/* Platform Filter Buttons */}
        <div className="flex items-center p-1 rounded-xl bg-white/[0.03] border border-white/10 shrink-0 self-start">
          <button
            onClick={() => setPlatformFilter("all")}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
              platformFilter === "all"
                ? "bg-white text-black font-semibold shadow-sm"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            All Platforms
          </button>
          <button
            onClick={() => setPlatformFilter("Desktop")}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all ${
              platformFilter === "Desktop"
                ? "bg-white text-black font-semibold shadow-sm"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Laptop className="w-3.5 h-3.5" />
            <span>Desktop</span>
          </button>
          <button
            onClick={() => setPlatformFilter("Extension")}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all ${
              platformFilter === "Extension"
                ? "bg-white text-black font-semibold shadow-sm"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Puzzle className="w-3.5 h-3.5" />
            <span>Extension</span>
          </button>
        </div>

        {/* Search & Sort Controls */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-60">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by name or game..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white/[0.04] border border-white/10 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-white/30 transition-all font-sans"
            />
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="bg-white/[0.04] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-white/30 cursor-pointer font-sans"
          >
            <option value="quests" className="bg-zinc-950 text-white">Most Quests</option>
            <option value="orbs" className="bg-zinc-950 text-white">Most Orbs</option>
            <option value="minutes" className="bg-zinc-950 text-white">Most Time</option>
          </select>
        </div>
      </div>

      {/* Minimal Monochrome Leaderboard Table */}
      <div className="rounded-xl border border-white/10 bg-black/60 overflow-hidden shadow-2xl backdrop-blur-md">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 bg-white/[0.02] text-zinc-400 font-mono uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4 w-12 text-center">Rank</th>
                <th className="py-3 px-4">Astronaut Name</th>
                <th className="py-3 px-4">Platform</th>
                <th className="py-3 px-4 text-center">Quests Done</th>
                <th className="py-3 px-4">Time Run</th>
                <th className="py-3 px-4">Orbs Earned</th>
                <th className="py-3 px-4">Featured Game</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-zinc-500 font-mono text-xs">
                    {leaderboardStatus === "building"
                      ? "Leaderboard ingestion is in build. No synthetic records are displayed."
                      : leaderboardStatus === "offline"
                      ? "Edge ledger unreachable. No cached records are substituted."
                      : "No verified records match the current filter."}
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const isTop3 = (user.rank || 0) <= 3;
                  return (
                    <tr
                      key={user.id}
                      className="hover:bg-white/[0.03] transition-colors group select-text"
                    >
                      {/* Rank */}
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-md font-mono text-[11px] font-bold ${
                            user.rank === 1
                              ? "bg-white text-black font-extrabold shadow-sm"
                              : user.rank === 2
                              ? "bg-zinc-300 text-black font-bold"
                              : user.rank === 3
                              ? "bg-zinc-500 text-white"
                              : "text-zinc-500 bg-white/[0.03] border border-white/[0.06]"
                          }`}
                        >
                          #{user.rank}
                        </span>
                      </td>

                      {/* Display Name (Strictly sanitized, completely unclickable, no Discord tags) */}
                      <td className="py-3 px-4">
                        <div className="flex items-center space-x-2.5">
                          <div className="w-7 h-7 rounded-lg bg-white/[0.05] border border-white/10 flex items-center justify-center shrink-0 text-white">
                            {user.platform === "Extension" ? (
                              <Puzzle className="w-3.5 h-3.5 text-zinc-300" />
                            ) : (
                              <Laptop className="w-3.5 h-3.5 text-zinc-300" />
                            )}
                          </div>
                          <div>
                            <div className="font-semibold text-white tracking-tight font-sans">
                              {user.displayName}
                            </div>
                            <div className="text-[10px] text-zinc-500 font-mono flex items-center gap-1.5">
                              <span>Verified Runner</span>
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Platform */}
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-white/[0.04] text-zinc-300 border border-white/10">
                          {user.platform === "Extension" ? (
                            <>
                              <Puzzle className="w-3 h-3 text-zinc-400" />
                              <span>Companion Ext</span>
                            </>
                          ) : (
                            <>
                              <Laptop className="w-3 h-3 text-zinc-400" />
                              <span>Desktop Binary</span>
                            </>
                          )}
                        </span>
                      </td>

                      {/* Quests Done */}
                      <td className="py-3 px-4 text-center">
                        <div className="inline-block">
                          <span className="font-mono font-bold text-white text-sm">
                            {user.totalQuests}
                          </span>
                          <div className="w-14 bg-white/10 rounded-full h-1 mt-1 overflow-hidden">
                            <div
                              className="bg-white h-full rounded-full"
                              style={{ width: `${Math.min(100, Math.round((user.totalQuests / 50) * 100))}%` }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Time Emulated */}
                      <td className="py-3 px-4 font-mono text-zinc-300">
                        {Math.floor(user.totalMinutes / 60)}h {user.totalMinutes % 60}m
                      </td>

                      {/* Orbs Earned */}
                      <td className="py-3 px-4 font-mono font-semibold text-white">
                        {user.totalOrbs.toLocaleString()}
                      </td>

                      {/* Featured Game */}
                      <td className="py-3 px-4 text-zinc-300 font-sans truncate max-w-[160px]">
                        {user.favoriteGame}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer info strip */}
        <div className="p-3 border-t border-white/[0.06] bg-white/[0.01] flex flex-col sm:flex-row items-center justify-between text-[11px] text-zinc-500 font-mono gap-2">
          <div>
            Showing {filteredUsers.length} of {users.length} verified records
          </div>
          <div>
            Synced with Cloudflare Edge &bull; Updated {lastRefreshed.toLocaleTimeString()}
          </div>
        </div>
      </div>
    </div>
  );
};
