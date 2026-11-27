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
  const config = useQuery({ queryKey: ["config"], queryFn: () => api<{ config: ConfigShape; runtimeConfig?: unknown }>("/api/admin/config") });

  const [appVersion, setAppVersion] = useState("");
  const [installerVersion, setInstallerVersion] = useState("");
  const [channel, setChannel] = useState<"stable" | "beta">("stable");
  const [betaRollout, setBetaRollout] = useState<"10" | "25" | "50" | "100">("10");
  const [stableRollout, setStableRollout] = useState<"10" | "25" | "50" | "100">("100");
  const [pendingPromote, setPendingPromote] = useState<string | null>(null);
  const [runtimeJson, setRuntimeJson] = useState("");
  const [runtimeError, setRuntimeError] = useState("");

  useEffect(() => {
    if (release.data) {
      setAppVersion(release.data.appVersion);
      setInstallerVersion(release.data.installerVersion);
      setChannel(release.data.channel === "beta" ? "beta" : "stable");
      const stablePct = release.data.channels?.stable.rolloutPct ?? 100;
      const betaPct = release.data.channels?.beta.rolloutPct ?? 10;
      setStableRollout(String(stablePct) as "10" | "25" | "50" | "100");
      setBetaRollout(String(betaPct) as "10" | "25" | "50" | "100");
    }
  }, [release.data]);

  useEffect(() => {
    if (config.data?.runtimeConfig) {
      setRuntimeJson(JSON.stringify(config.data.runtimeConfig, null, 2));
    }
  }, [config.data?.runtimeConfig]);

  const save = useMutation({
    mutationFn: () => post<ReleaseShape>("/api/admin/release", { appVersion, installerVersion, channel }),
    onSuccess: () => {
      toast("Version config saved to D1.", "ok");
      void queryClient.invalidateQueries({ queryKey: ["release"] });
      void queryClient.invalidateQueries({ queryKey: ["overview"] });
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Release config update failed.", "danger"),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["release"] });
    void queryClient.invalidateQueries({ queryKey: ["overview"] });
  };

  const rollout = useMutation({
    mutationFn: ({ target, pct }: { target: "stable" | "beta"; pct: number }) =>
      post("/api/admin/release/rollout", { channel: target, pct }),
    onSuccess: (_payload, variables) => {
      toast(`${variables.target} rollout set to ${variables.pct}%.`, "ok");
      invalidate();
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Rollout update failed.", "danger"),
  });

  const halt = useMutation({
    mutationFn: (target: "stable" | "beta") => post("/api/admin/release/halt", { channel: target }),
    onSuccess: (_payload, target) => {
      toast(`${target} rollout halted at 0%.`, "ok");
      setPendingPromote(null);
      invalidate();
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Halt failed.", "danger"),
  });

  const promote = useMutation({
    mutationFn: ({ version, pct }: { version: string; pct: number }) =>
      post<{ version?: string }>("/api/admin/release/promote", { version, confirm: version, rollout: pct }),
    onSuccess: (payload) => {
      toast(`v${payload?.version ?? "release"} promoted to the stable feed.`, "ok");
      setPendingPromote(null);
      invalidate();
    },
    onError: (error) => toast(error instanceof Error ? error.message : "Promotion failed.", "danger"),
  });

  const saveRuntime = useMutation({
    mutationFn: (runtimeConfig: unknown) => post("/api/admin/runtime-config", { runtimeConfig }),
    onSuccess: () => {
      toast("Runtime config published.", "ok");
      setRuntimeError("");
      void queryClient.invalidateQueries({ queryKey: ["config"] });
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : "Runtime config update failed.";
      setRuntimeError(message);
      toast(message, "danger");
    },
  });

  const publishRuntime = () => {
    try {
      const parsed = JSON.parse(runtimeJson);
      setRuntimeError("");
      saveRuntime.mutate(parsed);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid JSON.";
      setRuntimeError(message);
      toast(message, "danger");
    }
  };

  const versionPattern = /^\d+\.\d+\.\d+$/;
  const valid = versionPattern.test(appVersion) && versionPattern.test(installerVersion);
  const stableChannel = release.data?.channels?.stable;
  const betaChannel = release.data?.channels?.beta;
  const updateStats = release.data?.updateStats ?? [];
  const sumStats = (target: string, outcome: string) =>
    updateStats
      .filter((row) => row.channel === target && row.outcome === outcome)
      .reduce((total, row) => total + Number(row.count || 0), 0);
  const ratio = (target: string) => {
    const served = sumStats(target, "served");
    const missed = sumStats(target, "current") + sumStats(target, "held") + sumStats(target, "halted");
    const total = served + missed;
    return total === 0 ? "—" : `${Math.round((served / total) * 100)}%`;
  };
  const rolloutOptions = [
    { value: "10" as const, label: "10%" },
    { value: "25" as const, label: "25%" },
    { value: "50" as const, label: "50%" },
    { value: "100" as const, label: "100%" },
  ];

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
                Save Configuration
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
                ["Telemetry ingestion", config.data?.config.pauseIngestion, "ok"],
                ["Support submissions", config.data?.config.pauseSupport, "ok"],
                ["Support uploads", config.data?.config.disableSupportUploads, "ok"],
                ["Strict auto-shadowban", config.data?.config.strictAutoShadowban, "warn"],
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

      <Panel className="mt-3" label="Runtime Config" title="Remote Catalog, Features & Notices">
        <div className="space-y-3 p-5">
          <p className="text-[12px] text-mute">
            Changes apply on the next client refresh without a desktop rebuild. Strict schema only:
            no HTML, code, executable names, or off-site links. Active announcements need a title.
          </p>
          <textarea
            value={runtimeJson}
            onChange={(event) => setRuntimeJson(event.target.value)}
            spellCheck={false}
            rows={14}
            className="w-full resize-y rounded-lg border border-line-2 bg-void/70 p-3 font-mono text-[11.5px] leading-5 text-ink outline-none focus:border-ion/50"
            aria-label="Runtime config JSON"
          />
          {runtimeError && <p className="text-[11px] text-danger">{runtimeError}</p>}
          <div className="flex items-center gap-2">
            <Button small variant="primary" disabled={saveRuntime.isPending} onClick={publishRuntime}>
              {saveRuntime.isPending ? "Publishing…" : "Publish runtime config"}
            </Button>
            <span className="font-mono text-[10px] text-faint">D1 system_state / runtime_config</span>
          </div>
        </div>
      </Panel>

      <Panel className="mt-3" label="Rollout Control" title="Public Beta → Stable">
        <div className="grid gap-px bg-line sm:grid-cols-2">
          <div className="bg-panel px-5 py-4">
            <div className="flex items-center justify-between">
              <div className="micro-label">Stable feed</div>
              {stableChannel?.rolloutPct === 0 ? <Pill tone="danger">halted</Pill> : <Pill tone="ok">{stableChannel?.rolloutPct ?? 100}%</Pill>}
            </div>
            <div className="mt-2 font-mono text-[20px] font-semibold">{stableChannel?.version ? `v${stableChannel.version}` : "—"}</div>
            <div className="mt-1 font-mono text-[10.5px] text-faint">update success (7d) {ratio("stable")}</div>
          </div>
          <div className="bg-panel px-5 py-4">
            <div className="flex items-center justify-between">
              <div className="micro-label">Public beta feed</div>
              {betaChannel?.rolloutPct === 0 ? <Pill tone="danger">halted</Pill> : <Pill tone="info">{betaChannel?.rolloutPct ?? 0}%</Pill>}
            </div>
            <div className="mt-2 font-mono text-[20px] font-semibold">{betaChannel?.version ? `v${betaChannel.version}` : "no beta"}</div>
            <div className="mt-1 font-mono text-[10.5px] text-faint">
              {betaChannel?.deviceCount ?? 0} device{(betaChannel?.deviceCount ?? 0) === 1 ? "" : "s"} · {betaChannel?.openBugs ?? 0} open bug{(betaChannel?.openBugs ?? 0) === 1 ? "" : "s"} · success {ratio("beta")}
            </div>
          </div>
        </div>

        <div className="space-y-4 border-t border-line p-5">
          <div className="flex flex-wrap items-center gap-4">
            <span className="micro-label w-28">Stable rollout</span>
            <Segmented size="sm" value={stableRollout} onChange={(value) => { setStableRollout(value); rollout.mutate({ target: "stable", pct: Number(value) }); }} options={rolloutOptions} />
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <span className="micro-label w-28">Beta rollout</span>
            <Segmented size="sm" value={betaRollout} onChange={(value) => { setBetaRollout(value); rollout.mutate({ target: "beta", pct: Number(value) }); }} options={rolloutOptions} />
            {betaChannel?.rolloutPct === 0 && betaChannel?.version && (
              <span className="font-mono text-[10.5px] text-warn">Beta is halted at 0%. Raising it re-opens the feed to the selected cohort.</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
            {betaChannel?.version ? (
              pendingPromote === betaChannel.version ? (
                <>
                  <Button
                    variant="primary"
                    disabled={promote.isPending}
                    onClick={() =>
                      promote.mutate({
                        version: betaChannel.version,
                        pct: [10, 25, 50, 100].includes(Number(stableRollout)) ? Number(stableRollout) : 10,
                      })
                    }
                  >
                    Confirm promote v{betaChannel.version} → stable
                  </Button>
                  <Button variant="ghost" onClick={() => setPendingPromote(null)}>Cancel</Button>
                </>
              ) : (
                <Button variant="primary" onClick={() => setPendingPromote(betaChannel.version)}>
                  Promote v{betaChannel.version} to stable
                </Button>
              )
            ) : (
              <span className="text-[11.5px] text-mute">No public beta is published. Publish one with the release pipeline first.</span>
            )}
            <Button variant="danger-ghost" disabled={halt.isPending} onClick={() => halt.mutate("beta")}>Halt Beta (0%)</Button>
            <Button variant="danger-ghost" disabled={halt.isPending} onClick={() => halt.mutate("stable")}>Halt Stable (0%)</Button>
          </div>

          <div className="grid gap-2 border-t border-line pt-4 font-mono text-[10.5px] text-faint sm:grid-cols-2">
            <span>beta published {betaChannel?.publishedAt ? new Date(betaChannel.publishedAt).toLocaleString() : "—"}</span>
            <span className="truncate">gate {betaChannel?.gateSha ? `${betaChannel.gateSha.slice(0, 16)}…` : "—"}</span>
          </div>
        </div>
      </Panel>
    </SectionState>
  );
}
