import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, post } from "@/api/client";
import { SectionHeader, SectionState } from "@/components/shell";
import { Button, Empty, Panel, Pill, Toggle } from "@/components/ui";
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
    queryFn: () => api<{ requests: SupportRow[] }>("/api/admin/support?status=open&limit=5"),
  });

  const config = useMutation({
    mutationFn: (patch: Record<string, unknown>) => post<{ config: OverviewResponse["config"] }>("/api/admin/config", patch),
    onSuccess: () => {
      toast("Saved.", "ok");
      overview.refetch();
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Update failed.", "danger"),
  });

  const cfg = overview.data?.config;
  const flagged = Number(overview.data?.counts.flagged ?? 0);
  const banned = Number(overview.data?.counts.banned ?? 0);
  const events = Number(overview.data?.counts.events ?? 0);

  const platforms = overview.data?.platforms ?? { macos: 0, windows: 0, linux: 0, other: 0 };
  const platformTotal = Math.max(1, platforms.macos + platforms.windows + platforms.linux + platforms.other);
  const versions = overview.data?.versions ?? [];
  const versionTotal = Math.max(1, versions.reduce((acc, v) => acc + v.count, 0));

  return (
    <SectionState query={overview}>
      <SectionHeader
        kicker="Overview"
        title="LunarQuest"
        description="Users, app versions, and GitHub forks."
      >
        <Pill tone={overview.data?.latencyMs && overview.data.latencyMs > 400 ? "warn" : "ok"}>
          D1 {overview.data?.latencyMs ?? "—"} ms
        </Pill>
      </SectionHeader>

      {/* Plain, high-contrast metric strip */}
      <div className="grid grid-cols-2 divide-y divide-line border border-line bg-panel md:grid-cols-4 md:divide-x md:divide-y-0 rounded-lg">
        <MetricCell
          label="Active now"
          value={fmt(overview.data?.stats.activeNow ?? 0)}
          sub={`${fmt(overview.data?.stats.activeDevices24h ?? 0)} in 24h`}
        />
        <MetricCell
          label="Total users"
          value={fmt(overview.data?.stats.totalMembers ?? 0)}
          sub={`${fmt(overview.data?.stats.desktopMembers ?? 0)} desktop · ${fmt(overview.data?.stats.extensionMembers ?? 0)} ext`}
        />
        <MetricCell
          label="GitHub forks"
          value={fmt(github.data?.repo.forks ?? 0)}
          sub={`${fmt(github.data?.repo.stars ?? 0)} stars · ${fmt(github.data?.repo.openIssues ?? 0)} issues`}
        />
        <MetricCell
          label="Quests completed"
          value={fmt(overview.data?.stats.totalQuests ?? 0)}
          sub={`${fmt(overview.data?.stats.completions24h ?? 0)} today`}
        />
      </div>

      {/* App Versions + OS Breakdown */}
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel label="Updater" title="App Versions">
          {versions.length === 0 ? (
            <Empty title="No version data yet." />
          ) : (
            <div className="divide-y divide-line">
              {versions.slice(0, 6).map((v) => {
                const pct = Math.round((v.count / versionTotal) * 100);
                return (
                  <div key={v.version} className="flex items-center gap-4 px-5 py-2.5 font-mono text-[12px]">
                    <span className="w-24 truncate text-ink">{v.version}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded bg-white/[0.06]">
                      <div className="h-full bg-ion-2" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-20 text-right tabular-nums text-mute">{fmt(v.count)} ({pct}%)</span>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        <Panel label="Platforms" title="OS Breakdown" actions={<span className="font-mono text-[11px] text-mute">{fmt(platformTotal)} total</span>}>
          <div className="divide-y divide-line">
            {[
              { name: "macOS", count: platforms.macos },
              { name: "Windows", count: platforms.windows },
              { name: "Linux", count: platforms.linux },
              { name: "Other", count: platforms.other },
            ].map((os) => {
              const pct = Math.round((os.count / platformTotal) * 100);
              return (
                <div key={os.name} className="flex items-center gap-4 px-5 py-2.5 font-mono text-[12px]">
                  <span className="w-24 text-ink">{os.name}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded bg-white/[0.06]">
                    <div className="h-full bg-ink-2" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-20 text-right tabular-nums text-mute">{fmt(os.count)} ({pct}%)</span>
                </div>
              );
            })}
          </div>
        </Panel>
      </div>

      {/* GitHub Forks & Releases */}
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <Panel
          label="GitHub"
          title="Recent Forks"
          actions={
            <a
              href={github.data?.repo.url || "https://github.com/The-Lunar-Org/lunarquest"}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[11px] text-mute hover:text-ink"
            >
              The-Lunar-Org/lunarquest &rarr;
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
                  className="flex items-center gap-3 px-5 py-2.5 transition-colors hover:bg-white/[0.03]"
                >
                  {f.avatarUrl && (
                    <img src={f.avatarUrl} alt={f.owner} className="size-5 rounded-full object-cover" />
                  )}
                  <span className="flex-1 truncate font-mono text-[12px] text-ink">{f.fullName}</span>
                  <span className="font-mono text-[11px] text-mute">{relDate(f.pushedAt)}</span>
                  <span className="font-mono text-[11px] text-mute">{f.stars} ★</span>
                </a>
              ))}
            </div>
          )}
        </Panel>

        <Panel label="Releases" title="GitHub Releases" actions={<Pill tone="muted">{github.data?.repo.license || "MIT"}</Pill>}>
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
                  className="flex items-center justify-between gap-3 px-5 py-2.5 transition-colors hover:bg-white/[0.03]"
                >
                  <div className="min-w-0">
                    <div className="truncate font-mono text-[12px] text-ink">{r.tag}</div>
                    <div className="font-mono text-[10px] text-mute">{relDate(r.publishedAt)}</div>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-mute">{fmt(r.downloads)} dl</span>
                </a>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {/* 14-Day Activity + Controls */}
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <Panel label="Activity" title="14-Day Trend">
          <div className="h-52 p-3 pr-5">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={overview.data?.trends ?? []} margin={{ top: 8, right: 14, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#22262f" vertical={false} />
                <XAxis dataKey="day" tick={{ fill: "#676f80", fontSize: 10, fontFamily: "JetBrains Mono" }} tickFormatter={(value: string) => value.slice(5)} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "#676f80", fontSize: 10, fontFamily: "JetBrains Mono" }} axisLine={false} tickLine={false} width={54} />
                <Tooltip content={<ChartTip />} />
                {showQuests && (
                  <Line type="monotone" dataKey="quests" name="Quests" stroke="#3b82f6" strokeWidth={2} dot={false} />
                )}
                {showOrbs && (
                  <Line type="monotone" dataKey="orbs" name="Orbs" stroke="#94a3b8" strokeWidth={1.5} dot={false} />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="flex gap-4 border-t border-line px-5 py-2 font-mono text-[11px] text-mute">
            <button type="button" onClick={() => setShowQuests((p) => !p)} className={showQuests ? "text-ink" : "opacity-40"}>
              Quests
            </button>
            <button type="button" onClick={() => setShowOrbs((p) => !p)} className={showOrbs ? "text-ink" : "opacity-40"}>
              Orbs
            </button>
          </div>
        </Panel>

        <Panel label="Settings" title="Controls">
          <div className="divide-y divide-line">
            <SwitchRow
              label="Pause telemetry"
              description="Stop incoming quest & heartbeat logs"
              checked={Boolean(cfg?.pauseIngestion)}
              onChange={(value) => config.mutate({ pauseIngestion: value })}
            />
            <SwitchRow
              label="Pause support"
              description="Disable new support tickets"
              checked={Boolean(cfg?.pauseSupport)}
              onChange={(value) => config.mutate({ pauseSupport: value })}
            />
            <SwitchRow
              label="Strict auto-ban"
              description="Auto-ban flagged anomalies"
              checked={Boolean(cfg?.strictAutoShadowban)}
              onChange={(value) => config.mutate({ strictAutoShadowban: value })}
            />
          </div>
          <div className="flex items-center justify-between border-t border-line px-5 py-2.5">
            <Button
              small
              variant="danger-ghost"
              onClick={() =>
                confirm({
                  title: "Export D1 JSON",
                  body: "Download the D1 database snapshot as JSON?",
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
                      toast("Exported.", "ok");
                    } catch (error) {
                      toast(error instanceof Error ? error.message : "Export failed.", "danger");
                    }
                  },
                })
              }
            >
              Export JSON
            </Button>
            <span className="font-mono text-[10px] text-faint">
              Flagged {fmt(flagged)} · Banned {fmt(banned)} · Events {fmt(events)}
            </span>
          </div>
        </Panel>
      </div>

      {/* Support Queue */}
      <div className="mt-4">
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
                <button key={request.id} type="button" onClick={() => onNavigate("support")} className="flex w-full items-center gap-3 px-5 py-2.5 text-left transition-colors hover:bg-white/[0.03]">
                  <span className="flex-1 truncate text-[13px]">{request.title || request.ticket_id}</span>
                  <span className="font-mono text-[11px] text-mute">{request.platform || "app"}</span>
                  <Pill tone={request.status === "open" ? "warn" : "muted"}>{request.status}</Pill>
                </button>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </SectionState>
  );
}

function MetricCell({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="px-5 py-4">
      <div className="text-[11px] font-medium uppercase tracking-wider text-mute">{label}</div>
      <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">{value}</div>
      <div className="mt-0.5 font-mono text-[11px] text-faint">{sub}</div>
    </div>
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
    <div className="rounded-lg border border-line-2 bg-panel-2 px-3 py-2 font-mono text-[11px]">
      <div className="mb-1 text-[10px] text-faint">{label}</div>
      {payload.map((entry) => (
        <div key={entry.dataKey} className="flex items-center gap-3 py-0.5">
          <span className="text-mute">{entry.name}</span>
          <span className="ml-auto tabular-nums text-ink">{nf.format(Number(entry.value) || 0)}</span>
        </div>
      ))}
    </div>
  );
}

function SwitchRow({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3">
      <div>
        <div className="text-[13px] font-medium">{label}</div>
        <div className="text-[11.5px] text-mute">{description}</div>
      </div>
      <Toggle checked={checked} onChange={onChange} />
    </div>
  );
}
