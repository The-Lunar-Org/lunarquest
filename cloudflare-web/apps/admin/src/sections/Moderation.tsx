import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, post } from "@/api/client";
import { SectionHeader, SectionState } from "@/components/shell";
import { Button, Empty, Panel, Pill } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import type { ModerationRow } from "@/api/types";

const nf = new Intl.NumberFormat("en-US");
const fmt = (value: number) => nf.format(Number(value) || 0);
export default function Moderation() {
  const { toast, confirm } = useApp();
  const queryClient = useQueryClient();
  const ledger = useQuery({
    queryKey: ["moderation"],
    queryFn: () => api<{ users: ModerationRow[] }>("/api/admin/moderation"),
    refetchInterval: 60_000,
  });

  const act = useMutation({
    mutationFn: ({ userId, action }: { userId: string; action: string }) => post("/api/admin/moderation", { userId, action }),
    onSuccess: () => {
      toast("Leaderboard record updated.", "ok");
      void queryClient.invalidateQueries({ queryKey: ["moderation"] });
      void queryClient.invalidateQueries({ queryKey: ["overview"] });
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Moderation action failed.", "danger"),
  });

  const rows = ledger.data?.users ?? [];
  const flagged = rows.filter((row) => Number(row.flagged) === 1 || Number(row.risk_score) >= 40).length;

  return (
    <SectionState query={ledger}>
      <SectionHeader
        kicker="Anti-Cheat & Integrity"
        title="Moderation Ledger"
        description="Review anomalous quest totals, ban public standings, reset records, or erase profiles."
      >
        <Button small variant="ghost" onClick={() => ledger.refetch()}>↻ Refresh Integrity</Button>
      </SectionHeader>

      <div className="mb-3 flex items-center gap-3 rounded-xl border border-ok/20 bg-ok/[0.04] px-4 py-3">
        <Pill tone="ok" live>Integrity Ledger</Pill>
        <p className="text-[12px] text-mute">Audit anomalous quest totals, exclude profiles from public standings, or erase fraudulent data.</p>
        <span className="flex-1" />
        <Pill tone={flagged > 0 ? "warn" : "ok"}>{flagged} flagged</Pill>
      </div>

      <Panel>
        <table className="w-full text-left text-[13px]">
          <thead>
            <tr className="border-b border-line font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
              <th className="px-5 py-2.5">Runner</th>
              <th className="px-3 py-2.5">Platform</th>
              <th className="px-3 py-2.5 text-right">Quests</th>
              <th className="px-3 py-2.5 text-right">Orbs</th>
              <th className="px-3 py-2.5 text-right">Active Days</th>
              <th className="px-3 py-2.5">Integrity</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-5 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/70">
            {rows.length === 0 && (
              <tr>
                <td colSpan={8}>
                  <Empty title="No community records have been created yet." />
                </td>
              </tr>
            )}
            {rows.map((row) => {
              const banned = row.moderation_status === "banned";
              const review = Number(row.flagged) === 1 || Number(row.risk_score) >= 40;
              return (
                <tr key={row.id} className="transition-colors hover:bg-white/[0.02]">
                  <td className="px-5 py-2.5">
                    <div className="font-medium">{row.display_name}</div>
                    <div className="font-mono text-[10.5px] text-faint">{row.id.slice(0, 16)}…</div>
                  </td>
                  <td className="px-3 py-2.5"><span className="rounded border border-line-2 px-1.5 py-0.5 font-mono text-[10px] text-mute">{row.platform || "Desktop"}</span></td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">{fmt(row.total_quests)}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">{fmt(row.total_orbs)}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">{fmt(row.active_days)}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-1">
                      {review ? (
                        <Pill tone="warn">Review</Pill>
                      ) : (
                        <Pill tone="ok">Within bounds</Pill>
                      )}
                      {row.heuristics.slice(0, 2).map((heuristic) => (
                        <span key={heuristic} className="rounded border border-warn/25 bg-warn/10 px-1.5 py-0.5 font-mono text-[9.5px] text-warn">{heuristic}</span>
                      ))}
                      {row.heuristics.length > 2 && <span className="font-mono text-[9.5px] text-faint">+{row.heuristics.length - 2}</span>}
                    </div>
                  </td>
                  <td className="px-3 py-2.5"><Pill tone={banned ? "danger" : "ok"}>{banned ? "Banned" : "Active"}</Pill></td>
                  <td className="px-5 py-2.5">
                    <div className="flex justify-end gap-1.5">
                      <Button
                        small
                        variant={banned ? "ghost" : "danger"}
                        onClick={() =>
                          confirm({
                            title: banned ? "Restore public visibility" : "Ban public visibility",
                            body: banned
                              ? `Restore ${row.display_name} to public standings?`
                              : `Ban ${row.display_name} from the public leaderboard? The record stays in D1 but is excluded from standings.`,
                            actionLabel: banned ? "Restore record" : "Ban record",
                            danger: !banned,
                            run: () => act.mutate({ userId: row.id, action: banned ? "clear" : "ban" }),
                          })
                        }
                      >
                        {banned ? "Restore" : "Ban"}
                      </Button>
                      <Button
                        small
                        onClick={() =>
                          confirm({
                            title: "Reset record totals",
                            body: `Reset ${row.display_name}'s public totals and delete every associated quest event? The profile stays in D1.`,
                            actionLabel: "Reset record",
                            run: () => act.mutate({ userId: row.id, action: "reset" }),
                          })
                        }
                      >
                        Reset
                      </Button>
                      <Button
                        small
                        variant="danger-ghost"
                        onClick={() =>
                          confirm({
                            title: "Erase community record",
                            body: `Permanently delete ${row.display_name} and every associated quest event? This cannot be undone.`,
                            actionLabel: "Erase record",
                            danger: true,
                            run: () => act.mutate({ userId: row.id, action: "erase" }),
                          })
                        }
                      >
                        Erase
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="flex items-center justify-between border-t border-line px-4 py-2.5 font-mono text-[10.5px] text-mute">
          <span>{fmt(rows.length)} records · {fmt(flagged)} flagged</span>
          <span>Flagging is heuristic; verify gameplay telemetry before acting.</span>
        </div>
      </Panel>
    </SectionState>
  );
}
