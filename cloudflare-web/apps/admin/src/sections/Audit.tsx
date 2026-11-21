import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import { SectionHeader, SectionState } from "@/components/shell";
import { Button, Empty, Panel, Pill } from "@/components/ui";
import type { AuditRow } from "@/api/types";

const shortDate = (value: string | undefined) =>
  !value ? "—" : new Date(value).toLocaleString([], { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" });

function actionTone(action: string): string {
  if (action.includes("login")) return "border-ok/30 bg-ok/10 text-ok";
  if (action.includes("ban") || action.includes("revoke") || action.includes("purge") || action.includes("erase") || action.includes("lockout")) return "border-danger/30 bg-danger/10 text-danger";
  if (action.includes("config") || action.includes("release") || action.includes("state")) return "border-warn/30 bg-warn/10 text-warn";
  if (action.includes("catalog") || action.includes("verify") || action.includes("filter")) return "border-ion/30 bg-ion/10 text-ion";
  return "border-line-2 bg-white/[0.03] text-mute";
}

export default function Audit() {
  const [limit, setLimit] = useState(200);
  const logs = useQuery({ queryKey: ["audit", limit], queryFn: () => api<{ logs: AuditRow[] }>(`/api/admin/audit?limit=${limit}`) });

  return (
    <SectionState query={logs}>
      <SectionHeader
        kicker="Audit Log"
        title="Immutable Audit Trail"
        description="Append-only record of logins, lockouts, bans, score resets, and emergency toggles."
      >
        <Button small variant="ghost" onClick={() => logs.refetch()}>↻ Refresh Audit Log</Button>
      </SectionHeader>

      <div className="mb-3 flex items-center gap-3 rounded-xl border border-ok/20 bg-ok/[0.04] px-4 py-3">
        <Pill tone="ok" live>Immutable Trail</Pill>
        <p className="text-[12px] text-mute">Append-only record of admin logins, lockouts, bans, score resets, and config updates.</p>
      </div>

      <Panel>
        {(logs.data?.logs ?? []).length === 0 ? (
          <Empty title="No audit log entries recorded yet." />
        ) : (
          <div className="divide-y divide-line/70">
            {(logs.data?.logs ?? []).map((log) => (
              <div key={log.id} className="flex items-center gap-4 px-5 py-2.5 text-[12.5px]">
                <span className="w-36 shrink-0 font-mono text-[11px] text-ink-2">{shortDate(log.created_at)}</span>
                <span className={`w-44 shrink-0 rounded-md border px-2 py-1 text-center font-mono text-[10.5px] font-semibold tracking-wide ${actionTone(log.action)}`}>
                  {log.action}
                </span>
                <span className="w-40 shrink-0 truncate font-mono text-[11px] text-ion">{log.target || log.actor || "admin"}</span>
                <span className="min-w-0 flex-1 truncate text-mute">{log.detail || "—"}</span>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-center justify-between border-t border-line px-4 py-2.5 font-mono text-[10.5px] text-mute">
          <span>{(logs.data?.logs ?? []).length} entries</span>
          <div className="flex gap-2">
            {limit < 500 && (
              <Button small variant="ghost" onClick={() => setLimit(limit + 200)}>Load more</Button>
            )}
          </div>
        </div>
      </Panel>
    </SectionState>
  );
}
