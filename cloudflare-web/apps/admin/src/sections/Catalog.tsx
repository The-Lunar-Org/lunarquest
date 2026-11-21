import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, post } from "@/api/client";
import { SectionHeader, SectionState } from "@/components/shell";
import { Button, Empty, Panel, Pill } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import type { CampaignRow, CatalogResponse } from "@/api/types";

const shortDate = (value: string | undefined) =>
  !value ? "—" : new Date(value).toLocaleString([], { month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function Catalog() {
  const { toast } = useApp();
  const queryClient = useQueryClient();
  const catalog = useQuery({
    queryKey: ["catalog"],
    queryFn: () => api<CatalogResponse>("/api/admin/catalog"),
  });

  const verify = useMutation({
    mutationFn: () => post("/api/admin/catalog/verify"),
    onSuccess: () => {
      toast("Catalog verified and timestamped.", "ok");
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Catalog verification failed.", "danger"),
  });

  const seed = useMutation({
    mutationFn: () => post<CatalogResponse>("/api/admin/catalog/seed"),
    onSuccess: (payload) => {
      toast(`${payload.activeQuests} campaigns synced from edge snapshot.`, "ok");
      queryClient.setQueryData(["catalog"], payload);
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Catalog seed failed.", "danger"),
  });

  const update = useMutation({
    mutationFn: (body: Record<string, unknown>) => post("/api/admin/catalog/campaign", body),
    onSuccess: () => {
      toast("Campaign updated — the edge mirror serves it within 5 minutes.", "ok");
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Campaign update failed.", "danger"),
  });

  const campaigns = catalog.data?.campaigns ?? [];

  return (
    <SectionState query={catalog}>
      <SectionHeader
        kicker="Detectable Catalog"
        title="Edge Mirror Verification"
        description="Verify the public campaign catalog mirror against local desktop library schemas."
      >
        <Button small variant="primary" disabled={verify.isPending} onClick={() => verify.mutate()}>✓ Verify Mirror</Button>
      </SectionHeader>

      <div className="grid gap-3 xl:grid-cols-[1fr_1.4fr]">
        <Panel label="Public Campaigns" title={String(catalog.data?.activeQuests ?? "—")}>
          <div className="px-5 py-4">
            <div className="font-mono text-[15px] text-mute">
              {catalog.data?.verifiedAt ? `Verified ${shortDate(catalog.data.verifiedAt)}` : "Not verified yet"}
            </div>
            {catalog.data?.checksum && <div className="mt-1 break-all font-mono text-[10.5px] text-faint">checksum {catalog.data.checksum.slice(0, 32)}…</div>}
            {campaigns.length === 0 && (
              <Button className="mt-3" small variant="primary" disabled={seed.isPending} onClick={() => seed.mutate()}>
                Sync from edge snapshot
              </Button>
            )}
          </div>
        </Panel>

        <Panel label="Verification Protocol" title="APP ID / Executable">
          <p className="px-5 py-4 text-[12.5px] text-mute">
            The local client catalog remains authoritative on the desktop host; the edge mirror above is used for verification and reward
            consistency. Editing a campaign rewrites the public <span className="font-mono text-cyan">/api/active-quests</span> payload.
          </p>
        </Panel>
      </div>

      <div className="mt-5 mb-2 flex items-center justify-between">
        <h3 className="text-[15px] font-semibold">Tracked Game Campaigns</h3>
        <span className="text-[11.5px] text-mute">Active campaigns eligible for automated quest detection and orb rewards.</span>
      </div>

      {campaigns.length === 0 ? (
        <Panel><Empty title="No campaigns tracked" text="Sync the catalog from the edge snapshot to populate tracked campaigns." /></Panel>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {campaigns.map((campaign) => (
            <CampaignCard key={campaign.id} campaign={campaign} onToggleLive={(value) => update.mutate({ id: campaign.id, isLive: value })} onEdit={(questReward) => update.mutate({ id: campaign.id, questReward })} />
          ))}
        </div>
      )}
    </SectionState>
  );
}

function CampaignCard({
  campaign,
  onToggleLive,
  onEdit,
}: {
  campaign: CampaignRow;
  onToggleLive: (value: boolean) => void;
  onEdit: (reward: string) => void;
}) {
  const { confirm } = useApp();
  const [reward, setReward] = useState(campaign.quest_reward);

  return (
    <div className={`panel p-4 ${Number(campaign.is_live) ? "" : "opacity-60"}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[14px] font-semibold">{campaign.name}</div>
          <div className="mt-0.5 truncate text-[11px] text-mute">{campaign.category}</div>
        </div>
        <Pill tone={Number(campaign.is_live) ? "ok" : "muted"}>{Number(campaign.is_live) ? "Live" : "Off"}</Pill>
      </div>
      <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
        <code className="min-w-0 flex-1 truncate rounded-md border border-ion/20 bg-ion/[0.07] px-2 py-1 font-mono text-[10.5px] text-ion">{campaign.id}</code>
        <input
          value={reward}
          onChange={(event) => setReward(event.target.value)}
          onBlur={() => {
            if (reward.trim() && reward.trim() !== campaign.quest_reward) {
              confirm({
                title: "Update campaign reward",
                body: `Set the reward for ${campaign.name} to "${reward.trim()}"? The desktop mirror updates within 5 minutes.`,
                actionLabel: "Save reward",
                run: () => onEdit(reward.trim()),
              });
            } else {
              setReward(campaign.quest_reward);
            }
          }}
          className="w-24 shrink-0 rounded-md border border-gold/25 bg-gold/10 px-2 py-1 text-right font-mono text-[10.5px] font-semibold text-gold outline-none focus:border-gold/60"
          aria-label="Campaign reward"
        />
      </div>
      <button type="button" onClick={() => onToggleLive(!Number(campaign.is_live))} className="mt-2 w-full text-left font-mono text-[10px] uppercase tracking-widest text-faint transition-colors hover:text-ink-2">
        {Number(campaign.is_live) ? "Disable detection" : "Enable detection"} · ends {campaign.ends_at ? shortDate(campaign.ends_at) : "—"}
      </button>
    </div>
  );
}
