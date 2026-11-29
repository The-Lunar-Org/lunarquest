import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, post } from "@/api/client";
import { SectionHeader, SectionState } from "@/components/shell";
import { Button, Empty, Panel, Pill, type Tone } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import type { AbuseFlagRow, BanRow } from "@/api/types";

const shortDate = (value: string | undefined) =>
  !value ? "—" : new Date(value).toLocaleString([], { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" });

const MODE_TONE: Record<string, Tone> = { PERM: "danger", TEMP: "warn", SHADOW: "muted", HWID_PENDING: "warn", HWID_ACTIVE: "danger" };

export default function Abuse() {
  const { toast, confirm } = useApp();
  const queryClient = useQueryClient();
  const [target, setTarget] = useState("");
  const [mode, setMode] = useState("TEMP");
  const [duration, setDuration] = useState("24h");
  const [reason, setReason] = useState("");

  const bans = useQuery({ queryKey: ["bans"], queryFn: () => api<{ bans: BanRow[] }>("/api/admin/bans") });
  const flags = useQuery({ queryKey: ["flags"], queryFn: () => api<{ flags: AbuseFlagRow[] }>("/api/admin/abuse/flags") });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["bans"] });
    void queryClient.invalidateQueries({ queryKey: ["flags"] });
    void queryClient.invalidateQueries({ queryKey: ["audit"] });
    void queryClient.invalidateQueries({ queryKey: ["overview"] });
  };

  const createBan = useMutation({
    mutationFn: (body: Record<string, unknown>) => post("/api/admin/bans", body),
    onSuccess: () => {
      toast("Ban applied.", "ok");
      setTarget("");
      setReason("");
      invalidate();
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Ban failed.", "danger"),
  });

  const liftBan = useMutation({
    mutationFn: (id: string) => post("/api/admin/bans/lift", { id }),
    onSuccess: () => {
      toast("Ban lifted.", "ok");
      invalidate();
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Unable to lift ban.", "danger"),
  });

  const resolveFlag = useMutation({
    mutationFn: (id: string) => post("/api/admin/abuse/flags/resolve", { id }),
    onSuccess: () => {
      toast("Flag resolved.", "ok");
      invalidate();
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Unable to resolve flag.", "danger"),
  });

  const submitBan = (event: React.FormEvent) => {
    event.preventDefault();
    if (!target.trim() || reason.trim().length < 3) {
      toast("Enter a target and a reason of at least 3 characters.", "warn");
      return;
    }
    const value = target.trim();
    const body = value.startsWith("usr_") ? { userId: value, mode, duration, reason: reason.trim() } : { deviceHash: value, mode, duration, reason: reason.trim() };
    createBan.mutate(body);
  };

  const flagList = flags.data?.flags ?? [];

  return (
    <SectionState query={bans}>
      <SectionHeader
        kicker="Abuse & Enforcement"
        title="Bans & Protection"
        description="Permanent, timed, and silent shadow bans. Timed bans lift automatically."
      >
        <Button small variant="ghost" onClick={() => bans.refetch()}>↻ Refresh</Button>
      </SectionHeader>

      <Panel label="Enforcement Action" title="Issue Ban or Telemetry Drop" className="mb-3">
        <p className="px-5 pt-4 text-[12.5px] text-mute">Apply temporary timeouts, irreversible hardware blacklists, or silent edge shadow-bans.</p>
        <form onSubmit={submitBan} className="p-5">
          <div className="grid gap-3 md:grid-cols-[180px_160px_1fr]">
            <label className="block">
              <span className="micro-label mb-1.5 block">Mode</span>
              <select value={mode} onChange={(event) => setMode(event.target.value)} className="w-full rounded-lg border border-line-2 bg-panel-2 px-2.5 py-2 font-mono text-[12px] outline-none">
                <option value="TEMP">Temporary Ban (Auto-lift)</option>
                <option value="PERM">Permanent Ban</option>
                <option value="SHADOW">Shadow Ban (Silent)</option>
              </select>
            </label>
            <label className="block">
              <span className="micro-label mb-1.5 block">Duration</span>
              <select value={duration} onChange={(event) => setDuration(event.target.value)} disabled={mode !== "TEMP"} className="w-full rounded-lg border border-line-2 bg-panel-2 px-2.5 py-2 font-mono text-[12px] outline-none disabled:opacity-40">
                <option value="1h">1 hour</option>
                <option value="24h">24 hours</option>
                <option value="7d">7 days</option>
                <option value="30d">30 days</option>
              </select>
            </label>
            <label className="block">
              <span className="micro-label mb-1.5 block">Target (user / device / network)</span>
              <input
                value={target}
                onChange={(event) => setTarget(event.target.value)}
                placeholder="usr_… or device_hash prefix"
                className="w-full rounded-lg border border-line-2 bg-void/60 px-3 py-2 font-mono text-[12.5px] outline-none placeholder:text-faint focus:border-ion/50"
              />
            </label>
          </div>
          <div className="mt-3 flex gap-3">
            <input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Mandatory audit trail reason (e.g. Memory manipulation, speed-hack, profanity)"
              className="flex-1 rounded-lg border border-line-2 bg-void/60 px-3 py-2 text-[12.5px] outline-none placeholder:text-faint focus:border-ion/50"
            />
            <Button type="submit" variant="danger" disabled={createBan.isPending}>⊘ Apply Sanction</Button>
          </div>
        </form>
      </Panel>

      <Panel
        label="Ban Registry"
        title={`Active Ban Registry · ${(bans.data?.bans ?? []).length} bans`}
        className="mb-3"
        actions={<span className="hidden font-mono text-[10px] uppercase tracking-widest text-faint md:inline">Shadow bans return a synthetic 200 OK</span>}
      >
        {(bans.data?.bans ?? []).length === 0 ? (
          <Empty title="No active or recorded bans." />
        ) : (
          <div className="divide-y divide-line/70">
            {(bans.data?.bans ?? []).map((ban) => (
              <div key={ban.id} className="flex flex-col items-start gap-1.5 px-5 py-3 text-[12.5px] sm:flex-row sm:items-center sm:gap-3 sm:py-2.5">
                <Pill tone={MODE_TONE[ban.mode] ?? "muted"}>{ban.mode}</Pill>
                <div className="w-full min-w-0 flex-1">
                  <div className="font-mono text-[11px] text-ink-2">
                    {ban.device_hash ? `Device ${ban.device_hash.slice(0, 14)}…` : ban.network_hash ? `Network ${ban.network_hash.slice(0, 14)}…` : ban.member_id || "—"}
                  </div>
                  <div className="truncate text-[11.5px] text-mute">{ban.reason}</div>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-mono text-[10.5px] text-mute">{ban.mode === "TEMP" ? `Lifts ${shortDate(ban.expires_at)}` : ban.mode === "PERM" ? "Permanent" : "Silent"}</span>
                  <span className="text-faint">·</span>
                  <span className="font-mono text-[10.5px] text-faint">Logged {shortDate(ban.created_at)}</span>
                </div>
                {Number(ban.active) === 1 ? (
                  <Button small variant="ghost" onClick={() => confirm({ title: "Lift ban", body: `Lift the ${ban.mode} sanction? The member is restored to public standings automatically.`, actionLabel: "Lift ban", run: () => liftBan.mutate(ban.id) })}>
                    Lift
                  </Button>
                ) : (
                  <Pill tone="muted">Lifted</Pill>
                )}
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel label="Heuristic Detections" title={`Automated Abuse Flags · ${flagList.filter((flag) => !Number(flag.resolved)).length} open`} className="mb-3">
        {flagList.length === 0 ? (
          <Empty title="No automated abuse flags recorded." />
        ) : (
          <div className="divide-y divide-line/70">
            {flagList.map((flag) => (
              <div key={flag.id} className="flex flex-col items-start gap-1.5 px-5 py-3 text-[12.5px] sm:flex-row sm:items-center sm:gap-3 sm:py-2.5">
                <span className="rounded border border-line-2 px-1.5 py-0.5 font-mono text-[10px] text-mute">{flag.kind}</span>
                <div className="w-full min-w-0 flex-1">
                  <div className="font-mono text-[11px] text-ink-2">{flag.member_id ? `${flag.member_id.slice(0, 16)}…` : flag.device_hash ? `${flag.device_hash.slice(0, 16)}…` : "—"}</div>
                  <div className="truncate text-[11.5px] text-mute">{flag.detail}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold ${Number(flag.risk_score) >= 70 ? "bg-danger/15 text-danger" : Number(flag.risk_score) >= 40 ? "bg-warn/15 text-warn" : "bg-ok/10 text-ok"}`}>{flag.risk_score}</span>
                  <span className="font-mono text-[10.5px] text-faint">{shortDate(flag.created_at)}</span>
                </div>
                {Number(flag.resolved) === 1 ? <Pill tone="muted">Resolved</Pill> : <Button small variant="ghost" onClick={() => resolveFlag.mutate(flag.id)}>Resolve</Button>}
              </div>
            ))}
          </div>
        )}
      </Panel>

    </SectionState>
  );
}
