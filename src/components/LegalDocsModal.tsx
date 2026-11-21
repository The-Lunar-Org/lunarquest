import React, { useState } from "react";
import {
  Accessibility,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileText,
  Lock,
  Scale,
  Shield,
  type LucideIcon,
} from "lucide-react";
import { LEGAL_CONTACT_EMAIL } from "../data/legalNotice";
import { LEGAL_DOCUMENTS } from "../data/legalDocs.generated";
import { Button } from "./ui/Button";
import { Dialog, DialogActions } from "./ui/Dialog";

interface LegalDocsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DOC_ICONS: Record<string, LucideIcon> = {
  tos: FileText,
  privacy: Lock,
  charter: Shield,
  eula: Scale,
  disclaimer: AlertTriangle,
  dmca: AlertTriangle,
  accessibility: Accessibility,
  notices: BookOpen,
  license: CheckCircle2,
};

export const LegalDocsModal: React.FC<LegalDocsModalProps> = ({ isOpen, onClose }) => {
  const [activeId, setActiveId] = useState(LEGAL_DOCUMENTS[0]?.id ?? "tos");
  const activeDoc = LEGAL_DOCUMENTS.find((doc) => doc.id === activeId) ?? LEGAL_DOCUMENTS[0];

  const onTabKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    const keys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const index = LEGAL_DOCUMENTS.findIndex((doc) => doc.id === activeId);
    let next = index;
    if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = (index - 1 + LEGAL_DOCUMENTS.length) % LEGAL_DOCUMENTS.length;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") next = (index + 1) % LEGAL_DOCUMENTS.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = LEGAL_DOCUMENTS.length - 1;
    const nextId = LEGAL_DOCUMENTS[next].id;
    setActiveId(nextId);
    window.requestAnimationFrame(() => {
      document.getElementById(`legal-tab-${nextId}`)?.focus();
    });
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Legal & regulatory documentation"
      description="Official terms, EULA, privacy policy, non-affiliation disclaimer, and software license."
      icon={<Shield className="h-4 w-4" />}
      size="xl"
      bodyClassName="p-0 overflow-hidden"
      bodyMask={false}
      footer={
        <DialogActions
          leading={
            <span className="font-mono text-[9.5px] text-[var(--text-tertiary)]">
              {LEGAL_CONTACT_EMAIL}
            </span>
          }
          primary={<Button onClick={onClose}>Acknowledge</Button>}
        />
      }
    >
      <div className="flex h-[min(70vh,620px)]">
        <nav
          role="tablist"
          aria-orientation="vertical"
          aria-label="Legal documents"
          onKeyDown={onTabKeyDown}
          className="w-[210px] shrink-0 overflow-y-auto border-r border-[var(--border-subtle)] p-2"
        >
          {LEGAL_DOCUMENTS.map((doc, index) => {
            const Icon = DOC_ICONS[doc.id] ?? FileText;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                id={`legal-tab-${doc.id}`}
                aria-selected={activeId === doc.id}
                aria-controls="legal-doc-panel"
                tabIndex={activeId === doc.id ? 0 : -1}
                data-active={activeId === doc.id}
                className="sidebar-item"
                onClick={() => setActiveId(doc.id)}
              >
                <span className="w-[18px] shrink-0 font-mono text-[9px] text-[var(--text-tertiary)]">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <Icon className="h-4 w-4" />
                <span className="min-w-0 flex-1 truncate">{doc.label}</span>
              </button>
            );
          })}
        </nav>

        <div
          id="legal-doc-panel"
          role="tabpanel"
          aria-labelledby={`legal-tab-${activeDoc?.id ?? "tos"}`}
          tabIndex={0}
          className="modal-scroll-mask min-w-0 flex-1 overflow-y-auto p-6 select-text"
        >
          {activeDoc && (
            <article className="legal-rendered text-[11px] leading-6 text-[var(--text-secondary)]">
              <header className="mb-4 border-b border-[var(--border-subtle)] pb-3">
                <h2 className="text-lg font-bold text-[var(--text-primary)]">{activeDoc.label}</h2>
                <p className="mt-1 font-mono text-[10px] text-[var(--text-tertiary)]">
                  {activeDoc.summary}
                </p>
                <p className="mt-1 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
                  Source updated {activeDoc.updated}
                </p>
              </header>
              <div dangerouslySetInnerHTML={{ __html: activeDoc.html }} />
            </article>
          )}
        </div>
      </div>
    </Dialog>
  );
};
