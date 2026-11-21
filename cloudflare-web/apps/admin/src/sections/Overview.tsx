import { useMutation, useQuery } from "@tanstack/react-query";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api, post } from "@/api/client";
import { SectionHeader, SectionState } from "@/components/shell";
import { Button, Empty, Panel, Pill, Stat, Toggle } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import type { OverviewResponse, SupportRow } from "@/api/types";

const nf = new Intl.NumberFormat("en-US");
const fmt = (value: unknown) => nf.format(Number(value) || 0);

export default function Overview({ onNavigate }: { onNavigate: (section: "members" | "abuse" | "audit" | "support" | "moderation" | "catalog" | "release") => void }) {
  const { toast, confirm } = useApp();
  const overview = useQuery({
    queryKey: ["overview"],
    queryFn: () => api<OverviewResponse>("/api/admin/overview"),
    refetchInterval: 45_000,
  });
  const support = useQuery({
    queryKey: ["support", "all"],
    queryFn: () => api<{ requests: SupportRow[] }>("/api/admin/support?status=open&limit=4"),
  });

  const config = useMutation({
    mutationFn: (patch: Record<string, unknown>) => post<{ config: OverviewResponse["config"] }>("/api/admin/config", patch),
    onSuccess: (payload) => {
      toast("Edge config updated.", "ok");
      overview.refetch();
      void payload;
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Config update failed.", "danger"),
  });

  const setLeaderboardStatus = useMutation({
    mutationFn: (status: "live" | "in_build") => post("/api/admin/config", { leaderboardStatus: status }),
    onSuccess: (_payload, status) => {
      toast(status === "live" ? "Public standings set to live." : "Public standings set to in build.", "ok");
      overview.refetch();
    },
    onError: (error) => toast(error instanceof Error ? error.message : "State update failed.", "danger"),
  });

  const live = overview.data?.leaderboardStatus === "live";
  const cfg = overview.data?.config;

  return (
    <SectionState query={overview}>
      <SectionHeader
        kicker="Overview"
        title="Mission Overview"
        description="Real-time edge telemetry, verification state, and emergency controls."
      >
        <Pill tone={overview.data?.latencyMs && overview.data.latencyMs > 400 ? "warn" : "ok"} live>
          D1 {overview.data?.latencyMs ?? "—"} ms
        </Pill>
      </SectionHeader>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Verified runners" value={fmt(overview.data?.stats.totalMembers)} sub="Opt-in public records" icon={peopleIcon()} />
        <Stat label="Quests completed" value={fmt(overview.data?.stats.totalQuests)} sub="Verified completions" icon={checkIcon()} accent="text-ok" />
        <Stat label="Total orbs" value={fmt(overview.data?.stats.totalOrbs)} sub="Community rewards" icon={sparkIcon()} accent="text-gold" />
        <Stat label="Emulated hours" value={fmt(overview.data?.stats.totalHours)} sub={`${fmt(overview.data?.stats.activeNow)} active now`} icon={clockIcon()} accent="text-cyan" />
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-[1.35fr_1fr]">
        {/* Trend charts */}
        <Panel label="FLEET TELEMETRY / 14 DAYS" title="Quest & Orb Velocity" actions={<Pill tone={live ? "ok" : "warn"} live>{live ? "Live" : "In build"}</Pill>}>
          <div className="h-56 p-3 pr-5">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={overview.data?.trends ?? []} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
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
                <Tooltip
                  contentStyle={{ background: "#141822", border: "1px solid #2a3140", borderRadius: 10, fontFamily: "JetBrains Mono", fontSize: 11 }}
                  labelStyle={{ color: "#828aa0" }}
                  cursor={{ stroke: "#2a3140" }}
                />
                <Area type="monotone" dataKey="quests" stroke="#8b7cff" strokeWidth={2} fill="url(#gQuests)" />
                <Area type="monotone" dataKey="orbs" stroke="#f5c04e" strokeWidth={1.5} fill="url(#gOrbs)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-3 border-t border-line font-mono text-[10px] uppercase tracking-widest text-faint">
            <div className="px-5 py-2.5"><span className="text-ion">—</span> quests/day</div>
            <div className="px-5 py-2.5"><span className="text-gold">—</span> orbs/day</div>
            <div className="px-5 py-2.5"><span className="text-ok">+{fmt(overview.data?.trends.reduce((sum, point) => sum + point.joined, 0))}</span> new runners (14d)</div>
          </div>
        </Panel>

        {/* Release engineering */}
        <Panel
          label="Release Engineering"
          title="Current Edge Version"
          actions={<Pill tone="info">{cfg?.channel ?? "stable"}</Pill>}
        >
          <div className="grid grid-cols-2 gap-px bg-line">
            {[
              ["App Version", cfg?.appVersion ? `v${cfg.appVersion}` : "—"],
              ["Installer Build", cfg?.installerVersion ? `v${cfg.installerVersion}` : "—"],
              ["Leaderboard Visibility", live ? "Live" : "In build"],
              ["Catalog Campaigns", fmt(overview.data?.counts.campaigns)],
            ].map(([label, value]) => (
              <div key={label} className="bg-panel px-5 py-4">
                <div className="micro-label mb-1.5">{label}</div>
                <div className="font-mono text-[15px] font-semibold">{value}</div>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2 p-3">
            <Pill tone={live ? "ok" : "warn"} live>{live ? "Live" : "Restricted"}</Pill>
            <div className="flex gap-2">
              <Button small variant={live ? "ghost" : "primary"} disabled={setLeaderboardStatus.isPending} onClick={() => setLeaderboardStatus.mutate("in_build")}>In Build</Button>
              <Button small variant={live ? "primary" : "ghost"} disabled={setLeaderboardStatus.isPending} onClick={() => setLeaderboardStatus.mutate("live")}>Live</Button>
              <Button small variant="ghost" onClick={() => onNavigate("release")}>Configure →</Button>
            </div>
          </div>
        </Panel>
      </div>

      {/* System health */}
      <div className="mt-3 grid gap-3 xl:grid-cols-[1.35fr_1fr]">
        <Panel label="System Health" title="Edge Pulse" actions={<Pill tone="ok" live>Operational</Pill>}>
          <div className="grid grid-cols-2 gap-px bg-line">
            {[
              ["Endpoint Latency", `${overview.data?.latencyMs ?? "—"} ms`],
              ["D1 Members / Events", `${fmt(overview.data?.counts.members)} / ${fmt(overview.data?.counts.events)}`],
              ["Open Support", fmt(overview.data?.counts.openSupport)],
              ["Banned Records", fmt(overview.data?.counts.banned)],
            ].map(([label, value]) => (
              <div key={label} className="bg-panel px-5 py-4">
                <div className="micro-label mb-1.5">{label}</div>
                <div className="font-mono text-[15px] font-semibold">{value}</div>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-line px-5 py-2.5 font-mono text-[10px] uppercase tracking-widest text-faint">
            <span>D1 response synced</span>
            <span>Cloudflare D1 · Zero Edge Cache</span>
          </div>
        </Panel>

        {/* Emergency kill-switches */}
        <Panel label="Edge Kill-Switches" title="Emergency Controls">
          <div className="divide-y divide-line">
            <SwitchRow
              label="Pause leaderboard ingestion"
              description="Read-only lockdown: immediately reject every new quest completion at edge."
              checked={Boolean(cfg?.pauseIngestion)}
              onChange={(value) => config.mutate({ pauseIngestion: value })}
            />
            <SwitchRow
              label="Pause support submissions"
              description="Halt new bug reports and game requests at the Cloudflare edge."
              checked={Boolean(cfg?.pauseSupport)}
              onChange={(value) => config.mutate({ pauseSupport: value })}
            />
            <SwitchRow
              label="Strict auto-shadowban"
              description="Silently discard anomalous or high-risk telemetry with synthetic 200 OK."
              checked={Boolean(cfg?.strictAutoShadowban)}
              onChange={(value) => config.mutate({ strictAutoShadowban: value })}
            />
            <SwitchRow
              label="Sponsored mini-ad slot (15-min quest window)"
              description="Render low-resource muted sponsorship container inside desktop app."
              checked={Boolean(cfg?.adsEnabled)}
              onChange={(value) => config.mutate({ adsEnabled: value })}
            />
            <div className="flex items-center justify-between gap-4 px-5 py-3.5">
              <div>
                <div className="text-[13px] font-medium">Ad activation runner threshold</div>
                <div className="mt-0.5 text-[11.5px] text-mute">Minimum active runners required before sponsorship containers activate.</div>
              </div>
              <input
                type="number"
                min={0}
                defaultValue={cfg?.adActivationUserThreshold ?? 10000}
                key={cfg?.adActivationUserThreshold}
                onBlur={(event) => {
                  const next = Number(event.target.value) || 0;
                  if (next !== cfg?.adActivationUserThreshold) config.mutate({ adActivationUserThreshold: next });
                }}
                className="w-28 rounded-lg border border-line-2 bg-void/60 px-2.5 py-1.5 text-right font-mono text-[12.5px] outline-none focus:border-ion/50"
              />
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-line px-5 py-3">
            <Button
              small
              variant="danger-ghost"
              onClick={() =>
                confirm({
                  title: "Export Full D1 Snapshot",
                  body: "Download the complete canonical ledger as JSON? This includes members, events, telemetry, bans, and audit state.",
                  actionLabel: "Export snapshot",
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
                      toast("D1 snapshot exported.", "ok");
                    } catch (error) {
                      toast(error instanceof Error ? error.message : "Snapshot failed.", "danger");
                    }
                  },
                })
              }
            >
              ↓ Export Full D1 Snapshot
            </Button>
            <span className="font-mono text-[10px] uppercase tracking-widest text-faint">Every toggle is audit-logged</span>
          </div>
        </Panel>
      </div>

      {/* Queues preview */}
      <div className="mt-3 grid gap-3 xl:grid-cols-2">
        <Panel
          label="Support Queue"
          title="Latest Triage Requests"
          actions={<Button small variant="ghost" onClick={() => onNavigate("support")}>Open queue →</Button>}
        >
          {(support.data?.requests?.length ?? 0) === 0 ? (
            <Empty title="No support requests pending triage." />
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
          label="Anti-Cheat Watch"
          title="Integrity Flags"
          actions={<Button small variant="ghost" onClick={() => onNavigate("moderation")}>Inspect records →</Button>}
        >
          {Number(overview.data?.counts.flagged) === 0 ? (
            <Empty title="No anomalous records currently flagged." />
          ) : (
            <div className="flex items-center gap-3 px-5 py-6">
              <Pill tone="warn" live>{fmt(overview.data?.counts.flagged)} flagged</Pill>
              <span className="text-xs text-mute">Review the integrity ledger before acting.</span>
            </div>
          )}
        </Panel>
      </div>
    </SectionState>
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
function sparkIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 12h4l2-6 4 12 2-6h6" /></svg>;
}
function clockIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7" /></svg>;
}
