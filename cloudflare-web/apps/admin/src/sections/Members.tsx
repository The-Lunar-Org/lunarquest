import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { api, post } from "@/api/client";
import { SectionHeader, SectionState } from "@/components/shell";
import { Button, Empty, Panel, Pill, Segmented, type Tone } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import type { MemberDetailResponse, MemberEventRow, MemberRow } from "@/api/types";

const nf = new Intl.NumberFormat("en-US");
const fmt = (value: number) => nf.format(Number(value) || 0);
const shortDate = (value: string | undefined) =>
  !value ? "—" : new Date(value).toLocaleString([], { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" });
const emulated = (minutes: number) => `${Math.floor((Number(minutes) || 0) / 60)}h ${(Number(minutes) || 0) % 60}m`;

type StatusFilter = "all" | "active" | "approved" | "flagged" | "temp" | "perm" | "shadow";
type OsFilter = "all" | "macos" | "windows" | "linux";
type SortKey = "quests" | "orbs" | "minutes" | "risk" | "last";

export default function Members() {
  const { toast, confirm } = useApp();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<StatusFilter>("all");
  const [os, setOs] = useState<OsFilter>("all");
  const [sort, setSort] = useState<SortKey>("quests");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [detailId, setDetailId] = useState<string | null>(null);

  useEffect(() => {
    if (!detailId) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDetailId(null);
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [detailId]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search.trim()), 220);
    return () => window.clearTimeout(timer);
  }, [search]);

  const members = useQuery({
    queryKey: ["members", status, os, sort, debounced],
    queryFn: () => {
      const params = new URLSearchParams({ status, os, sort, limit: "200" });
      if (debounced) params.set("q", debounced);
      return api<{ members: MemberRow[]; count: number }>(`/api/admin/members?${params}`);
    },
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["members"] });
    void queryClient.invalidateQueries({ queryKey: ["overview"] });
    void queryClient.invalidateQueries({ queryKey: ["audit"] });
  };

  const action = useMutation({
    mutationFn: ({ userId, act, reason }: { userId: string; act: string; reason?: string }) =>
      post("/api/admin/members/action", { userId, action: act, reason }),
    onSuccess: (_payload, variables) => {
      toast(`Member ${variables.act.replace("_", " ")} applied.`, "ok");
      invalidate();
      if (detailId === variables.userId) void refetchDetail();
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Action failed.", "danger"),
  });

  const ban = useMutation({
    mutationFn: (userId: string) => post("/api/admin/bans", { userId, mode: "TEMP", duration: "24h", reason: "quick ban from member directory" }),
    onSuccess: () => {
      toast("Member banned for 24h.", "ok");
      invalidate();
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Ban failed.", "danger"),
  });

  const bulkBan = useMutation({
    mutationFn: (userIds: string[]) => post<{ banned: number }>("/api/admin/bans/bulk", { userIds, mode: "PERM", reason: "bulk moderation from member directory" }),
    onSuccess: (payload) => {
      toast(`Banned and wiped ${payload.banned} members.`, "ok");
      setSelected(new Set());
      invalidate();
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Bulk ban failed.", "danger"),
  });

  const detail = useQuery({
    queryKey: ["member-detail", detailId],
    queryFn: () => api<MemberDetailResponse>(`/api/admin/members/detail?userId=${encodeURIComponent(detailId ?? "")}`),
    enabled: Boolean(detailId),
  });
  const events = useQuery({
    queryKey: ["member-events", detailId],
    queryFn: () => api<{ events: MemberEventRow[] }>(`/api/admin/members/events?userId=${encodeURIComponent(detailId ?? "")}`),
    enabled: Boolean(detailId),
  });
  const refetchDetail = async () => {
    await queryClient.invalidateQueries({ queryKey: ["member-detail", detailId] });
    await queryClient.invalidateQueries({ queryKey: ["member-events", detailId] });
  };

  const revokeEvent = useMutation({
    mutationFn: ({ userId, eventId }: { userId: string; eventId: string }) => post("/api/admin/members/event/revoke", { userId, eventId }),
    onSuccess: async () => {
      toast("Fraudulent event revoked and totals recalculated.", "ok");
      await refetchDetail();
      invalidate();
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Revoke failed.", "danger"),
  });

  const exportMember = async (userId: string) => {
    try {
      const payload = await post<{ member: unknown; events: unknown }>("/api/admin/members/action", { userId, action: "export" });
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `lunarquest-member-${userId}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast("Member exported.", "ok");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Export failed.", "danger");
    }
  };

  const rows = members.data?.members ?? [];
  const toggleAll = () => {
    setSelected((current) => (current.size === rows.length ? new Set() : new Set(rows.map((row) => row.id))));
  };
  const toggleRow = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <SectionState query={members}>
      <SectionHeader
        kicker="Members & Telemetry"
        title="Member Directory"
        description="Searchable, sortable member ledger backed by indexed D1 queries. Plaintext IPs are never stored."
      >
        <Button small variant="ghost" onClick={() => members.refetch()}>↻ Refresh</Button>
      </SectionHeader>

      <Panel className="mb-3">
        <div className="flex flex-wrap items-center gap-3 p-3">
          <Segmented
            size="sm"
            value={status}
            onChange={setStatus}
            options={[
              { value: "all", label: "All" },
              { value: "active", label: "Active" },
              { value: "approved", label: "Approved" },
              { value: "flagged", label: "Flagged" },
              { value: "temp", label: "Temp" },
              { value: "perm", label: "Perm" },
              { value: "shadow", label: "Shadow" },
            ]}
          />
          <Segmented
            size="sm"
            value={os}
            onChange={setOs}
            options={[
              { value: "all", label: "All OS" },
              { value: "macos", label: "macOS" },
              { value: "windows", label: "Windows" },
              { value: "linux", label: "Linux" },
            ]}
          />
          <div className="relative flex-1">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="absolute left-3 top-1/2 -translate-y-1/2 text-faint"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search user ID or device hash…"
              className="w-full rounded-lg border border-line-2 bg-void/50 py-2 pl-9 pr-3 text-[13px] outline-none transition-colors placeholder:text-faint focus:border-ion/50"
            />
          </div>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as SortKey)}
            className="rounded-lg border border-line-2 bg-panel-2 px-2.5 py-2 font-mono text-[11.5px] text-ink-2 outline-none"
          >
            <option value="quests">Sort: Quests</option>
            <option value="orbs">Sort: Orbs</option>
            <option value="minutes">Sort: Emulated</option>
            <option value="risk">Sort: Risk</option>
            <option value="last">Sort: Last active</option>
          </select>
        </div>
      </Panel>

      <Panel>
        <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-[13px]">
          <thead>
            <tr className="border-b border-line font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
              <th className="w-10 px-4 py-2.5">
                <input type="checkbox" checked={rows.length > 0 && selected.size === rows.length} onChange={toggleAll} aria-label="Select all members" className="accent-[#6e5bff]" />
              </th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-3 py-2.5">Runner</th>
              <th className="px-3 py-2.5">OS / Client</th>
              <th className="px-3 py-2.5 text-right">Orbs</th>
              <th className="px-3 py-2.5 text-right">Emulated</th>
              <th className="px-3 py-2.5 text-right">Quests</th>
              <th className="px-3 py-2.5 text-right">Risk</th>
              <th className="px-3 py-2.5">Last Active</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/70">
            {rows.length === 0 && (
              <tr>
                <td colSpan={10}>
                  <Empty title="No members found" text="No runners match the selected filter criteria or search query." />
                </td>
              </tr>
            )}
            {rows.map((member) => (
              <MemberRowEl
                key={member.id}
                member={member}
                selected={selected.has(member.id)}
                onToggle={() => toggleRow(member.id)}
                onOpen={() => setDetailId(member.id)}
                onFlag={() => confirm({ title: "Flag member", body: "Mark this member as flagged for manual security review?", actionLabel: "Flag", run: () => action.mutate({ userId: member.id, act: "flag", reason: "manual flag from member directory" }) })}
                onBan={() => confirm({ title: "Temporary ban (24h)", body: "Hide this member's profile and block ingestion for 24 hours? The ban lifts automatically at UTC expiry.", actionLabel: "Ban 24h", danger: true, run: () => ban.mutate(member.id) })}
                onReset={() => confirm({ title: "Reset stats", body: "Delete this member's quest events and zero all totals?", actionLabel: "Reset", run: () => action.mutate({ userId: member.id, act: "reset" }) })}
                onPurge={() => confirm({ title: "Permanent GDPR purge", body: "Delete public profile, quest history, telemetry, and moderation rows? This cannot be undone.", actionLabel: "Purge", danger: true, run: () => action.mutate({ userId: member.id, act: "purge" }) })}
              />
            ))}
          </tbody>
        </table>
        </div>
        <div className="flex items-center justify-between border-t border-line px-4 py-2.5 font-mono text-[10.5px] text-mute">
          <span>
            {fmt(rows.length)} member{rows.length === 1 ? "" : "s"} · Synced {new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} / D1
          </span>
          <Button
            small
            variant="danger-ghost"
            disabled={selected.size === 0}
            onClick={() =>
              confirm({
                title: "Bulk ban & wipe scores",
                body: `Permanently ban ${selected.size} member${selected.size === 1 ? "" : "s"}, wipe their scores, and hide their profiles?`,
                actionLabel: `Ban & wipe (${selected.size})`,
                danger: true,
                run: () => bulkBan.mutate([...selected]),
              })
            }
          >
            {selected.size > 0 ? `Bulk Ban & Wipe Scores (${selected.size})` : "Bulk Ban & Wipe Scores"}
          </Button>
        </div>
      </Panel>

      {/* Member 360 drawer */}
      <AnimatePresence>
        {detailId && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
            onClick={() => setDetailId(null)}
          >
            <motion.aside
              initial={{ x: 420 }}
              animate={{ x: 0 }}
              exit={{ x: 420 }}
              transition={{ type: "spring", bounce: 0.12, duration: 0.45 }}
              onClick={(event) => event.stopPropagation()}
              className="absolute right-0 top-0 h-full w-[440px] overflow-y-auto border-l border-line bg-panel shadow-2xl shadow-black/60"
            >
              {detail.isPending || !detail.data ? (
                <div className="grid h-full place-items-center text-xs text-mute">Loading member…</div>
              ) : (
                <MemberDrawer
                  detail={detail.data}
                  events={events.data?.events ?? []}
                  onClose={() => setDetailId(null)}
                  onAction={(act, reason) => action.mutate({ userId: detailId, act, reason })}
                  onExport={() => exportMember(detailId)}
                  onRevoke={(eventId) => revokeEvent.mutate({ userId: detailId, eventId })}
                  busy={action.isPending}
                />
              )}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </SectionState>
  );
}

function memberStatus(member: MemberRow): { label: string; tone: Tone } {
  if (member.banMode) return { label: `${member.banMode.toLowerCase()}-banned`, tone: member.banMode === "SHADOW" ? "muted" : "danger" };
  if (member.flagged || member.riskScore >= 70) return { label: "flagged", tone: "warn" };
  return { label: "active", tone: "ok" };
}

function MemberRowEl({
  member,
  selected,
  onToggle,
  onOpen,
  onFlag,
  onBan,
  onReset,
  onPurge,
}: {
  member: MemberRow;
  selected: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onFlag: () => void;
  onBan: () => void;
  onReset: () => void;
  onPurge: () => void;
}) {
  const status = memberStatus(member);
  const risk = member.riskScore;
  return (
    <tr className={`cursor-pointer transition-colors hover:bg-white/[0.025] ${selected ? "bg-ion-2/[0.06]" : ""}`} onClick={onOpen}>
      <td className="px-4 py-2.5" onClick={(event) => event.stopPropagation()}>
        <input type="checkbox" checked={selected} onChange={onToggle} aria-label={`Select ${member.deviceLabel}`} className="accent-[#6e5bff]" />
      </td>
      <td className="px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill tone={status.tone}>{status.label}</Pill>
          {member.isApproved && <Pill tone="ok">Beta Approved</Pill>}
        </div>
      </td>
      <td className="px-3 py-2.5">
        <div className="font-medium">{member.deviceLabel || "Anonymous device"}</div>
        <div className="font-mono text-[10.5px] text-faint">{member.deviceHash ? `${member.deviceHash.slice(0, 14)}…` : member.id}</div>
      </td>
      <td className="px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className="rounded border border-line-2 px-1.5 py-0.5 font-mono text-[10px] text-mute">{member.platform || "Desktop"}</span>
          <span className="font-mono text-[10.5px] text-faint">{member.clientVersion ? `v${member.clientVersion}` : "—"}</span>
        </div>
      </td>
      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{fmt(member.totalOrbs)}</td>
      <td className="px-3 py-2.5 text-right font-mono text-ink-2 tabular-nums">{emulated(member.totalMinutes)}</td>
      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{fmt(member.totalQuests)}</td>
      <td className="px-3 py-2.5 text-right">
        <span className={`inline-block rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold ${risk >= 70 ? "bg-danger/15 text-danger" : risk >= 40 ? "bg-warn/15 text-warn" : "bg-ok/10 text-ok"}`}>{risk}</span>
      </td>
      <td className="px-3 py-2.5 font-mono text-[11.5px] text-ink-2">{shortDate(member.lastActiveAt || member.lastEventAt)}</td>
      <td className="px-4 py-2.5" onClick={(event) => event.stopPropagation()}>
        <div className="flex justify-end gap-1.5">
          <Button small variant="primary" onClick={onOpen}>Inspect</Button>
          <Button small onClick={onFlag}>Flag</Button>
          <Button small variant="danger" onClick={onBan}>Ban</Button>
          <Button small onClick={onReset}>Reset</Button>
          <Button small variant="danger-ghost" onClick={onPurge}>Purge</Button>
        </div>
      </td>
    </tr>
  );
}

function MemberDrawer({
  detail,
  events,
  onClose,
  onAction,
  onExport,
  onRevoke,
  busy,
}: {
  detail: MemberDetailResponse;
  events: MemberEventRow[];
  onClose: () => void;
  onAction: (action: string, reason?: string) => void;
  onExport: () => void;
  onRevoke: (eventId: string) => void;
  busy: boolean;
}) {
  const member = detail.member;
  return (
    <div>
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-panel/95 px-5 py-3.5 backdrop-blur">
        <div>
          <div className="micro-label text-ion">Member 360</div>
          <div className="text-[15px] font-semibold">{member.deviceLabel || "Anonymous device"}</div>
        </div>
        <button type="button" onClick={onClose} className="rounded p-1.5 text-mute transition-colors hover:bg-white/5 hover:text-ink" aria-label="Close member panel">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m5 5 14 14M19 5 5 19" /></svg>
        </button>
      </div>

      <div className="space-y-4 p-5">
        <div className="flex flex-wrap gap-2">
          <Pill tone={memberStatus(member).tone}>{memberStatus(member).label}</Pill>
          {member.isApproved && <Pill tone="ok">Beta Approved</Pill>}
          {member.hwidChallengePending && <Pill tone="warn">HWID challenge pending</Pill>}
          {member.hwidHash && <Pill tone="danger">HWID locked</Pill>}
          {detail.telemetry.flagged && <Pill tone="warn">Flagged</Pill>}
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-[12px]">
          <Field label="Member ID" value={member.id} mono />
          <Field label="Device hash" value={member.deviceHash ? `${member.deviceHash.slice(0, 20)}…` : "—"} mono />
          <Field label="Network hash" value={member.networkHash ? `${member.networkHash.slice(0, 20)}…` : "not recorded"} mono />
          <Field label="OS / client" value={`${member.platform || "Desktop"} · ${member.clientVersion || "unknown"}`} />
          <Field label="Risk score" value={`${detail.telemetry.riskScore} / 100`} mono />
          <Field label="Quests / day" value={detail.questsPerDay} mono />
          <Field label="Total orbs" value={fmt(member.totalOrbs)} mono />
          <Field label="Emulated" value={emulated(member.totalMinutes)} mono />
          <Field label="Quests completed" value={fmt(member.totalQuests)} mono />
          <Field label="Orbs (1h window)" value={fmt(detail.telemetry.orbs1h)} mono />
        </dl>

        {detail.bans.length > 0 && (
          <div>
            <div className="micro-label mb-2">Active sanctions</div>
            <div className="space-y-1.5">
              {detail.bans.map((ban) => (
                <div key={ban.id} className="flex items-center gap-2 rounded-lg border border-danger/20 bg-danger/5 px-3 py-2 text-[11.5px]">
                  <Pill tone={ban.mode === "PERM" ? "danger" : ban.mode === "SHADOW" ? "muted" : "warn"}>{ban.mode}</Pill>
                  <span className="flex-1 text-ink-2">{ban.reason}</span>
                  <span className="font-mono text-[10px] text-mute">{ban.expires_at ? shortDate(ban.expires_at) : "—"}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {detail.flags.length > 0 && (
          <div>
            <div className="micro-label mb-2">Abuse flags ({detail.flags.length})</div>
            <div className="space-y-1.5">
              {detail.flags.slice(0, 6).map((flag) => (
                <div key={flag.id} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-[11.5px]">
                  <span className="rounded border border-line-2 px-1.5 py-0.5 font-mono text-[10px] text-mute">{flag.kind}</span>
                  <span className="flex-1 truncate text-mute">{flag.detail}</span>
                  <Pill tone={Number(flag.resolved) ? "muted" : "warn"}>{Number(flag.resolved) ? "resolved" : "open"}</Pill>
                </div>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="micro-label mb-2">Quest event timeline ({events.length})</div>
          {events.length === 0 ? (
            <div className="rounded-lg border border-line px-3 py-6 text-center text-[11.5px] text-mute">No quest events recorded.</div>
          ) : (
            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {events.map((event) => (
                <div key={event.id} className="flex items-center gap-2 rounded-lg border border-line bg-panel-2/50 px-3 py-2 text-[11.5px]">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{event.game_name || "Quest"}</div>
                    <div className="font-mono text-[10px] text-faint">APP {event.game_id || "0"} · {event.quest_title}</div>
                  </div>
                  <span className="font-mono text-[10.5px] text-ink-2">{event.duration_minutes}m · {event.orbs_earned} orbs</span>
                  <span className="font-mono text-[10px] text-faint">{shortDate(event.completed_at)}</span>
                  <Button small variant="danger-ghost" onClick={() => onRevoke(event.id)}>Revoke</Button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-line pt-4">
          <Button small disabled={busy} onClick={() => onAction("set_approved", member.isApproved ? "0" : "1")}>
            {member.isApproved ? "Revoke Beta Claim" : "Approve Beta Claim"}
          </Button>
          <Button small variant="danger" disabled={busy} onClick={() => onAction("hwid_ban", "Hardware ban issued by administrator.")}>Issue Hardware Ban</Button>
          <Button small disabled={busy} onClick={() => onAction("reset")}>Reset Stats to 0</Button>
          <Button small disabled={busy} onClick={() => onAction("recalculate")}>Recalculate Totals</Button>
          <Button small disabled={busy} onClick={onExport}>Export JSON</Button>
          <Button small variant="danger-ghost" disabled={busy} onClick={() => onAction("purge")}>Permanent Purge</Button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="micro-label mb-1">{label}</dt>
      <dd className={`truncate text-ink-2 ${mono ? "font-mono text-[11px]" : ""}`}>{value}</dd>
    </div>
  );
}
