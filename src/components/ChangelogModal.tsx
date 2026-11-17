import React, { useState, useMemo } from "react";
import {
  X,
  History,
  Sparkles,
  GitCommit,
  CheckCircle2,
  Calendar,
  ExternalLink,
  Search,
  ArrowRight,
  ShieldCheck,
  Zap,
  Wrench,
  Palette,
  Flag
} from "lucide-react";
import { CHANGELOG_HISTORY, CURRENT_VERSION, ReleaseEntry, ChangelogItem } from "../data/changelog";

interface ChangelogModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChangelogModal: React.FC<ChangelogModalProps> = ({ isOpen, onClose }) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<"all" | "major-minor" | "patch">("all");

  const filteredReleases = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return CHANGELOG_HISTORY.filter((rel) => {
      if (selectedCategory === "major-minor") {
        if (rel.releaseType !== "major" && rel.releaseType !== "minor" && rel.releaseType !== "current") {
          return false;
        }
      } else if (selectedCategory === "patch") {
        if (rel.releaseType !== "patch") {
          return false;
        }
      }

      if (!q) return true;

      const inVersion = rel.version.toLowerCase().includes(q);
      const inTitle = rel.title.toLowerCase().includes(q);
      const inSummary = rel.summary.toLowerCase().includes(q);
      const inHighlights = rel.highlights.some((h) => h.description.toLowerCase().includes(q));

      return inVersion || inTitle || inSummary || inHighlights;
    });
  }, [searchQuery, selectedCategory]);

  if (!isOpen) return null;

  const currentRelease = CHANGELOG_HISTORY[0];
  const originRelease = CHANGELOG_HISTORY[CHANGELOG_HISTORY.length - 1];

  const getTagBadge = (item: ChangelogItem) => {
    switch (item.type) {
      case "feat":
        return (
          <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-white/10 text-white border border-white/15">
            <Sparkles className="w-2.5 h-2.5 text-zinc-300" />
            <span>New</span>
          </span>
        );
      case "fix":
        return (
          <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-zinc-800 text-zinc-300 border border-zinc-700">
            <Wrench className="w-2.5 h-2.5 text-zinc-400" />
            <span>Fix</span>
          </span>
        );
      case "perf":
        return (
          <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-zinc-900 text-zinc-300 border border-zinc-700">
            <Zap className="w-2.5 h-2.5 text-zinc-400" />
            <span>Perf</span>
          </span>
        );
      case "security":
        return (
          <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-zinc-900 text-zinc-200 border border-zinc-700">
            <ShieldCheck className="w-2.5 h-2.5 text-zinc-300" />
            <span>Security</span>
          </span>
        );
      case "ui":
        return (
          <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-zinc-900 text-zinc-300 border border-zinc-700">
            <Palette className="w-2.5 h-2.5 text-zinc-400" />
            <span>UI</span>
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in duration-200 select-none">
      <div className="bg-[#090b10] border border-white/10 rounded-2xl max-w-2xl w-full flex flex-col shadow-2xl overflow-hidden max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between bg-black/60">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-xl bg-white/5 border border-white/10 text-white">
              <History className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-sm font-bold text-white tracking-tight">
                  Version History & Changelog
                </h3>
                <span className="px-1.5 py-0.5 rounded bg-white text-black text-[10px] font-mono font-bold">
                  v{CURRENT_VERSION}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                From Genesis (v{originRelease.version}) to Current (v{CURRENT_VERSION}) &bull; Non-skipping sequential releases
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition-all border border-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Milestone Evolution Banner */}
        <div className="bg-white/[0.02] border-b border-white/5 px-5 py-3">
          <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-2">
            <span className="font-semibold text-zinc-200 flex items-center space-x-1.5">
              <Flag className="w-3 h-3 text-zinc-400" />
              <span>Release Progression Milestones</span>
            </span>
            <span className="font-mono text-zinc-500">
              {CHANGELOG_HISTORY.length} Sequential Builds (0 Skipped)
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-mono">
            <div className="p-2 rounded-lg bg-white/[0.03] border border-white/5">
              <span className="text-zinc-500 block">Genesis Origin</span>
              <strong className="text-zinc-200">v1.0.0</strong>
              <span className="text-[9px] text-zinc-400 block truncate">Dual-Engine Core</span>
            </div>
            <div className="p-2 rounded-lg bg-white/[0.03] border border-white/5">
              <span className="text-zinc-500 block">Stability Suite</span>
              <strong className="text-zinc-200">v1.0.1 – v1.0.9</strong>
              <span className="text-[9px] text-zinc-400 block truncate">Process & Sockets</span>
            </div>
            <div className="p-2 rounded-lg bg-white/[0.03] border border-white/5">
              <span className="text-zinc-500 block">Global Catalog</span>
              <strong className="text-zinc-200">v1.1.0 – v1.1.9</strong>
              <span className="text-[9px] text-zinc-400 block truncate">25k+ Game Library</span>
            </div>
            <div className="p-2 rounded-lg bg-white/10 border border-white/20">
              <span className="text-zinc-300 block">Current Build</span>
              <strong className="text-white">v1.2.0 – v1.2.1</strong>
              <span className="text-[9px] text-zinc-300 block truncate">SemVer & Changelog</span>
            </div>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="px-5 py-3 border-b border-white/5 bg-black/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* Search */}
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search release highlights, features, fixes..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-white/30"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center space-x-1 shrink-0 text-xs">
            {[
              { id: "all", label: "All (22)" },
              { id: "major-minor", label: "Major & Minor" },
              { id: "patch", label: "Patches" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setSelectedCategory(tab.id as any)}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  selectedCategory === tab.id
                    ? "bg-white text-black font-semibold"
                    : "text-zinc-400 hover:text-white hover:bg-white/5"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Timeline */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Latest Version Highlight Card if at top */}
          {!searchQuery && selectedCategory === "all" && (
            <div className="p-4 rounded-xl bg-gradient-to-br from-white/[0.08] to-white/[0.02] border border-white/15 relative overflow-hidden">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center space-x-2">
                  <span className="px-2 py-0.5 rounded-md bg-white text-black font-mono font-bold text-xs">
                    v{currentRelease.version}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white/10 text-zinc-200 border border-white/20 text-[10px] font-semibold">
                    Current Active Build
                  </span>
                </div>
                <div className="flex items-center space-x-1.5 text-zinc-400 text-[11px] font-mono">
                  <Calendar className="w-3 h-3" />
                  <span>{currentRelease.date}</span>
                </div>
              </div>

              <h4 className="text-sm font-bold text-white mb-1.5">{currentRelease.title}</h4>
              <p className="text-xs text-zinc-300 leading-relaxed mb-3">
                {currentRelease.summary}
              </p>

              <div className="space-y-1.5 pt-2 border-t border-white/10">
                <span className="text-[10px] font-mono uppercase text-zinc-400 font-bold block">
                  Recent Update Changes:
                </span>
                {currentRelease.highlights.map((item, idx) => (
                  <div key={idx} className="flex items-start space-x-2 text-xs text-zinc-200">
                    <div className="mt-0.5 shrink-0">{getTagBadge(item)}</div>
                    <span className="leading-snug">{item.description}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Chronological Timeline */}
          <div className="relative pl-6 space-y-6 border-l border-white/10 ml-2">
            {filteredReleases.map((release) => {
              const isOrigin = release.isOrigin;
              const isCurrent = release.version === CURRENT_VERSION;

              return (
                <div key={release.version} className="relative group">
                  {/* Timeline Node Dot */}
                  <div
                    className={`absolute -left-[31px] top-1 w-4 h-4 rounded-full border flex items-center justify-center transition-all ${
                      isCurrent
                        ? "bg-white border-white text-black ring-4 ring-white/20"
                        : isOrigin
                        ? "bg-black border-white/60 text-white ring-2 ring-white/10"
                        : "bg-black border-white/30 group-hover:border-white text-zinc-400"
                    }`}
                  >
                    {isCurrent ? (
                      <CheckCircle2 className="w-2.5 h-2.5" />
                    ) : isOrigin ? (
                      <Flag className="w-2.5 h-2.5" />
                    ) : (
                      <GitCommit className="w-2.5 h-2.5" />
                    )}
                  </div>

                  {/* Release Content Box */}
                  <div className="p-3.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.04] border border-white/5 hover:border-white/10 transition-all">
                    {/* Header Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-mono font-bold text-white px-2 py-0.5 rounded bg-white/10 border border-white/15">
                          v{release.version}
                        </span>
                        {isOrigin && (
                          <span className="px-1.5 py-0.5 rounded bg-white/20 text-white font-mono text-[9px] uppercase font-bold">
                            Where It Started
                          </span>
                        )}
                        {isCurrent && (
                          <span className="px-1.5 py-0.5 rounded bg-white text-black font-mono text-[9px] uppercase font-bold">
                            Where It Is Now
                          </span>
                        )}
                        <span className="text-[10px] font-mono text-zinc-500 uppercase">
                          {release.releaseType}
                        </span>
                      </div>

                      <span className="text-[10px] font-mono text-zinc-500 flex items-center space-x-1">
                        <Calendar className="w-3 h-3" />
                        <span>{release.date}</span>
                      </span>
                    </div>

                    {/* Title & Summary */}
                    <h5 className="text-xs font-semibold text-zinc-100 mb-1">
                      {release.title}
                    </h5>
                    <p className="text-[11px] text-zinc-400 leading-relaxed mb-2.5">
                      {release.summary}
                    </p>

                    {/* Highlights */}
                    <div className="space-y-1 pt-2 border-t border-white/5">
                      {release.highlights.map((h, i) => (
                        <div key={i} className="flex items-start space-x-2 text-[11px] text-zinc-300">
                          <div className="mt-0.5 shrink-0">{getTagBadge(h)}</div>
                          <span className="leading-snug text-zinc-300">{h.description}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {filteredReleases.length === 0 && (
            <div className="py-12 text-center text-zinc-500 text-xs">
              No releases match "{searchQuery}".
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-white/10 bg-black/60 flex items-center justify-between text-xs">
          <a
            href="https://github.com/The-Lunar-Org/lunarquest/releases"
            target="_blank"
            rel="noreferrer"
            className="flex items-center space-x-1.5 text-zinc-400 hover:text-white transition-all text-[11px]"
          >
            <span>GitHub Releases</span>
            <ExternalLink className="w-3 h-3" />
          </a>

          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-white text-black font-semibold text-xs hover:bg-zinc-200 transition-all"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
