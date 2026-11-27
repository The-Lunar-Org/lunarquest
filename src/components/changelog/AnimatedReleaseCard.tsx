import React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Calendar, ChevronDown, ChevronUp, Flag } from "lucide-react";
import type { ChangelogItem, ReleaseEntry } from "../../data/changelog";

const TAG_STYLES: Record<ChangelogItem["type"], { label: string; className: string }> = {
  feat: {
    label: "NEW",
    className: "border-[var(--text-primary)]/40 bg-[var(--text-primary)]/[0.08] text-[var(--text-primary)]",
  },
  arch: { label: "ARCH", className: "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]" },
  ui: { label: "UI", className: "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]" },
  a11y: { label: "A11Y", className: "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]" },
  legal: { label: "LEGAL", className: "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]" },
  fix: { label: "FIX", className: "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]" },
  perf: { label: "PERF", className: "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]" },
  security: {
    label: "SEC",
    className: "border-[var(--text-primary)]/25 bg-[var(--text-primary)]/[0.05] text-[var(--text-primary)]",
  },
  web: { label: "WEB", className: "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]" },
  ext: { label: "EXT", className: "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]" },
};

const ease = [0.16, 1, 0.3, 1] as const;

const Tag: React.FC<{ item: ChangelogItem }> = ({ item }) => {
  const tag = TAG_STYLES[item.type];
  return (
    <span
      className={`mr-2 inline-flex shrink-0 rounded border px-1.5 py-0.5 font-mono text-[8px] font-medium uppercase tracking-[0.08em] ${tag.className}`}
    >
      {tag.label}
    </span>
  );
};

interface AnimatedReleaseCardProps {
  release: ReleaseEntry;
  isCurrent: boolean;
  index: number;
  expanded: boolean;
  onToggle: () => void;
}

export const AnimatedReleaseCard: React.FC<AnimatedReleaseCardProps> = ({
  release,
  isCurrent,
  index,
  expanded,
  onToggle,
}) => {
  const reduceMotion = useReducedMotion();
  const visiblyExpanded = isCurrent || expanded;
  const visibleHighlights = visiblyExpanded ? release.highlights : release.highlights.slice(0, 2);
  const canExpand = !isCurrent && release.highlights.length > 2;

  return (
    <motion.section
      layout
      initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 22, filter: "blur(4px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -10, filter: "blur(3px)" }}
      viewport={{ once: true, margin: "-8% 0px -8% 0px" }}
      transition={{
        duration: reduceMotion ? 0.01 : 0.52,
        delay: reduceMotion ? 0 : Math.min(index * 0.04, 0.2),
        ease,
        layout: { duration: reduceMotion ? 0.01 : 0.32, ease },
      }}
      className="relative pl-8"
    >
      <span
        className={`changelog-node absolute left-0 top-4 flex h-3.5 w-3.5 items-center justify-center rounded-full border ${
          isCurrent
            ? "is-current border-white bg-white"
            : "border-[var(--border-strong)] bg-[var(--surface-canvas)]"
        }`}
      >
        {release.isOrigin && <Flag className="h-2 w-2 text-[var(--text-tertiary)]" />}
        {isCurrent && <span className="h-1 w-1 rounded-full bg-[var(--text-inverted)]" />}
      </span>

      <motion.div
        layout
        className={`surface-card changelog-card changelog-card--animated relative overflow-hidden rounded-[var(--control-radius)] border p-4 ${
          isCurrent ? "is-current" : ""
        }`}
        data-spotlight
      >
        {isCurrent && !reduceMotion && (
          <motion.span
            aria-hidden="true"
            className="changelog-card-sheen pointer-events-none absolute inset-x-0 top-0 h-px"
            initial={{ x: "-120%" }}
            animate={{ x: "120%" }}
            transition={{ duration: 5.5, repeat: Infinity, ease: "linear", repeatDelay: 1.8 }}
          />
        )}

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold tabular-nums ${
              isCurrent
                ? "bg-[var(--text-primary)] text-[var(--text-inverted)]"
                : "border border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]"
            }`}
          >
            v{release.version}
          </span>
          {isCurrent && (
            <span className="flex items-center gap-1 font-mono text-[8px] uppercase tracking-[0.08em] text-[var(--text-primary)]">
              <span className="h-1 w-1 rounded-full bg-[var(--text-primary)]" />
              Current
            </span>
          )}
          {release.isOrigin && (
            <span className="font-mono text-[8px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
              Genesis
            </span>
          )}
          <span className="font-mono text-[8px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
            {release.releaseType}
          </span>
          <span className="ml-auto flex items-center gap-1 font-mono text-[9px] tabular-nums text-[var(--text-tertiary)]">
            <Calendar className="h-3 w-3" />
            {release.date}
          </span>
        </div>

        <h3 className="mt-2 text-[12.5px] font-semibold text-[var(--text-primary)]">{release.title}</h3>
        <p className="mt-1 text-[10.5px] leading-5 text-[var(--text-secondary)]">{release.summary}</p>

        <motion.div
          layout
          className={`mt-3 space-y-1.5 ${isCurrent ? "" : "border-t border-[var(--border-subtle)] pt-3"}`}
        >
          <AnimatePresence initial={false}>
            {visibleHighlights.map((highlight, highlightIndex) => (
              <motion.div
                key={`${release.version}-${highlightIndex}-${highlight.description.slice(0, 24)}`}
                layout
                initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: reduceMotion ? 0.01 : 0.22, ease }}
                className="flex items-start text-[10.5px] leading-5 text-[var(--text-secondary)]"
              >
                <Tag item={highlight} />
                <span>{highlight.description}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>

        {canExpand && (
          <button
            type="button"
            onClick={onToggle}
            className="mt-3 flex items-center gap-1 font-mono text-[8.5px] uppercase tracking-[0.08em] text-[var(--text-tertiary)] transition-colors hover:text-[var(--text-primary)]"
          >
            {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            {expanded ? "Collapse" : `Show all ${release.highlights.length}`}
          </button>
        )}
      </motion.div>
    </motion.section>
  );
};
