import React, { useMemo, useState } from "react";
import { Calendar, ExternalLink, Flag, History } from "lucide-react";
import { CHANGELOG_HISTORY, CURRENT_VERSION, type ChangelogItem } from "../data/changelog";
import { Button } from "./ui/Button";
import { Dialog, DialogActions } from "./ui/Dialog";
import { SearchInput } from "./ui/SearchInput";
import { SegmentedControl } from "./ui/SegmentedControl";

interface ChangelogModalProps {
  isOpen: boolean;
  onClose: () => void;
}

// Monochrome semantic tags: category is carried by the label text and weight,
// never by color. Mirrored across the repo changelog and the website.
const TAG_STYLES: Record<ChangelogItem["type"], { label: string; className: string }> = {
  feat: {
    label: "NEW",
    className: "border-[var(--text-primary)]/40 bg-[var(--text-primary)]/[0.08] text-[var(--text-primary)]",
  },
  arch: {
    label: "ARCH",
    className: "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]",
  },
  ui: {
    label: "UI",
    className: "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]",
  },
  a11y: {
    label: "A11Y",
    className: "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]",
  },
  legal: {
    label: "LEGAL",
    className: "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]",
  },
  fix: {
    label: "FIX",
    className: "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]",
  },
  perf: {
    label: "PERF",
    className: "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]",
  },
  security: {
    label: "SEC",
    className: "border-[var(--text-primary)]/25 bg-[var(--text-primary)]/[0.05] text-[var(--text-primary)]",
  },
  web: {
    label: "WEB",
    className: "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]",
  },
  ext: {
    label: "EXT",
    className: "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]",
  },
};

function Tag({ item }: { item: ChangelogItem }) {
  const tag = TAG_STYLES[item.type];
  return (
    <span
      className={`mr-2 inline-flex shrink-0 rounded border px-1.5 py-0.5 font-mono text-[8px] font-medium uppercase tracking-[0.08em] ${tag.className}`}
    >
      {tag.label}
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

      <div className="modal-scroll-mask min-h-0 flex-1 overflow-y-auto">
      <div className="relative px-6 py-5">
        <div className="changelog-spine absolute bottom-8 left-[31px] top-8 w-px" aria-hidden="true" />
        <div className="space-y-4">
          {filteredReleases.map((release) => {
            const isCurrent = release.version === CURRENT_VERSION;
            return (
              <section key={release.version} className="relative pl-8">
                <span
                  className={`changelog-node absolute left-0 top-4 flex h-3.5 w-3.5 items-center justify-center rounded-full border ${
                    isCurrent ? "is-current border-white bg-white" : "border-[var(--border-strong)] bg-[var(--surface-canvas)]"
                  }`}
                >
                  {release.isOrigin && <Flag className="h-2 w-2 text-[var(--text-tertiary)]" />}
                  {isCurrent && <span className="h-1 w-1 rounded-full bg-[var(--text-inverted)]" />}
                </span>

                <div
                  className={`surface-card changelog-card rounded-[var(--control-radius)] border p-4 ${
                    isCurrent ? "is-current" : ""
                  }`}
                  data-spotlight
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                        isCurrent
                          ? "bg-[var(--text-primary)] text-[var(--text-inverted)]"
                          : "border border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]"
                      }`}
                    >
                      v{release.version}
                    </span>
                    {isCurrent && (
                      <span className="font-mono text-[8px] uppercase tracking-[0.08em] text-[var(--success)]">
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
                    <span className="ml-auto flex items-center gap-1 font-mono text-[9px] text-[var(--text-tertiary)]">
                      <Calendar className="h-3 w-3" />
                      {release.date}
                    </span>
                  </div>

                  <h3 className="mt-2 text-[12.5px] font-semibold text-[var(--text-primary)]">{release.title}</h3>
                  <p className="mt-1 text-[10.5px] leading-5 text-[var(--text-secondary)]">{release.summary}</p>

                  <div className={`mt-3 space-y-1.5 ${isCurrent ? "" : "border-t border-[var(--border-subtle)] pt-3"}`}>
                    {(isCurrent ? release.highlights : release.highlights.slice(0, 2)).map((highlight, index) => (
                      <div key={index} className="flex items-start text-[10.5px] leading-5 text-[var(--text-secondary)]">
                        <Tag item={highlight} />
                        <span>{highlight.description}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            );
          })}
        </div>

        {filteredReleases.length === 0 && (
          <div className="py-12 text-center">
            <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
              No matching releases
            </div>
            <p className="mt-2 text-[10.5px] text-[var(--text-secondary)]">Adjust the filter or search query.</p>
          </div>
        )}
      </div>
      </div>
      </div>
    </Dialog>
  );
};
