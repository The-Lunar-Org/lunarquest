import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, post } from "@/api/client";
import { SectionHeader, SectionState } from "@/components/shell";
import { Button, Empty, Modal, Panel, Pill, Segmented, type Tone } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import type { SupportDetailResponse, SupportNoteRow, SupportRow } from "@/api/types";

const shortDate = (value: string | undefined) =>
  !value ? "—" : new Date(value).toLocaleString([], { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" });

type StatusFilter = "open" | "triaged" | "resolved" | "spam" | "all";

export default function Support() {
  const { toast, confirm } = useApp();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<StatusFilter>("open");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const queue = useQuery({
    queryKey: ["support", status],
    queryFn: () => api<{ requests: SupportRow[]; counts: { status: string; count: number }[] }>("/api/admin/support"),
    refetchInterval: 45_000,
  });

  const detail = useQuery({
    queryKey: ["support-detail", openId],
    queryFn: () => api<SupportDetailResponse>(`/api/admin/support/detail?id=${encodeURIComponent(openId ?? "")}`),
    enabled: Boolean(openId),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["support"] });
    void queryClient.invalidateQueries({ queryKey: ["overview"] });
  };

  const setStatusMutation = useMutation({
    mutationFn: ({ ids, next }: { ids: string[]; next: string }) => post("/api/admin/support/status", { ids, status: next }),
    onSuccess: (_payload, variables) => {
      toast(`${variables.ids.length} request${variables.ids.length === 1 ? "" : "s"} → ${variables.next}.`, "ok");
      setSelected(new Set());
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ["support-detail"] });
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Support update failed.", "danger"),
  });

  const remove = useMutation({
    mutationFn: (ids: string[]) => post("/api/admin/support/delete", { ids }),
    onSuccess: (payload) => {
      toast(`${payload.deleted} request${payload.deleted === 1 ? "" : "s"} deleted.`, "ok");
      setSelected(new Set());
      invalidate();
      if (openId) setOpenId(null);
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Support deletion failed.", "danger"),
  });

  const addNote = useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) => post<{ notes: SupportNoteRow[] }>("/api/admin/support/notes", { id, body }),
    onSuccess: (payload) => {
      setNote("");
      queryClient.setQueryData(["support-detail", openId], (current: SupportDetailResponse | undefined) =>
        current ? { ...current, notes: payload.notes } : current
      );
      toast("Internal note added.", "ok");
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Note failed.", "danger"),
  });

  const counts = Object.fromEntries((queue.data?.counts ?? []).map((row) => [row.status, Number(row.count)]));
  const query = search.toLowerCase();
  const rows = (queue.data?.requests ?? []).filter((request) => {
    if (status !== "all" && request.status !== status) return false;
    if (!query) return true;
    return [request.ticket_id, request.title, request.description, request.application_id, request.executable_name, request.contact]
      .some((value) => String(value || "").toLowerCase().includes(query));
  });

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

  useEffect(() => setSelected(new Set()), [status]);

  const statusTone = (value: string): Tone => (value === "open" ? "warn" : value === "resolved" ? "ok" : value === "triaged" ? "info" : "muted");

  return (
    <SectionState query={queue}>
      <SectionHeader
        kicker="Support Desk"
        title="Triage Queue"
        description="Bug reports and missing-game requests submitted by the desktop app."
      >
        <Button small variant="ghost" onClick={() => queue.refetch()}>↻ Refresh</Button>
      </SectionHeader>

      <Panel className="mb-3">
        <div className="flex flex-wrap items-center gap-3 p-3">
          <Segmented
            size="sm"
            value={status}
            onChange={setStatus}
            options={[
              { value: "open", label: "Open" },
              { value: "triaged", label: "Triaged" },
              { value: "resolved", label: "Resolved" },
              { value: "spam", label: "Spam" },
              { value: "all", label: "All" },
            ]}
          />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Filter ticket, handle, or application ID…"
            className="min-w-64 flex-1 rounded-lg border border-line-2 bg-void/50 px-3 py-2 text-[13px] outline-none placeholder:text-faint focus:border-ion/50"
          />
          <Button small variant="primary" disabled={selected.size === 0} onClick={() => setStatusMutation.mutate({ ids: [...selected], next: "resolved" })}>
            ✓ Resolve Selected
          </Button>
          <Button
            small
            variant="danger-ghost"
            disabled={selected.size === 0}
            onClick={() =>
              confirm({
                title: "Delete support requests",
                body: `Permanently delete ${selected.size} selected support request${selected.size === 1 ? "" : "s"}?`,
                actionLabel: "Delete",
                danger: true,
                run: () => remove.mutate([...selected]),
              })
            }
          >
            🗑 Delete Selected
          </Button>
        </div>
      </Panel>

      <Panel>
        <table className="w-full text-left text-[13px]">
          <thead>
            <tr className="border-b border-line font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
              <th className="w-10 px-4 py-2.5">
                <input type="checkbox" checked={rows.length > 0 && selected.size === rows.length} onChange={toggleAll} aria-label="Select all requests" className="accent-[#6e5bff]" />
              </th>
              <th className="px-3 py-2.5">Ticket ID</th>
              <th className="px-3 py-2.5">Type</th>
              <th className="px-3 py-2.5">Request / Title</th>
              <th className="px-3 py-2.5">Platform</th>
              <th className="px-3 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/70">
            {rows.length === 0 && (
              <tr>
                <td colSpan={7}>
                  <Empty title={status === "open" ? "The open queue is clear" : "No matching requests"} text="No support requests or missing-game reports require triage." />
                </td>
              </tr>
            )}
            {rows.map((request) => (
              <tr key={request.id} className="cursor-pointer transition-colors hover:bg-white/[0.025]" onClick={() => setOpenId(request.id)}>
                <td className="px-4 py-2.5" onClick={(event) => event.stopPropagation()}>
                  <input type="checkbox" checked={selected.has(request.id)} onChange={() => toggleRow(request.id)} aria-label={`Select ${request.ticket_id}`} className="accent-[#6e5bff]" />
                </td>
                <td className="px-3 py-2.5"><span className="rounded-md border border-line-2 bg-panel-2/60 px-2 py-1 font-mono text-[10.5px] text-ink-2">{request.ticket_id}</span></td>
                <td className="px-3 py-2.5">
                  <Pill tone={request.type === "game_request" ? "info" : "danger"}>{request.type === "game_request" ? "Game request" : "Bug report"}</Pill>
                </td>
                <td className="px-3 py-2.5">
                  <div className="font-medium">{request.title || "Untitled report"}</div>
                  <div className="font-mono text-[10.5px] text-faint">{request.platform || "unknown"} · {shortDate(request.created_at)}</div>
                </td>
                <td className="px-3 py-2.5"><span className="rounded border border-line-2 px-1.5 py-0.5 font-mono text-[10px] text-mute">{request.platform || "desktop"}</span></td>
                <td className="px-3 py-2.5"><Pill tone={statusTone(request.status)}>{request.status}</Pill></td>
                <td className="px-4 py-2.5 text-right" onClick={(event) => event.stopPropagation()}>
                  <Button small variant="primary" onClick={() => setOpenId(request.id)}>Open</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex items-center justify-between border-t border-line px-4 py-2.5 font-mono text-[10.5px] text-mute">
          <span>{rows.length} of {(queue.data?.requests ?? []).length} requests</span>
          <span>open {counts.open ?? 0} · triaged {counts.triaged ?? 0} · resolved {counts.resolved ?? 0} · spam {counts.spam ?? 0}</span>
        </div>
      </Panel>

      <Modal open={Boolean(openId)} onClose={() => setOpenId(null)} title={detail.data ? `${detail.data.ticket.ticket_id} · ${detail.data.ticket.title || "Request"}` : "Ticket"} width="max-w-2xl">
        {detail.data && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone={detail.data.ticket.type === "game_request" ? "info" : "danger"}>{detail.data.ticket.type === "game_request" ? "Missing game request" : "Bug report"}</Pill>
              <Pill tone={statusTone(detail.data.ticket.status)}>{detail.data.ticket.status}</Pill>
              <span className="flex-1" />
              <Button small variant="ghost" onClick={() => setStatusMutation.mutate({ ids: [detail.data!.ticket.id], next: "triaged" })}>→ Triaged</Button>
              <Button small variant="primary" onClick={() => setStatusMutation.mutate({ ids: [detail.data!.ticket.id], next: "resolved" })}>✓ Resolve</Button>
              <Button small variant="danger-ghost" onClick={() => confirm({ title: "Delete ticket", body: `Permanently delete ${detail.data.ticket.ticket_id}?`, actionLabel: "Delete", danger: true, run: () => remove.mutate([detail.data!.ticket.id]) })}>Delete</Button>
            </div>

            <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {[
                ["Submitted", shortDate(detail.data.ticket.created_at)],
                ["Platform / Arch", `${detail.data.ticket.platform || "—"} / ${detail.data.ticket.arch || "—"}`],
                ["Application ID", detail.data.ticket.application_id || "—"],
                ["Executable", detail.data.ticket.executable_name || "—"],
                ["Contact", detail.data.ticket.contact || "Anonymous"],
                ["Last update", shortDate(detail.data.ticket.updated_at)],
              ].map(([label, value]) => (
                <div key={label}>
                  <div className="micro-label mb-1">{label}</div>
                  <div className="break-words font-mono text-[12px] text-ink-2">{value}</div>
                </div>
              ))}
            </div>

            <div>
              <div className="micro-label mb-1.5">Description</div>
              <p className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border border-line bg-panel-2/50 p-3 text-[12.5px] leading-relaxed text-ink-2">
                {detail.data.ticket.description}
              </p>
            </div>

            <div>
              <div className="micro-label mb-1.5">Internal notes ({detail.data.notes.length})</div>
              <div className="space-y-2">
                {detail.data.notes.map((noteRow) => (
                  <div key={noteRow.id} className="rounded-lg border border-line bg-panel-2/50 px-3 py-2">
                    <div className="mb-1 flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-faint">
                      <span className="text-ion">{noteRow.author}</span>
                      <span>{shortDate(noteRow.created_at)}</span>
                    </div>
                    <p className="text-[12.5px] text-ink-2">{noteRow.body}</p>
                  </div>
                ))}
                {detail.data.notes.length === 0 && <div className="rounded-lg border border-dashed border-line px-3 py-3 text-center text-[11.5px] text-mute">No internal notes yet.</div>}
              </div>
              <form
                className="mt-2 flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (note.trim().length >= 2) addNote.mutate({ id: detail.data!.ticket.id, body: note.trim() });
                }}
              >
                <input
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Add an internal note (never visible to the submitter)…"
                  className="flex-1 rounded-lg border border-line-2 bg-void/60 px-3 py-2 text-[12.5px] outline-none placeholder:text-faint focus:border-ion/50"
                />
                <Button type="submit" small variant="primary" disabled={addNote.isPending}>+ Note</Button>
              </form>
            </div>
          </div>
        )}
      </Modal>
    </SectionState>
  );
}
