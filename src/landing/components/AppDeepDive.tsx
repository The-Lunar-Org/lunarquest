import React, { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Activity, ArrowUpRight, Film, Layers, Radio, Search, Terminal } from "lucide-react";
import { FEATURES, RELEASE, type FeatureId } from "../content";
import { QuestsCatalogView } from "./features/QuestsCatalogView";
import { VideoShieldView } from "./features/VideoShieldView";
import { DiagnosticsView } from "./features/DiagnosticsView";
import { RunnersSchematicView } from "./features/RunnersSchematicView";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";

const FEATURE_ICONS = {
  quests: Layers,
  video: Film,
  diagnostics: Activity,
  runners: Terminal,
} as const;

const FEATURE_VIEWS: Record<FeatureId, React.ComponentType> = {
  quests: QuestsCatalogView,
  video: VideoShieldView,
  diagnostics: DiagnosticsView,
  runners: RunnersSchematicView,
};

export const AppDeepDive: React.FC = () => {
  const [activeIndex, setActiveIndex] = useState(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const reduceMotion = useReducedMotion();
  const activeFeature = FEATURES[activeIndex];
  const ActiveView = useMemo(() => FEATURE_VIEWS[activeFeature.id], [activeFeature.id]);
  const ActiveIcon = FEATURE_ICONS[activeFeature.id];

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % FEATURES.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + FEATURES.length) % FEATURES.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = FEATURES.length - 1;
    else return;
    event.preventDefault();
    setActiveIndex(next);
    requestAnimationFrame(() => tabRefs.current[next]?.focus());
  };

  return (
    <section id="app-preview" className="lq-section lq-deep-section" aria-labelledby="deep-title">
      <div className="lq-container">
        <SectionHeading
          index="02"
          eyebrow="App preview"
          title="Every tool inside one native window."
          description={`Four real surfaces from the v${RELEASE.appVersion} desktop app. Switch tabs to inspect the same views, controls, and local states you use every day.`}
          id="deep-title"
        />

        <Reveal delay={0.06} className="lq-deep-tabs-wrap">
          <div className="lq-deep-tabs" role="tablist" aria-label="LunarQuest app views">
            {FEATURES.map((feature, index) => {
              const Icon = FEATURE_ICONS[feature.id];
              const active = index === activeIndex;
              return (
                <button
                  key={feature.id}
                  ref={(element) => {
                    tabRefs.current[index] = element;
                  }}
                  id={`deep-tab-${feature.id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`deep-panel-${feature.id}`}
                  tabIndex={active ? 0 : -1}
                  className="lq-deep-tab"
                  data-active={active}
                  onClick={() => setActiveIndex(index)}
                  onKeyDown={(event) => handleKeyDown(event, index)}
                >
                  {active ? (
                    <motion.span
                      layoutId="lq-feature-pill"
                      className="lq-deep-tab-pill"
                      transition={
                        reduceMotion
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 360, damping: 32, mass: 0.55 }
                      }
                    />
                  ) : null}
                  <span className="lq-deep-tab-icon">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="lq-deep-tab-copy">
                    <span className="lq-deep-tab-index">{feature.index}</span>
                    <strong>{feature.label}</strong>
                    <small>{feature.meta}</small>
                  </span>
                  <ArrowUpRight className="lq-deep-tab-arrow h-3.5 w-3.5" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </Reveal>

        <Reveal delay={0.1} className="lq-deep-frame-wrap">
          <div className="lq-deep-frame">
            <div className="lq-deep-titlebar">
              <span className="lq-traffic-lights" aria-hidden="true">
                <span className="lq-traffic-light" />
                <span className="lq-traffic-light" />
                <span className="lq-traffic-light" />
              </span>
              <span className="lq-deep-title">
                <ActiveIcon className="h-3.5 w-3.5" aria-hidden="true" />
                LunarQuest / {activeFeature.label}
              </span>
              <span className="lq-deep-titlebar-actions">
                <span className="lq-command-key" aria-hidden="true">
                  <Search className="h-3 w-3" />
                  <span>Command</span>
                  <span className="lq-key">⌘ K</span>
                </span>
                <span className="lq-live-pill"><span className="lq-status-dot" aria-hidden="true" />Interactive</span>
              </span>
            </div>

            <div className="lq-deep-panel">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeFeature.id}
                  id={`deep-panel-${activeFeature.id}`}
                  role="tabpanel"
                  aria-labelledby={`deep-tab-${activeFeature.id}`}
                  initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -5 }}
                  transition={{ duration: reduceMotion ? 0.01 : 0.3, ease: [0.16, 1, 0.3, 1] }}
                >
                  <ActiveView />
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="lq-deep-statusbar">
              <span className="lq-status-item"><span className="lq-status-dot" aria-hidden="true" />Preview surface</span>
              <span className="lq-status-divider" aria-hidden="true" />
              <span className="lq-status-item"><span className="lq-status-dot" aria-hidden="true" />Local only</span>
              <span className="lq-status-spacer" />
              <span>v{RELEASE.appVersion}</span>
              <span className="lq-status-item lq-status-item--hide-sm"><Terminal className="h-3 w-3" aria-hidden="true" /> No cloud relay</span>
            </div>
          </div>
          <div className="lq-deep-frame-foot">
            <span>{activeFeature.title}</span>
            <span>{activeFeature.meta}</span>
            <span>Interactive prototype · no Discord account connected</span>
          </div>
        </Reveal>
      </div>
    </section>
  );
};
