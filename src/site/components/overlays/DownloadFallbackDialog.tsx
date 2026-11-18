import React from "react";
import { AlertTriangle } from "lucide-react";
import type { DownloadUnavailableDetail } from "../../lib/download";

interface DownloadFallbackDialogProps { detail: DownloadUnavailableDetail | null; onClose: () => void; }

export const DownloadFallbackDialog: React.FC<DownloadFallbackDialogProps> = ({ detail, onClose }) => {
  if (!detail) return null;
  return (
    <div className="lq-overlay-root" data-side="center">
      <button type="button" className="lq-overlay-backdrop" aria-label="Close download notice" onClick={onClose} />
      <div className="lq-fallback-dialog" role="dialog" aria-modal="true" aria-label="Download unavailable">
        <div className="lq-fallback-icon"><AlertTriangle size={19} strokeWidth={1.5} /></div>
        <h2>Artifact not published yet.</h2>
        <p>The file <code>{detail.fileName}</code> is not on the edge host. The release matrix will label missing builds instead of serving an HTML fallback.</p>
        <ul><li>Use the release matrix to pick a published artifact.</li><li>Run the terminal installer to resolve the highest available version.</li><li>Never run a binary from an unverified page copy.</li></ul>
        <div className="lq-fallback-actions"><a className="lq-button lq-button-primary" href="/downloads/">Open releases</a><button type="button" className="lq-button lq-button-secondary" onClick={onClose}>Close</button></div>
      </div>
    </div>
  );
};
