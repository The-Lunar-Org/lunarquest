import React, { useEffect, useRef } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { CHANGELOG_PREVIEW, RELEASE } from "../content";

interface ChangelogDialogProps {
  open: boolean;
  onClose: () => void;
}

export const ChangelogDialog: React.FC<ChangelogDialogProps> = ({ open, onClose }) => {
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
      className="lq-changelog-dialog"
      aria-labelledby="changelog-title"
      aria-modal="true"
      onClose={() => {
        restoreFocus();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      <div className="lq-changelog-panel">
        <header className="lq-changelog-head">
          <div>
            <div className="lq-feature-kicker">Release notes</div>
            <h2 id="changelog-title">Changelog</h2>
            <p>LunarQuest is currently on app version {RELEASE.appVersion}. Here is the latest work.</p>
          </div>
          <button type="button" className="lq-changelog-close" onClick={onClose} aria-label="Close changelog">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="lq-changelog-list">
          {CHANGELOG_PREVIEW.map((entry) => (
            <article key={entry.version} className="lq-changelog-entry" data-latest={entry.version === RELEASE.appVersion}>
              <div className="lq-changelog-version">
                <span>v{entry.version}</span>
                {entry.version === RELEASE.appVersion ? <span className="lq-changelog-current">current</span> : null}
              </div>
              <h3>{entry.title}</h3>
              <div className="lq-changelog-date">{entry.date}</div>
              <p>{entry.summary}</p>
              <ul>
                {entry.highlights.slice(0, 3).map((highlight) => (
                  <li key={highlight.description}>
                    <span>{highlight.type}</span>
                    {highlight.description}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <footer className="lq-changelog-foot">
          <span>Full history lives inside the app.</span>
          <a href={RELEASE.releasePage}>Downloads &amp; checksums <ArrowUpRight className="h-3 w-3" aria-hidden="true" /></a>
        </footer>
      </div>
    </dialog>
  );
};
