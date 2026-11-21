import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, post } from "@/api/client";
import { SectionHeader, SectionState } from "@/components/shell";
import { Button, Panel, Pill, Segmented } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import type { ConfigShape, ReleaseShape } from "@/api/types";

export default function Release() {
  const { toast } = useApp();
  const queryClient = useQueryClient();
  const release = useQuery({ queryKey: ["release"], queryFn: () => api<ReleaseShape>("/api/admin/release") });
  const config = useQuery({ queryKey: ["config"], queryFn: () => api<{ config: ConfigShape }>("/api/admin/config") });

  const [appVersion, setAppVersion] = useState("");
  const [installerVersion, setInstallerVersion] = useState("");
  const [channel, setChannel] = useState<"stable" | "beta">("stable");

  useEffect(() => {
    if (release.data) {
      setAppVersion(release.data.appVersion);
      setInstallerVersion(release.data.installerVersion);
      setChannel(release.data.channel === "beta" ? "beta" : "stable");
    }
  }, [release.data]);

  const save = useMutation({
    mutationFn: () => post<ReleaseShape>("/api/admin/release", { appVersion, installerVersion, channel }),
    onSuccess: () => {
      toast("Version config saved to D1.", "ok");
      void queryClient.invalidateQueries({ queryKey: ["release"] });
      void queryClient.invalidateQueries({ queryKey: ["overview"] });
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Release config update failed.", "danger"),
  });

  const versionPattern = /^\d+\.\d+\.\d+$/;
  const valid = versionPattern.test(appVersion) && versionPattern.test(installerVersion);

  return (
    <SectionState query={release}>
      <SectionHeader
        kicker="Release Engineering"
        title="Version Surfaces"
        description="Update operational version metadata stored in D1 for desktop clients and installers."
      />

      <div className="grid gap-3 xl:grid-cols-[1.4fr_1fr]">
        <Panel label="Version Control" title="Release Surfaces" actions={<Button small variant="ghost" onClick={() => window.open("https://lunarquest.pages.dev/downloads", "_blank", "noopener")}>Open Downloads ↗</Button>}>
          <div className="space-y-4 p-5">
            <label className="block">
              <span className="micro-label mb-1.5 block">Desktop App Version</span>
              <input
                value={appVersion}
                onChange={(event) => setAppVersion(event.target.value)}
                className="w-full rounded-lg border border-line-2 bg-void/60 px-3 py-2 font-mono text-[13px] outline-none focus:border-ion/50"
              />
              <span className={`mt-1 block text-[11px] ${versionPattern.test(appVersion) ? "text-mute" : "text-warn"}`}>Target version broadcast to running desktop clients.</span>
            </label>
            <label className="block">
              <span className="micro-label mb-1.5 block">Installer Build Version</span>
              <input
                value={installerVersion}
                onChange={(event) => setInstallerVersion(event.target.value)}
                className="w-full rounded-lg border border-line-2 bg-void/60 px-3 py-2 font-mono text-[13px] outline-none focus:border-ion/50"
              />
              <span className="mt-1 block text-[11px] text-mute">Latest binary installer build available on edge distribution.</span>
            </label>
            <div>
              <span className="micro-label mb-1.5 block">Distribution Channel</span>
              <Segmented
                value={channel}
                onChange={setChannel}
                options={[
                  { value: "stable", label: "Stable (Production)" },
                  { value: "beta", label: "Beta (Opt-in)" },
                ]}
              />
              <span className="mt-1 block text-[11px] text-mute">Active release channel for automated background updates.</span>
            </div>
            <div className="flex items-center gap-3 border-t border-line pt-4">
              <Button variant="primary" disabled={!valid || save.isPending} onClick={() => save.mutate()}>
                ✓ Save Configuration
              </Button>
              {!valid && <span className="text-[11px] text-warn">Versions must match <code className="font-mono">X.Y.Z</code>.</span>}
            </div>
          </div>
        </Panel>

        <div className="space-y-3">
          <Panel label="Current State" title="Live Surfaces">
            <div className="grid grid-cols-2 gap-px bg-line">
              {[
                ["App Version", release.data?.appVersion ? `v${release.data.appVersion}` : "—"],
                ["Installer Build", release.data?.installerVersion ? `v${release.data.installerVersion}` : "—"],
                ["Channel", <Pill key="ch" tone="info">{release.data?.channel ?? "stable"}</Pill>],
                ["Catalog Verified", release.data?.catalogVerifiedAt ? new Date(release.data.catalogVerifiedAt).toLocaleDateString([], { month: "short", day: "2-digit" }) : "—"],
              ].map(([label, value], index) => (
                <div key={index} className="bg-panel px-5 py-4">
                  <div className="micro-label mb-1.5">{label as string}</div>
                  <div className="font-mono text-[15px] font-semibold">{value}</div>
                </div>
              ))}
            </div>
          </Panel>

          <Panel label="Integrity Flags" title="Kill-Switch Status">
            <div className="divide-y divide-line">
              {[
                ["Leaderboard ingestion", config.data?.config.pauseIngestion, "ok"],
                ["Support submissions", config.data?.config.pauseSupport, "ok"],
                ["Strict auto-shadowban", config.data?.config.strictAutoShadowban, "warn"],
                ["Sponsored ad slot", config.data?.config.adsEnabled, "info"],
              ].map(([label, value]) => (
                <div key={label as string} className="flex items-center justify-between px-5 py-2.5 text-[12.5px]">
                  <span className="text-ink-2">{label as string}</span>
                  <Pill tone={value ? "warn" : "muted"}>{value ? "active" : "off"}</Pill>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </SectionState>
  );
}
