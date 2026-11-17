import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Lock,
  Scale,
  Shield,
  type LucideIcon,
} from "lucide-react";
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
  license: CheckCircle2,
};

export const LegalDocsModal: React.FC<LegalDocsModalProps> = ({ isOpen, onClose }) => {
  const [activeId, setActiveId] = useState(LEGAL_DOCUMENTS[0]?.id ?? "tos");
  const activeDoc = LEGAL_DOCUMENTS.find((doc) => doc.id === activeId) ?? LEGAL_DOCUMENTS[0];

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
              contact.theraj01@gmail.com
            </span>
          }
          primary={<Button onClick={onClose}>Acknowledge</Button>}
        />
      }
    >
      <div className="flex h-[min(70vh,620px)]">
        <nav
          className="w-[210px] shrink-0 overflow-y-auto border-r border-[var(--border-subtle)] p-2"
          aria-label="Legal documents"
        >
          {LEGAL_DOCUMENTS.map((doc) => {
            const Icon = DOC_ICONS[doc.id] ?? FileText;
            return (
              <button
                key={doc.id}
                type="button"
                data-active={activeId === doc.id}
                className="sidebar-item"
                onClick={() => setActiveId(doc.id)}
              >
                <Icon className="h-4 w-4" />
                <span className="min-w-0 flex-1 truncate">{doc.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="modal-scroll-mask min-w-0 flex-1 overflow-y-auto p-6 select-text">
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
