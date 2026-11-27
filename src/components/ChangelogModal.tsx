import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUp, ExternalLink, History } from "lucide-react";
import { CHANGELOG_HISTORY, CURRENT_VERSION } from "../data/changelog";
import { ChangelogTimeline } from "./changelog/ChangelogTimeline";
import { Button } from "./ui/Button";
import { Dialog, DialogActions } from "./ui/Dialog";
import { SearchInput } from "./ui/SearchInput";
import { SegmentedControl } from "./ui/SegmentedControl";

interface ChangelogModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChangelogModal: React.FC<ChangelogModalProps> = ({ isOpen, onClose }) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<"all" | "major-minor" | "patch">("all");
  const [showLatest, setShowLatest] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    // Reopening or changing the filter always starts at the newest release. Without this, the
    // floating Latest control can remain visible at scrollTop 0 after a filtered list shrinks.
    scrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
    setShowLatest(false);
  }, [isOpen, searchQuery, selectedCategory]);

  const filteredReleases = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    return CHANGELOG_HISTORY.filter((release) => {
      if (selectedCategory === "major-minor" && release.releaseType === "patch") return false;
      if (selectedCategory === "patch" && release.releaseType !== "patch") return false;
      if (!query) return true;
      return (
        release.version.toLowerCase().includes(query) ||
        release.title.toLowerCase().includes(query) ||
        release.summary.toLowerCase().includes(query) ||
        release.highlights.some((highlight) => highlight.description.toLowerCase().includes(query))
      );
    });
  }, [searchQuery, selectedCategory]);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Version history"
      description={`Sequential releases from v${CHANGELOG_HISTORY[CHANGELOG_HISTORY.length - 1].version} through v${CURRENT_VERSION}.`}
      icon={<History className="h-4 w-4" />}
      size="lg"
      bodyClassName="p-0 overflow-hidden"
      bodyMask={false}
      footer={
        <DialogActions
          leading={
            <a
              href="https://lunarquest.pages.dev/downloads/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 text-[10px] text-[var(--text-tertiary)] transition-colors hover:text-[var(--text-primary)]"
            >
              Downloads &amp; checksums
              <ExternalLink className="h-3 w-3" />
            </a>
          }
          primary={<Button onClick={onClose}>Close</Button>}
        />
      }
    >
      <div className="flex h-[min(70vh,620px)] max-h-full min-h-0 flex-col">
      <div className="flex shrink-0 flex-col gap-2 border-b border-[var(--border-subtle)] bg-[color-mix(in_srgb,var(--surface-raised)_93%,transparent)] px-6 py-3 backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search releases, fixes, and features"
          wrapperClassName="w-full sm:max-w-sm"
          ariaLabel="Search changelog"
        />
        <div className="flex items-center gap-2">
          <motion.span
            layout
            className="hidden shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-0.5 font-mono text-[8.5px] tabular-nums text-[var(--text-tertiary)] sm:inline-flex"
          >
            {filteredReleases.length} {filteredReleases.length === 1 ? "release" : "releases"}
          </motion.span>
          <SegmentedControl
            ariaLabel="Release type"
            value={selectedCategory}
            onChange={setSelectedCategory}
            options={[
              { value: "all", label: "All" },
              { value: "major-minor", label: "Major / minor" },
              { value: "patch", label: "Patches" },
            ]}
          />
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={(event) => setShowLatest(event.currentTarget.scrollTop > 260)}
          className="modal-scroll-mask h-full min-h-0 overflow-y-auto"
        >
          <ChangelogTimeline
            releases={filteredReleases}
            currentVersion={CURRENT_VERSION}
            scrollRef={scrollRef}
          />
        </div>

        <AnimatePresence>
          {showLatest && (
            <motion.button
              type="button"
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: reduceMotion ? 0.01 : 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={() => scrollRef.current?.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" })}
              className="absolute bottom-4 right-4 z-10 flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[color-mix(in_srgb,var(--surface-raised)_88%,transparent)] px-3 py-1.5 font-mono text-[8.5px] uppercase tracking-[0.08em] text-[var(--text-secondary)] shadow-[0_12px_30px_rgba(0,0,0,0.32)] backdrop-blur-xl transition-colors hover:border-[var(--text-primary)] hover:text-[var(--text-primary)]"
            >
              <ArrowUp className="h-3 w-3" />
              Latest
            </motion.button>
          )}
        </AnimatePresence>
      </div>
      </div>
    </Dialog>
  );
};
