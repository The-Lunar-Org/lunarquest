import React, { useMemo, useState } from "react";
import { ExternalLink, Flag, History, Search } from "lucide-react";
import { CHANGELOG_HISTORY, CURRENT_VERSION, type ChangelogItem } from "../data/changelog";
import { Button } from "./ui/Button";
import { Dialog, DialogActions } from "./ui/Dialog";
import { Input } from "./ui/Input";
import { SegmentedControl } from "./ui/SegmentedControl";

interface ChangelogModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const TAG_LABELS: Record<string, string> = {
  feat: "New",
  fix: "Fix",
  perf: "Perf",
  security: "Security",
  ui: "UI",
};

function Tag({ item }: { item: ChangelogItem }) {
  return (
    <span className="mr-1.5 inline-flex shrink-0 rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
      {TAG_LABELS[item.type] ?? item.type}
    </span>
  );
}

export const ChangelogModal: React.FC<ChangelogModalProps> = ({ isOpen, onClose }) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<"all" | "major-minor" | "patch">("all");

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

  const currentRelease = CHANGELOG_HISTORY[0];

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
      bodyClassName="px-0 py-0"
      footer={
        <DialogActions
          leading={
            <a
              href="https://github.com/The-Lunar-Org/lunarquest/releases"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 text-[10px] text-[var(--text-tertiary)] transition-colors hover:text-[var(--text-primary)]"
            >
              GitHub releases
              <ExternalLink className="h-3 w-3" />
            </a>
          }
          primary={<Button onClick={onClose}>Close</Button>}
        />
      }
    >
      <div className="sticky top-0 z-10 flex flex-col gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-raised)] px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
        <Input
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Search releases, fixes, and features"
          leadingIcon={<Search className="h-3.5 w-3.5" />}
          wrapperClassName="w-full sm:max-w-sm"
          aria-label="Search changelog"
        />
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

      <div className="space-y-5 px-5 py-4">
        {!searchQuery && selectedCategory === "all" && currentRelease && (
          <section className="rounded-[var(--control-radius)] border border-[var(--border-strong)] bg-[var(--surface-sunken)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded bg-[var(--text-primary)] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[var(--text-inverted)]">
                  v{currentRelease.version}
                </span>
                <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
                  Current build
                </span>
              </div>
              <span className="font-mono text-[9px] text-[var(--text-tertiary)]">{currentRelease.date}</span>
            </div>
            <h3 className="mt-2 text-[13px] font-semibold text-[var(--text-primary)]">{currentRelease.title}</h3>
            <p className="mt-1 text-[10.5px] leading-5 text-[var(--text-secondary)]">{currentRelease.summary}</p>
            <div className="mt-3 space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
              {currentRelease.highlights.map((highlight, index) => (
                <div key={index} className="flex items-start text-[10.5px] leading-5 text-[var(--text-secondary)]">
                  <Tag item={highlight} />
                  <span>{highlight.description}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="relative ml-1.5 space-y-5 border-l border-[var(--border-subtle)] pl-5">
          {filteredReleases.map((release) => {
            const isCurrent = release.version === CURRENT_VERSION;
            return (
              <section key={release.version} className="relative">
                <span
                  className={`absolute -left-[26px] top-1 flex h-2.5 w-2.5 items-center justify-center rounded-full border ${
                    isCurrent
                      ? "border-[var(--text-primary)] bg-[var(--text-primary)]"
                      : "border-[var(--border-strong)] bg-[var(--surface-canvas)]"
                  }`}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] font-semibold text-[var(--text-primary)]">v{release.version}</span>
                  {release.isOrigin && <Flag className="h-3 w-3 text-[var(--text-tertiary)]" />}
                  <span className="font-mono text-[8.5px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
                    {release.releaseType}
                  </span>
                  <span className="ml-auto font-mono text-[9px] text-[var(--text-tertiary)]">{release.date}</span>
                </div>
                <h3 className="mt-1 text-[11.5px] font-medium text-[var(--text-primary)]">{release.title}</h3>
                <p className="mt-0.5 text-[10px] leading-5 text-[var(--text-secondary)]">{release.summary}</p>
                <div className="mt-2 space-y-1">
                  {release.highlights.map((highlight, index) => (
                    <div key={index} className="flex items-start text-[10.5px] leading-5 text-[var(--text-secondary)]">
                      <Tag item={highlight} />
                      <span>{highlight.description}</span>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        {filteredReleases.length === 0 && (
          <div className="py-12 text-center text-[11px] text-[var(--text-tertiary)]">
            No releases match this filter.
          </div>
        )}
      </div>
    </Dialog>
  );
};
