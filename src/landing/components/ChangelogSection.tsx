import React from "react";
import { ArrowUpRight, CheckCircle2, History, Shield, Sparkles, Terminal } from "lucide-react";
import { CHANGELOG_PREVIEW, RELEASE } from "../content";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";
import { SpotlightCard } from "./SpotlightCard";

const TYPE_ICONS: Record<string, React.FC<{ className?: string }>> = {
  security: Shield,
  feat: Sparkles,
  ui: CheckCircle2,
  fix: Terminal,
};

interface ChangelogSectionProps {
  onOpenFullChangelog?: () => void;
}

export const ChangelogSection: React.FC<ChangelogSectionProps> = ({ onOpenFullChangelog }) => {
  return (
    <section id="changelog" className="lq-section lq-changelog-section" aria-labelledby="changelog-section-title">
      <div className="lq-container">
        <SectionHeading
          index="04"
          eyebrow="Updates & What's New"
          title="Engineered in the open. Continuously refined."
          description={`Track changes, security audits, and feature enhancements across every desktop build. Currently running v${RELEASE.appVersion}.`}
          id="changelog-section-title"
        />

        <div className="lq-changelog-cards-grid">
          {CHANGELOG_PREVIEW.slice(0, 3).map((entry, index) => {
            const isLatest = entry.version === RELEASE.appVersion;
            return (
              <Reveal key={entry.version} delay={index * 0.08}>
                <SpotlightCard as="article" className="lq-changelog-card" data-latest={isLatest}>
                  <div className="lq-changelog-card-top">
                    <div className="lq-changelog-version-tag">
                      <span className="lq-version-badge">v{entry.version}</span>
                      {isLatest ? <span className="lq-latest-badge">Latest release</span> : null}
                    </div>
                    <time className="lq-changelog-card-date">{entry.date}</time>
                  </div>

                  <h3 className="lq-changelog-card-title">{entry.title}</h3>
                  <p className="lq-changelog-card-summary">{entry.summary}</p>

                  <ul className="lq-changelog-highlights-list" role="list">
                    {entry.highlights.map((highlight, hIndex) => {
                      const Icon = TYPE_ICONS[highlight.type] || Sparkles;
                      return (
                        <li key={hIndex} className="lq-changelog-highlight-item">
                          <span className={`lq-highlight-type lq-highlight-type--${highlight.type}`}>
                            <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                            {highlight.type}
                          </span>
                          <span className="lq-highlight-text">{highlight.description}</span>
                        </li>
                      );
                    })}
                  </ul>
                </SpotlightCard>
              </Reveal>
            );
          })}
        </div>

        <div className="lq-changelog-section-foot">
          <button
            type="button"
            className="lq-text-link-button"
            onClick={onOpenFullChangelog}
            aria-label="View complete release history"
          >
            <History className="h-4 w-4" aria-hidden="true" />
            <span>View complete release archive</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
};
