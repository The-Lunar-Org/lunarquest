import React, { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { CHANGELOG_HISTORY, CURRENT_VERSION, type ChangelogItem } from "../../../data/changelog";
import { Drawer } from "./Drawer";

interface ChangelogDrawerProps { open: boolean; onClose: () => void; }
const TAG_LABELS: Record<ChangelogItem["type"], string> = { feat: "FEAT", arch: "ARCH", ui: "UI", a11y: "A11Y", legal: "LEGAL", fix: "FIX", perf: "PERF", security: "SEC", web: "WEB", ext: "EXT" };

export const ChangelogDrawer: React.FC<ChangelogDrawerProps> = ({ open, onClose }) => {
  const [query, setQuery] = useState("");
  const releases = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return CHANGELOG_HISTORY;
    return CHANGELOG_HISTORY.filter((release) => release.version.toLowerCase().includes(needle) || release.title.toLowerCase().includes(needle) || release.summary.toLowerCase().includes(needle) || release.highlights.some((item) => item.description.toLowerCase().includes(needle)));
  }, [query]);

  return (
    <Drawer open={open} onClose={onClose} title="Release log" eyebrow="CHANGELOG / SEQUENTIAL">
      <div className="lq-drawer-search"><Search size={14} strokeWidth={1.5} aria-hidden="true" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search versions, fixes, architecture" aria-label="Search changelog" /><span>{releases.length}</span></div>
      <div className="lq-changelog-list">
        {releases.map((release) => {
          const current = release.version === CURRENT_VERSION;
          return (
            <article key={release.version} className={`lq-changelog-entry ${current ? "is-current" : ""}`}>
              <div className="lq-changelog-meta"><span className="lq-changelog-version">v{release.version}</span>{current ? <span className="lq-changelog-current">CURRENT</span> : null}<span>{release.releaseType.toUpperCase()}</span><span className="lq-changelog-date">{release.date}</span></div>
              <h3>{release.title}</h3><p>{release.summary}</p>
              <div className="lq-changelog-highlights">{(current ? release.highlights : release.highlights.slice(0, 2)).map((item, index) => <div key={`${release.version}-${index}`}><span className={`lq-tag lq-tag-${item.type}`}>{TAG_LABELS[item.type]}</span><p>{item.description}</p></div>)}</div>
            </article>
          );
        })}
        {releases.length === 0 ? <div className="lq-drawer-empty"><strong>No matching releases.</strong><span>Try a version number or a component name.</span></div> : null}
      </div>
    </Drawer>
  );
};
