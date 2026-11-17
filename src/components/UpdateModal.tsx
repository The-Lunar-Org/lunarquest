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
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  isOpen,
  onClose,
  currentVersion,
  openChangelog,
}) => {
  const [loading, setLoading] = useState(false);
  const [release, setRelease] = useState<ReleaseInfo | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [hasUpdate, setHasUpdate] = useState(false);
  const downloadsUrl = "https://lunarquest.pages.dev/downloads/";

  const checkForUpdates = async () => {
    setLoading(true);
    setUnavailable(false);
    try {
      let rawJson = "";
      try {
        rawJson = await invoke<string>("fetch_latest_github_release");
      } catch {
        const response = await fetch(
          "https://api.github.com/repos/The-Lunar-Org/lunarquest/releases/latest",
          { headers: { Accept: "application/vnd.github.v3+json" } }
        );
        if (!response.ok) throw new Error("release-channel-unavailable");
        rawJson = await response.text();
      }

      const data = JSON.parse(rawJson) as ReleaseInfo;
      setRelease(data);
      setHasUpdate(
        data.tag_name.replace(/^v/, "").trim() !== currentVersion.replace(/^v/, "").trim()
      );
    } catch {
      // The source repository is private, so the public release API is intentionally unavailable.
      // Degrade to a calm notice with a link to the public downloads page instead of a 404 error.
      setUnavailable(true);
      setRelease(null);
      setHasUpdate(false);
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
              Automatic update checks are unavailable
            </p>
            <p className="mt-0.5 text-[10px] leading-5 text-[var(--text-secondary)]">
              This build ships outside the public release channel. Download the latest installer and checksums from the
              downloads page.
            </p>
            <Button
              compact
              className="mt-2"
              trailingIcon={<ExternalLink className="h-3 w-3" />}
              onClick={() => {
                void openUrl(downloadsUrl).catch(() => window.open(downloadsUrl, "_blank"));
              }}
            >
              Open downloads
            </Button>
          </div>
        </div>
      )}

      {!loading && release && !hasUpdate && (
        <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--control-radius)] border border-[color-mix(in_srgb,var(--success)_30%,var(--border-subtle))] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] text-[var(--success)]">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">You are current</h3>
            <p className="mt-1 text-[10.5px] text-[var(--text-secondary)]">
              {release.tag_name} is the latest release.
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
            <Button
              compact
              variant="primary"
              trailingIcon={<ExternalLink className="h-3 w-3" />}
              onClick={() => {
                void openUrl(downloadsUrl).catch(() => window.open(downloadsUrl, "_blank"));
              }}
            >
              Release
            </Button>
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
                    href={downloadsUrl}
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
