import React, { useEffect, useRef } from "react";
import { Download, Terminal, X } from "lucide-react";
import { RELEASE } from "../content";

interface DownloadFallbackDialogProps {
  open: boolean;
  onClose: () => void;
  fileName?: string;
}

export const DownloadFallbackDialog: React.FC<DownloadFallbackDialogProps> = ({
  open,
  onClose,
  fileName,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      triggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const restoreFocus = () => {
    const trigger = triggerRef.current;
    triggerRef.current = null;
    if (trigger?.isConnected) window.requestAnimationFrame(() => trigger.focus());
  };

  return (
    <dialog
      ref={dialogRef}
      className="lq-download-fallback"
      aria-labelledby="download-fallback-title"
      aria-modal="true"
      onClose={() => {
        restoreFocus();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      <div className="lq-download-fallback-panel">
        <header className="lq-download-fallback-head">
          <div>
            <div className="lq-feature-kicker">
              <Download className="h-3 w-3" aria-hidden="true" />
              Release artifact
            </div>
            <h2 id="download-fallback-title">Installer not uploaded yet</h2>
            <p>
              {fileName ? (
                <>
                  <code>{fileName}</code> is not available on the release host right now.
                </>
              ) : (
                "This installer is not available on the release host right now."
              )}
            </p>
          </div>
          <button type="button" className="lq-changelog-close" onClick={onClose} aria-label="Close download notice">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="lq-download-fallback-body">
          <p>Nothing is broken — installers publish after each release build. You can:</p>
          <ul>
            <li>Open the downloads page to grab the current artifact and its SHA-256 manifest.</li>
            <li>
              Rebuild locally with <code>pnpm tauri:build</code> to produce a fresh installer.
            </li>
            <li>Check the changelog to confirm the version you are expecting.</li>
          </ul>
        </div>

        <footer className="lq-download-fallback-foot">
          <a href={RELEASE.releasePage} className="lq-primary-btn">
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Downloads &amp; checksums
          </a>
          <span className="lq-download-fallback-hint">
            <Terminal className="h-3 w-3" aria-hidden="true" />
            Artifacts are hosted locally; no private repository access required.
          </span>
        </footer>
      </div>
    </dialog>
  );
};
