import React from "react";
import { ExternalLink } from "lucide-react";

export const MutedQuestAdSlot: React.FC = () => {
  return (
    <div
      role="complementary"
      aria-label="Sponsored announcement"
      className="surface-card flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2 text-[10px] text-[var(--text-secondary)]"
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--surface-active)] px-1.5 py-0.5 font-mono text-[8px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
          SPONSORED
        </span>
        <span className="truncate font-mono text-[9px] text-[var(--text-primary)]">
          Project Lunar Ecosystem: Verified low-overhead desktop utilities &amp; cloud ledger
        </span>
      </div>
      <a
        href="https://lunarquest.pages.dev"
        target="_blank"
        rel="noopener noreferrer"
        className="flex shrink-0 items-center gap-1 font-mono text-[9px] text-[var(--text-tertiary)] transition-colors hover:text-[var(--text-primary)]"
      >
        <span>lunarquest.pages.dev</span>
        <ExternalLink className="h-2.5 w-2.5" />
      </a>
    </div>
  );
};
