import React, { useMemo, useState } from "react";
import { ArrowUpRight, FileText } from "lucide-react";
import { LEGAL_DOCUMENTS } from "../../../data/legalDocs.generated";
import { Drawer } from "./Drawer";

interface LegalDrawerProps { open: boolean; onClose: () => void; }

export const LegalDrawer: React.FC<LegalDrawerProps> = ({ open, onClose }) => {
  const [activeId, setActiveId] = useState(LEGAL_DOCUMENTS[0]?.id ?? "tos");
  const active = useMemo(() => LEGAL_DOCUMENTS.find((document) => document.id === activeId) ?? LEGAL_DOCUMENTS[0], [activeId]);
  return (
    <Drawer open={open} onClose={onClose} title="Legal center" eyebrow="PUBLIC DOCUMENTS / NO ACCOUNT REQUIRED" className="lq-drawer-legal">
      <div className="lq-legal-layout">
        <nav className="lq-legal-nav" aria-label="Legal documents">
          {LEGAL_DOCUMENTS.map((document, index) => (
            <button key={document.id} type="button" data-active={document.id === activeId} onClick={() => setActiveId(document.id)}><span>{String(index + 1).padStart(2, "0")}</span><span><strong>{document.short}</strong><small>{document.label}</small></span><FileText size={13} strokeWidth={1.5} aria-hidden="true" /></button>
          ))}
        </nav>
        <div className="lq-legal-content">
          {active ? <>
            <div className="lq-legal-head"><div><span>{active.label}</span><small>UPDATED {active.updated}</small></div><a href="/legal/" target="_blank" rel="noreferrer">Full page<ArrowUpRight size={12} strokeWidth={1.5} /></a></div>
            <div className="lq-legal-prose" dangerouslySetInnerHTML={{ __html: active.html }} />
          </> : null}
        </div>
      </div>
    </Drawer>
  );
};
