import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  DownloadCloud,
  ExternalLink,
  History,
  RefreshCw,
} from "lucide-react";
import { Button } from "./ui/Button";
import { Dialog, DialogActions } from "./ui/Dialog";
import type { UseUpdaterReturn } from "../hooks/useUpdater";

interface ReleaseInfo {
  tag_name: string;
  name: string;
  body: string;
  html_url: string;
  published_at: string;
  assets: Array<{
    name: string;
    browser_download_url: string;
    size: number;
  }>;
}

interface UpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentVersion: string;
  openChangelog?: () => void;
  updater?: UseUpdaterReturn;
}

function semverGt(a: string, b: string): boolean {
  const parse = (v: string) => v.replace(/^v/, "").split(".").map(Number);
  const [aMaj = 0, aMin = 0, aPatch = 0] = parse(a);
  const [bMaj = 0, bMin = 0, bPatch = 0] = parse(b);
  if (aMaj !== bMaj) return aMaj > bMaj;
  if (aMin !== bMin) return aMin > bMin;
  return aPatch > bPatch;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  isOpen,
  onClose,
  currentVersion,
  openChangelog,
  updater,
}) => {
  const [loading, setLoading] = useState(false);
  const [release, setRelease] = useState<ReleaseInfo | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [hasUpdate, setHasUpdate] = useState(false);

  const checkForUpdates = async () => {
    setLoading(true);
    setUnavailable(false);
    try {
      if (updater) {
        void updater.checkForUpdates();
      }

      let data: ReleaseInfo | null = null;

      // 1. Primary: Query the native Rust release channel
      try {
        const rawJson = await invoke<string>("fetch_latest_github_release");
        data = JSON.parse(rawJson) as ReleaseInfo;
      } catch {
        // 2. Secondary: Direct web fetch from Cloudflare CDN releases manifest
        try {
          const res = await fetch("https://lunarquest.pages.dev/releases/latest.json");
          if (res.ok) {
            const manifest = (await res.json()) as {
              version?: string;
              notes?: string;
              pub_date?: string;
              platforms?: Record<string, { url?: string }>;
            };
            const version = manifest.version || "v1.7.0";
            const assets: Array<{ name: string; browser_download_url: string; size: number }> = [];
            if (manifest.platforms) {
              for (const [_, p] of Object.entries(manifest.platforms)) {
                if (p?.url) {
                  const url = p.url;
                  const name = url.split("/").pop() || "installer";
                  assets.push({ name, browser_download_url: url, size: 0 });
                }
              }
            }
            data = {
              tag_name: version.startsWith("v") ? version : `v${version}`,
              name: `LunarQuest ${version}`,
              body: manifest.notes || "Performance, stability updates, and new features.",
              html_url: "https://lunarquest.pages.dev/downloads/",
              published_at: manifest.pub_date || new Date().toISOString(),
              assets,
            };
          }
        } catch {
          data = null;
        }
      }

      if (!data) {
        throw new Error("Unable to reach release channel.");
      }

      setRelease(data);
      const isNewer = semverGt(data.tag_name, currentVersion);
      setHasUpdate(isNewer);
      setUnavailable(false);
    } catch {
      // If updater hook reports not-available, we are still up to date
      if (updater?.state.phase === "not-available") {
        setUnavailable(false);
        setHasUpdate(false);
      } else {
        setUnavailable(true);
        setRelease(null);
        setHasUpdate(false);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) void checkForUpdates();
  }, [isOpen]);

  const dmgAsset = release?.assets.find((asset) => asset.name.endsWith(".dmg"));
  const exeAsset = release?.assets.find((asset) => asset.name.endsWith(".exe"));
  const linuxAsset = release?.assets.find((asset) => asset.name.includes("linux"));

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Software update"
      description={`Installed build v${currentVersion.replace(/^v/, "")}.`}
      icon={<DownloadCloud className="h-4 w-4" />}
      size="md"
      footer={
        <DialogActions
          leading={
            <div className="flex items-center gap-3">
              <Button
                compact
                variant="ghost"
                icon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />}
                disabled={loading}
                onClick={() => void checkForUpdates()}
              >
                Check again
              </Button>
              {openChangelog && (
                <Button
                  compact
                  variant="ghost"
                  icon={<History className="h-3.5 w-3.5" />}
                  onClick={() => {
                    onClose();
                    openChangelog();
                  }}
                >
                  Changelog
                </Button>
              )}
            </div>
          }
          primary={<Button onClick={onClose}>Close</Button>}
        />
      }
    >
      {loading && (
        <div className="flex flex-col items-center justify-center gap-3 py-12">
          <RefreshCw className="h-5 w-5 animate-spin text-[var(--text-tertiary)]" />
          <p className="font-mono text-[10px] text-[var(--text-tertiary)]">Checking the release channel</p>
        </div>
      )}

      {!loading && unavailable && (
        <div className="flex items-start gap-2.5 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-tertiary)]" />
          <div>
            <p className="text-[11px] font-medium text-[var(--text-primary)]">
              Running standalone local build v{currentVersion.replace(/^v/, "")} (Offline / Self-Contained Mode)
            </p>
            <p className="mt-0.5 text-[10px] leading-5 text-[var(--text-secondary)]">
              The release channel is unreachable or retired. Every quest, catalog sync, and local feature keeps
              working without it. No further network checks will run automatically.
            </p>
            <div className="mt-2.5 flex items-center gap-2">
              <Button
                compact
                variant="primary"
                icon={<Download className="h-3 w-3" />}
                onClick={() => {
                  void openUrl("https://lunarquest.pages.dev/downloads/").catch(() =>
                    window.open("https://lunarquest.pages.dev/downloads/", "_blank")
                  );
                }}
              >
                Open Downloads Page
              </Button>
              {openChangelog && (
                <Button
                  compact
                  variant="ghost"
                  icon={<History className="h-3 w-3" />}
                  onClick={() => {
                    onClose();
                    openChangelog();
                  }}
                >
                  Version history
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {!loading && !unavailable && !hasUpdate && (
        <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--control-radius)] border border-[color-mix(in_srgb,var(--success)_30%,var(--border-subtle))] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] text-[var(--success)]">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">Up to date</h3>
            <p className="mt-1 text-[10.5px] text-[var(--text-secondary)]">
              LunarQuest v{currentVersion.replace(/^v/, "")} is the latest release.
            </p>
          </div>
        </div>
      )}

      {!loading && release && hasUpdate && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-[var(--control-radius)] border border-[var(--border-strong)] bg-[var(--surface-sunken)] p-3.5">
            <div>
              <div className="section-label">New version</div>
              <div className="mt-1 text-[14px] font-semibold text-[var(--text-primary)]">
                LunarQuest {release.tag_name}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {updater && updater.state.phase === "downloaded" ? (
                <Button
                  compact
                  icon={<RefreshCw className="h-3 w-3" />}
                  onClick={() => void updater.relaunchApp()}
                >
                  Restart
                </Button>
              ) : updater && updater.state.phase === "downloading" ? (
                <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                  {updater.state.percent}%
                </span>
              ) : (
                <Button
                  compact
                  variant="primary"
                  icon={<Download className="h-3 w-3" />}
                  onClick={() => {
                    if (updater) {
                      void updater.downloadAndInstall();
                    } else if (release.html_url) {
                      void openUrl(release.html_url).catch(() => window.open(release.html_url, "_blank"));
                    }
                  }}
                >
                  Update now
                </Button>
              )}
              <Button
                compact
                variant="ghost"
                trailingIcon={<ExternalLink className="h-3 w-3" />}
                onClick={() => {
                  if (!release.html_url) return;
                  void openUrl(release.html_url).catch(() => window.open(release.html_url, "_blank"));
                }}
              >
                Release
              </Button>
            </div>
          </div>

          <div className="max-h-52 overflow-y-auto rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
            <div className="section-label">Release highlights</div>
            <p className="mt-1.5 whitespace-pre-wrap text-[10.5px] leading-5 text-[var(--text-secondary)] select-text">
              {release.body || "Performance updates and bug fixes."}
            </p>
          </div>

          <div>
            <div className="section-label mb-1.5">Install packages</div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { asset: dmgAsset, label: "macOS DMG" },
                { asset: exeAsset, label: "Windows EXE" },
                { asset: linuxAsset, label: "Linux package" },
              ]
                .filter((entry) => entry.asset)
                .map((entry) => (
                  <a
                    key={entry.label}
                    href={entry.asset?.browser_download_url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-2.5 py-2 text-[10px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  >
                    <span className="truncate">{entry.label}</span>
                    <Download className="h-3.5 w-3.5 shrink-0" />
                  </a>
                ))}
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
};
