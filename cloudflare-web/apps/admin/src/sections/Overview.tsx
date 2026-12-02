import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, post } from "@/api/client";
import { SectionHeader, SectionState } from "@/components/shell";
import { Button, Empty, Panel, Pill, Stat, Toggle } from "@/components/ui";
import { Gauge, Reveal } from "@/components/motion";
import { useApp } from "@/hooks/useApp";
import type { GitHubTelemetryResponse, OverviewResponse, SupportRow } from "@/api/types";

const nf = new Intl.NumberFormat("en-US");
const fmt = (value: unknown) => nf.format(Number(value) || 0);

function relDate(iso?: string | null) {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function Overview({ onNavigate }: { onNavigate: (section: "members" | "abuse" | "audit" | "support" | "catalog" | "release") => void }) {
  const { toast, confirm } = useApp();
  const [showQuests, setShowQuests] = useState(true);
  const [showOrbs, setShowOrbs] = useState(true);

  const overview = useQuery({
    queryKey: ["overview"],
    queryFn: () => api<OverviewResponse>("/api/admin/overview"),
    refetchInterval: 45_000,
  });

  const github = useQuery({
    queryKey: ["github-telemetry"],
    queryFn: () => api<GitHubTelemetryResponse>("/api/admin/github"),
    refetchInterval: 120_000,
  });

  const support = useQuery({
    queryKey: ["support", "all"],
    queryFn: () => api<{ requests: SupportRow[] }>("/api/admin/support?status=open&limit=4"),
  });

  const config = useMutation({
    mutationFn: (patch: Record<string, unknown>) => post<{ config: OverviewResponse["config"] }>("/api/admin/config", patch),
    onSuccess: () => {
      toast("Config saved.", "ok");
      overview.refetch();
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Config update failed.", "danger"),
  });

  const cfg = overview.data?.config;
  const members = Number(overview.data?.counts.members ?? 0);
  const flagged = Number(overview.data?.counts.flagged ?? 0);
  const banned = Number(overview.data?.counts.banned ?? 0);
  const events = Number(overview.data?.counts.events ?? 0);
  const integrity = Math.max(0, Math.min(100, 100 - flagged * 12 - banned * 25));

  const platforms = overview.data?.platforms ?? { macos: 0, windows: 0, linux: 0, other: 0 };
  const platformTotal = Math.max(1, platforms.macos + platforms.windows + platforms.linux + platforms.other);
  const versions = overview.data?.versions ?? [];
  const versionTotal = Math.max(1, versions.reduce((acc, v) => acc + v.count, 0));

  return (
    <SectionState query={overview}>
      <SectionHeader
        kicker="Overview"
        title="LunarQuest Admin"
        description="Users, app versions, GitHub forks, and edge controls."
      >
        <Pill tone={overview.data?.latencyMs && overview.data.latencyMs > 400 ? "warn" : "ok"} live>
          D1 {overview.data?.latencyMs ?? "—"} ms
        </Pill>
      </SectionHeader>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4 [&>div]:h-full">
        <Reveal delay={0}>
          <Stat
            label="Active now"
            value={overview.data?.stats.activeNow ?? 0}
            format={fmt}
            sub={`${fmt(overview.data?.stats.activeDevices24h ?? 0)} active in 24h`}
            icon={clockIcon()}
            accent="text-cyan"
            spark={overview.data?.trends.map((point) => point.joined)}
            sparkColor="#38e0e8"
          />
        </Reveal>
        <Reveal delay={0.05}>
          <Stat
            label="Total users"
            value={overview.data?.stats.totalMembers ?? 0}
            format={fmt}
            sub={`${fmt(overview.data?.stats.desktopMembers ?? 0)} desktop · ${fmt(overview.data?.stats.extensionMembers ?? 0)} ext`}
            icon={peopleIcon()}
            spark={overview.data?.trends.map((point) => point.quests)}
          />
        </Reveal>
        <Reveal delay={0.1}>
          <Stat
            label="GitHub forks"
            value={github.data?.repo.forks ?? 0}
            format={fmt}
            sub={`${fmt(github.data?.repo.stars ?? 0)} stars · ${fmt(github.data?.repo.openIssues ?? 0)} issues`}
            icon={forkIcon()}
            accent="text-gold"
          />
        </Reveal>
        <Reveal delay={0.15}>
          <Stat
            label="Quests done"
            value={overview.data?.stats.totalQuests ?? 0}
            format={fmt}
            sub={`${fmt(overview.data?.stats.completions24h ?? 0)} today`}
            icon={checkIcon()}
            accent="text-ok"
            spark={overview.data?.trends.map((point) => point.orbs)}
            sparkColor="#3ddc97"
          />
        </Reveal>
      </div>

      {/* App Versions + OS Breakdown */}
      <div className="mt-3 grid gap-3 xl:grid-cols-2">
        <Panel label="App Versions" title="Version Adoption" actions={<Pill tone="muted">Updater</Pill>}>
          {versions.length === 0 ? (
            <Empty title="No version data yet." />
          ) : (
            <div className="space-y-3 p-5">
              {versions.slice(0, 6).map((v) => {
                const pct = Math.round((v.count / versionTotal) * 100);
                return (
                  <div key={v.version} className="space-y-1">
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className="text-ink">{v.version}</span>
                      <span className="text-mute">{fmt(v.count)} ({pct}%)</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                      <div className="h-full rounded-full bg-[#8b7cff]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        <Panel label="Platforms" title="OS Breakdown" actions={<Pill tone="muted">{fmt(platformTotal)} devices</Pill>}>
          <div className="space-y-3 p-5">
            {[
              { name: "macOS", count: platforms.macos, color: "#38e0e8" },
              { name: "Windows", count: platforms.windows, color: "#8b7cff" },
              { name: "Linux", count: platforms.linux, color: "#3ddc97" },
              { name: "Other", count: platforms.other, color: "#8c96ab" },
            ].map((os) => {
              const pct = Math.round((os.count / platformTotal) * 100);
              return (
                <div key={os.name} className="space-y-1">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="text-ink">{os.name}</span>
                    <span className="text-mute">{fmt(os.count)} ({pct}%)</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: os.color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>

      {/* GitHub Forks & Releases */}
      <div className="mt-3 grid gap-3 xl:grid-cols-[1.35fr_1fr]">
        <Panel
          label="Open Source"
          title="Recent GitHub Forks"
          actions={
            <a
              href={github.data?.repo.url || "https://github.com/The-Lunar-Org/lunarquest"}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[11px] text-mute hover:text-ink"
            >
              Open repo &rarr;
            </a>
          }
        >
          {(github.data?.recentForks?.length ?? 0) === 0 ? (
            <Empty title="No forks yet." />
          ) : (
            <div className="divide-y divide-line">
              {(github.data?.recentForks ?? []).slice(0, 6).map((f) => (
                <a
                  key={f.fullName}
                  href={f.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-white/[0.03]"
                >
                  {f.avatarUrl && (
                    <img src={f.avatarUrl} alt={f.owner} className="size-6 rounded-full border border-line-2 object-cover" />
                  )}
                  <span className="flex-1 truncate font-mono text-[12px] text-ink">{f.fullName}</span>
                  <span className="font-mono text-[10px] text-mute">pushed {relDate(f.pushedAt)}</span>
                  <Pill tone="muted">{f.stars} ★</Pill>
                </a>
              ))}
            </div>
          )}
        </Panel>

        <Panel label="GitHub Releases" title="Release Downloads" actions={<Pill tone="ok">{github.data?.repo.license || "MIT"}</Pill>}>
          {(github.data?.releases?.length ?? 0) === 0 ? (
            <Empty title="No GitHub releases published." />
          ) : (
            <div className="divide-y divide-line">
              {(github.data?.releases ?? []).map((r) => (
                <a
                  key={r.tag}
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-white/[0.03]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-mono text-[12px] text-ink">{r.tag}</div>
                    <div className="font-mono text-[10px] text-mute">{relDate(r.publishedAt)}</div>
                  </div>
                  <Pill tone="ok">{fmt(r.downloads)} downloads</Pill>
                </a>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {/* 14-Day Chart + Edge Controls */}
      <div className="mt-3 grid gap-3 xl:grid-cols-[1.35fr_1fr]">
        <Panel label="14-Day Activity" title="Quests & Orbs" actions={<Pill tone="ok" live>Live</Pill>}>
          <div className="h-56 p-3 pr-5">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={overview.data?.trends ?? []} margin={{ top: 8, right: 14, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="gQuests" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6e5bff" stopOpacity={0.5} />
                    <stop offset="100%" stopColor="#6e5bff" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gOrbs" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f5c04e" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#f5c04e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#1e2430" vertical={false} />
                <XAxis dataKey="day" tick={{ fill: "#565e73", fontSize: 10, fontFamily: "JetBrains Mono" }} tickFormatter={(value: string) => value.slice(5)} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "#565e73", fontSize: 10, fontFamily: "JetBrains Mono" }} axisLine={false} tickLine={false} width={54} />
                <Tooltip content={<ChartTip />} cursor={{ stroke: "#2a3140", strokeDasharray: "3 3" }} />
                {showQuests && (
                  <Area type="monotone" dataKey="quests" name="Quests" stroke="#8b7cff" strokeWidth={2} fill="url(#gQuests)" activeDot={{ r: 4, stroke: "#0b0e14", strokeWidth: 2, fill: "#8b7cff" }} />
                )}
                {showOrbs && (
                  <Area type="monotone" dataKey="orbs" name="Orbs" stroke="#f5c04e" strokeWidth={1.5} fill="url(#gOrbs)" activeDot={{ r: 4, stroke: "#0b0e14", strokeWidth: 2, fill: "#f5c04e" }} />
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-y-1 border-t border-line font-mono text-[10px] uppercase tracking-widest text-faint">
            <button
              type="button"
              onClick={() => setShowQuests((prev) => !prev)}
              className={`flex items-center gap-2 px-5 py-2.5 text-left transition-opacity hover:text-ink ${showQuests ? "opacity-100" : "opacity-40"}`}
            >
              <i className="size-1.5 rounded-full bg-[#8b7cff]" /> Quests
            </button>
            <button
              type="button"
              onClick={() => setShowOrbs((prev) => !prev)}
              className={`flex items-center gap-2 px-5 py-2.5 text-left transition-opacity hover:text-ink ${showOrbs ? "opacity-100" : "opacity-40"}`}
            >
              <i className="size-1.5 rounded-full bg-[#f5c04e]" /> Orbs
            </button>
          </div>
        </Panel>

        <Panel label="Controls" title="Edge Switches">
          <div className="divide-y divide-line">
            <SwitchRow
              label="Pause telemetry"
              description="Stop incoming heartbeat & quest logs"
              checked={Boolean(cfg?.pauseIngestion)}
              onChange={(value) => config.mutate({ pauseIngestion: value })}
            />
            <SwitchRow
              label="Pause support"
              description="Disable new support ticket submissions"
              checked={Boolean(cfg?.pauseSupport)}
              onChange={(value) => config.mutate({ pauseSupport: value })}
            />
            <SwitchRow
              label="Strict auto-ban"
              description="Auto-shadowban high-risk anomalies"
              checked={Boolean(cfg?.strictAutoShadowban)}
              onChange={(value) => config.mutate({ strictAutoShadowban: value })}
            />
          </div>
          <div className="flex items-center justify-between border-t border-line px-5 py-3">
            <Button
              small
              variant="danger-ghost"
              onClick={() =>
                confirm({
                  title: "Export D1 Snapshot",
                  body: "Download the full D1 database snapshot as JSON?",
                  actionLabel: "Export",
                  run: async () => {
                    try {
                      const payload = await api<{ snapshot: unknown }>("/api/admin/snapshot");
                      const blob = new Blob([JSON.stringify(payload.snapshot, null, 2)], { type: "application/json" });
                      const url = URL.createObjectURL(blob);
                      const anchor = document.createElement("a");
                      anchor.href = url;
                      anchor.download = "lunarquest-d1-snapshot.json";
                      anchor.click();
                      URL.revokeObjectURL(url);
                      toast("Snapshot exported.", "ok");
                    } catch (error) {
                      toast(error instanceof Error ? error.message : "Snapshot failed.", "danger");
                    }
                  },
                })
              }
            >
              ↓ Export D1 JSON
            </Button>
            <span className="font-mono text-[10px] uppercase tracking-widest text-faint">Audit-logged</span>
          </div>
        </Panel>
      </div>

      {/* Support + Integrity */}
      <div className="mt-3 grid gap-3 xl:grid-cols-2">
        <Panel
          label="Support"
          title="Open Tickets"
          actions={<Button small variant="ghost" onClick={() => onNavigate("support")}>View all &rarr;</Button>}
        >
          {(support.data?.requests?.length ?? 0) === 0 ? (
            <Empty title="No open tickets." />
          ) : (
            <div className="divide-y divide-line">
              {(support.data?.requests ?? []).map((request) => (
                <button key={request.id} type="button" onClick={() => onNavigate("support")} className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-white/[0.03]">
                  <span className="flex-1 truncate text-[13px] font-medium">{request.title || request.ticket_id}</span>
                  <span className="rounded border border-line-2 px-1.5 py-0.5 font-mono text-[10px] text-mute">{request.platform || "app"}</span>
                  <Pill tone={request.status === "open" ? "warn" : "muted"}>{request.status}</Pill>
                </button>
              ))}
            </div>
          )}
        </Panel>

        <Panel
          label="Moderation"
          title="Integrity Score"
          actions={<Button small variant="ghost" onClick={() => onNavigate("abuse")}>Inspect &rarr;</Button>}
        >
          <div className="flex flex-wrap items-center gap-6 px-5 py-5">
            <Gauge value={integrity} color={integrity >= 90 ? "#3ddc97" : integrity >= 60 ? "#ffc857" : "#ff6b6b"} label="score" />
            <div className="min-w-0 flex-1 space-y-2.5">
              {[
                ["Flagged", fmt(flagged), flagged > 0 ? "text-warn" : "text-ink"],
                ["Banned", fmt(banned), banned > 0 ? "text-danger" : "text-ink"],
                ["Events", fmt(events), "text-ink"],
              ].map(([label, value, tone]) => (
                <div key={label} className="flex items-baseline justify-between gap-3 border-b border-line pb-2 last:border-0 last:pb-0">
                  <span className="micro-label">{label}</span>
                  <span className={`font-mono text-[14px] font-semibold tabular-nums ${tone}`}>{value}</span>
                </div>
              ))}
            </div>
          </div>
        </Panel>
      </div>
    </SectionState>
  );
}

function ChartTip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string; dataKey?: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line-2 bg-panel-2/95 px-3 py-2 font-mono text-[11px] shadow-xl shadow-black/60 backdrop-blur">
      <div className="mb-1.5 text-[9.5px] uppercase tracking-[0.18em] text-faint">{label}</div>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="flex items-center gap-2 py-0.5">
          <i className="size-1.5 rounded-full" style={{ background: entry.color }} />
          <span className="text-mute">{entry.name}</span>
          <span className="ml-auto pl-3 text-ink">{nf.format(Number(entry.value) || 0)}</span>
        </div>
      ))}
    </div>
  );
}

function SwitchRow({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3.5">
      <div>
        <div className="text-[13px] font-medium">{label}</div>
        <div className="mt-0.5 text-[11.5px] text-mute">{description}</div>
      </div>
      <Toggle checked={checked} onChange={onChange} />
    </div>
  );
}

function peopleIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="9" cy="8" r="3" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /><path d="M16 4a3 3 0 0 1 0 6M18 14c2 .8 3 2.8 3 5" /></svg>;
}
function checkIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m4 12 5 5L20 6" /></svg>;
}
function forkIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><circle cx="18" cy="6" r="3"/><path d="M18 9v2c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1V9"/><path d="M12 12v3"/></svg>;
}
function clockIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>;
}
