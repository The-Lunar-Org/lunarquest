import React, { useEffect, useMemo, useState } from "react";
import { RefreshCw, Search, Trophy } from "lucide-react";
import { Crosshair } from "./Icons";
import { SpotlightSurface } from "./ui/SpotlightSurface";

type Status = "loading" | "live" | "building" | "offline";
type PlatformFilter = "all" | "Desktop" | "Extension";
interface ApiUser { id: string; display_name: string; platform: string; total_quests: number; total_minutes: number; total_orbs: number; favorite_game: string; }
interface ApiStats { totalUsers: number; desktopRunners: number; extensionUsers: number; totalQuests: number; totalHours: number; totalOrbs: number; activeNow: number; }
interface LeaderboardResponse { success?: boolean; leaderboardStatus?: string; users?: ApiUser[]; }
interface StatsResponse { success?: boolean; leaderboardStatus?: string; stats?: ApiStats; }
const EMPTY_STATS: ApiStats = { totalUsers: 0, desktopRunners: 0, extensionUsers: 0, totalQuests: 0, totalHours: 0, totalOrbs: 0, activeNow: 0 };

function cleanHandle(value: string): string {
  return value.replace(/#\d+$/, "").replace(/[_-]([a-zA-Z0-9]+)$/, " $1").replace(/([a-z])([A-Z])/g, "$1 $2").trim();
}
function formatMinutes(value: number): string { return `${Math.floor(value / 60)}h ${value % 60}m`; }

export const LeaderboardSection: React.FC = () => {
  const [status, setStatus] = useState<Status>("loading");
  const [users, setUsers] = useState<ApiUser[]>([]);
  const [stats, setStats] = useState<ApiStats>(EMPTY_STATS);
  const [platform, setPlatform] = useState<PlatformFilter>("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [leaderboardResponse, statsResponse] = await Promise.all([
        fetch("/api/leaderboard?limit=50&window=all", { cache: "no-store" }),
        fetch("/api/stats", { cache: "no-store" }),
      ]);
      if (!leaderboardResponse.ok || !statsResponse.ok) throw new Error("Ledger unavailable");
      const leaderboard = (await leaderboardResponse.json()) as LeaderboardResponse;
      const statsPayload = (await statsResponse.json()) as StatsResponse;
      if (!leaderboard.success || !Array.isArray(leaderboard.users)) throw new Error("Invalid ledger");
      setUsers(leaderboard.users);
      if (statsPayload.success && statsPayload.stats) setStats(statsPayload.stats);
      setStatus(statsPayload.leaderboardStatus === "in_build" || leaderboard.leaderboardStatus === "in_build" ? "building" : "live");
    } catch {
      setStatus("offline");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return users
      .filter((user) => platform === "all" || user.platform.toLowerCase().includes(platform.toLowerCase()))
      .filter((user) => !needle || user.display_name.toLowerCase().includes(needle) || user.favorite_game.toLowerCase().includes(needle))
      .sort((a, b) => b.total_quests - a.total_quests)
      .map((user, index) => ({ ...user, rank: index + 1 }));
  }, [platform, query, users]);

  const metrics = [
    { label: "Total quests", value: status === "live" ? stats.totalQuests.toLocaleString() : "—" },
    { label: "Orbs claimed", value: status === "live" ? stats.totalOrbs.toLocaleString() : "—" },
    { label: "Active runners", value: status === "live" ? stats.totalUsers.toLocaleString() : "—" },
    { label: "Emulated time", value: status === "live" ? `${stats.totalHours.toLocaleString()}h` : "—" },
  ];
  const emptyLabel = status === "building" ? "Ledger ingestion is in build." : status === "offline" ? "Edge ledger offline." : "No verified records match this filter.";

  return (
    <section id="leaderboard" className="lq-section lq-leaderboard-section">
      <div className="lq-shell">
        <div className="lq-section-kicker" data-reveal><Crosshair className="lq-crosshair" /><span>05 / LEADERBOARD</span><span className="lq-section-kicker-line" aria-hidden="true" /><span>PUBLIC / OPT-IN / READ ONLY</span></div>
        <div className="lq-section-heading-row" data-reveal><div><h2>Verified totals.<br />No synthetic rows.</h2></div><div className="lq-leaderboard-heading-side"><p>The live edge ledger exposes public handles, quest totals, Orbs, emulated time, and a favorite title. There are no Discord IDs, tokens, IPs, or messages in the response.</p><span className={`lq-status-label is-${status}`}><span className="lq-live-dot" aria-hidden="true" />{status === "loading" ? "CONNECTING" : status === "live" ? "LIVE" : status === "building" ? "IN BUILD" : "OFFLINE"}</span></div></div>
        <div className="lq-ledger-metrics" data-reveal>{metrics.map((metric) => <div key={metric.label}><span>{metric.label}</span><strong>{metric.value}</strong></div>)}</div>
        <SpotlightSurface className="lq-ledger-panel" data-reveal>
          <div className="lq-ledger-toolbar">
            <div className="lq-ledger-filters" role="group" aria-label="Filter leaderboard by platform">{(["all", "Desktop", "Extension"] as PlatformFilter[]).map((filter) => <button key={filter} type="button" data-active={platform === filter} onClick={() => setPlatform(filter)}>{filter === "all" ? "All platforms" : filter}</button>)}</div>
            <label className="lq-search-field"><Search size={14} strokeWidth={1.5} aria-hidden="true" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search handle or game" aria-label="Search leaderboard" /></label>
            <button type="button" className="lq-icon-action" onClick={() => void load()} disabled={loading}><RefreshCw size={14} strokeWidth={1.5} className={loading ? "is-spinning" : ""} aria-hidden="true" /><span>{loading ? "Syncing" : "Refresh"}</span></button>
          </div>
          <div className="lq-ledger-table-wrap"><table className="lq-ledger-table"><thead><tr><th>Rank</th><th>Runner</th><th>Platform</th><th>Quests</th><th>Time</th><th>Orbs</th><th>Featured title</th></tr></thead><tbody>
            {status === "loading" ? Array.from({ length: 5 }, (_, index) => <tr key={index} className="lq-skeleton-row"><td colSpan={7}><span /></td></tr>) : filtered.length === 0 ? <tr><td colSpan={7} className="lq-ledger-empty"><Trophy size={16} strokeWidth={1.5} aria-hidden="true" /><span>{emptyLabel}</span></td></tr> : filtered.map((user) => (
              <tr key={user.id}><td><span className="lq-rank">{String(user.rank).padStart(2, "0")}</span></td><td><span className="lq-runner-name"><span className="lq-runner-mark">{cleanHandle(user.display_name).slice(0, 1).toUpperCase()}</span>{cleanHandle(user.display_name)}</span></td><td><span className="lq-table-pill">{user.platform.toLowerCase()}</span></td><td>{user.total_quests.toLocaleString()}</td><td>{formatMinutes(user.total_minutes)}</td><td>{user.total_orbs.toLocaleString()}</td><td className="lq-table-favorite">{user.favorite_game}</td></tr>
            ))}
          </tbody></table></div>
          <div className="lq-ledger-foot"><span>{filtered.length} verified records</span><span>{status === "live" ? "Same-origin edge ledger" : status === "building" ? "Ingestion in build" : "No cached substitutions"}</span></div>
        </SpotlightSurface>
      </div>
    </section>
  );
};
