import React, { useState } from "react";
import { Check, Copy, Download, Loader2 } from "lucide-react";
import type { PlatformKey } from "../content";
import type { ReleaseArtifact, ReleaseIndex } from "../lib/releases";
import { exactBytes, formatBytes, formatReleaseDate } from "../lib/releases";
import { AppleIcon, Crosshair, LinuxIcon, WindowsIcon } from "./Icons";
import { SpotlightSurface } from "./ui/SpotlightSurface";

interface ReleaseMatrixProps { releaseIndex: ReleaseIndex | null; onDownloadArtifact: (artifact: ReleaseArtifact) => void; }
const PLATFORM_ICONS: Record<PlatformKey, React.ComponentType<{ size?: number }>> = { macos: AppleIcon, windows: WindowsIcon, linux: LinuxIcon };

export const ReleaseMatrix: React.FC<ReleaseMatrixProps> = ({ releaseIndex, onDownloadArtifact }) => {
  const [copied, setCopied] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const artifacts = releaseIndex?.artifacts ?? [];

  const copyHash = async (artifact: ReleaseArtifact) => {
    if (!artifact.sha256) return;
    try {
      await navigator.clipboard.writeText(artifact.sha256);
      setCopied(artifact.id);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      // The full hash remains visible for manual copy.
    }
  };
  const download = (artifact: ReleaseArtifact) => {
    setPending(artifact.id);
    onDownloadArtifact(artifact);
    window.setTimeout(() => setPending(null), 1600);
  };

  return (
    <section id="releases" className="lq-section lq-release-section">
      <div className="lq-shell">
        <div className="lq-section-kicker" data-reveal><Crosshair className="lq-crosshair" /><span>06 / RELEASES</span><span className="lq-section-kicker-line" aria-hidden="true" /><span>VERIFIABLE ARTIFACTS</span></div>
        <div className="lq-section-heading-row" data-reveal><div><h2>Every artifact.<br />Every hash.</h2></div><div className="lq-release-heading-side"><p>The matrix reads `/releases/manifest.json` and `/releases/SHA256SUMS.txt`, then probes each artifact for its exact byte size. Missing builds are labeled, never substituted with a fake binary.</p><div className="lq-release-meta"><span>CHANNEL</span><strong>v{releaseIndex?.version ?? "1.7.3"}</strong><span>DATE</span><strong>{formatReleaseDate(releaseIndex?.releaseDate ?? null)}</strong></div></div></div>
        <SpotlightSurface className="lq-release-matrix" data-reveal>
          <div className="lq-release-matrix-head"><span>PLATFORM</span><span>ARTIFACT</span><span>BYTES</span><span>SHA-256</span><span>ACTION</span></div>
          {artifacts.length === 0 ? <div className="lq-release-loading"><Loader2 size={16} strokeWidth={1.5} className="is-spinning" aria-hidden="true" />Reading release manifests</div> : artifacts.map((artifact) => {
            const Icon = PLATFORM_ICONS[artifact.platform];
            return (
              <div key={artifact.id} className={`lq-release-row ${artifact.available ? "" : "is-unavailable"}`}>
                <div className="lq-release-platform"><Icon size={17} /><span><strong>{artifact.label}</strong><small>{artifact.detail}</small></span></div>
                <div className="lq-release-file"><code>{artifact.fileName}</code><span>{artifact.fallback ? `FALLBACK v${artifact.version}` : artifact.available ? "PUBLISHED" : "BUILD PENDING"}</span></div>
                <div className="lq-release-size"><strong>{formatBytes(artifact.size)}</strong><small>{exactBytes(artifact.size)}</small></div>
                <button type="button" className={`lq-hash-pill ${copied === artifact.id ? "is-copied" : ""}`} disabled={!artifact.sha256} onClick={() => void copyHash(artifact)} aria-label={artifact.sha256 ? `Copy SHA-256 for ${artifact.fileName}` : "SHA-256 pending"}>{copied === artifact.id ? <Check size={11} strokeWidth={1.5} /> : <Copy size={11} strokeWidth={1.5} />}<code>{artifact.sha256 ? `${artifact.sha256.slice(0, 10)}...${artifact.sha256.slice(-6)}` : "HASH PENDING"}</code></button>
                <button type="button" className="lq-release-action" disabled={!artifact.available} onClick={() => download(artifact)}>{pending === artifact.id ? <Loader2 size={13} strokeWidth={1.5} className="is-spinning" aria-hidden="true" /> : <Download size={13} strokeWidth={1.5} aria-hidden="true" />}{artifact.available ? "Download" : "Unavailable"}</button>
              </div>
            );
          })}
          <div className="lq-release-foot"><span>{releaseIndex?.totalBytes ? `${formatBytes(releaseIndex.totalBytes)} total` : "Sizes load from live artifact headers"}</span><a href="/downloads/">Open downloads page</a><a href="/releases/SHA256SUMS.txt">SHA256SUMS.txt</a></div>
        </SpotlightSurface>
      </div>
    </section>
  );
};
