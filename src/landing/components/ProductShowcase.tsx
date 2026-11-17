import React, { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Layers, Play, Radio, Terminal } from "lucide-react";
import { FEATURES, type SceneId } from "../content";
import { ProductFrame } from "./ProductFrame";
import { SectionHeading } from "./SectionHeading";
import { CatalogScene } from "./scenes/CatalogScene";
import { IpcScene } from "./scenes/IpcScene";
import { VideoScene } from "./scenes/VideoScene";
import { RunnersScene } from "./scenes/RunnersScene";

const SCENES: Record<SceneId, React.ReactNode> = {
  catalog: <CatalogScene />,
  ipc: <IpcScene />,
  video: <VideoScene />,
  runners: <RunnersScene />,
};

const FEATURE_ICONS = {
  catalog: Layers,
  ipc: Radio,
  video: Play,
  runners: Terminal,
} as const;

const PANEL_LABELS: Record<SceneId, { title: string; status: string; aria: string; browser?: boolean; url?: string }> = {
  catalog: {
    title: "LunarQuest / Catalog",
    status: "Interactive",
    aria: "Interactive LunarQuest catalog demo with search, filters, selection, and session timers.",
  },
  ipc: {
    title: "LunarQuest / Direct IPC",
    status: "Interactive",
    aria: "Interactive LunarQuest Direct IPC demo. Change presets and fields, then connect or disconnect the local socket preview.",
  },
  video: {
    title: "LunarQuest / Video quest",
    status: "Playback",
    aria: "Interactive video quest demo with play, pause, mute, and away-shield controls.",
    browser: true,
    url: "discord.com/quest-home",
  },
  runners: {
    title: "LunarQuest / Runners",
    status: "Interactive",
    aria: "Interactive runner demo. Select a platform, launch a runner, copy its command, and watch process state.",
  },
};

export const ProductShowcase: React.FC = () => {
  const [activeIndex, setActiveIndex] = useState(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const reduceMotion = useReducedMotion();
  const activeFeature = FEATURES[activeIndex];
  const activePanel = useMemo(() => PANEL_LABELS[activeFeature.id], [activeFeature.id]);
  const ActiveIcon = FEATURE_ICONS[activeFeature.id];

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex = index;

    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % FEATURES.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + FEATURES.length) % FEATURES.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = FEATURES.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    setActiveIndex(nextIndex);
    requestAnimationFrame(() => tabRefs.current[nextIndex]?.focus());
  };

  return (
    <section id="interface" className="relative border-t border-white/[0.06] py-20 lg:py-28">
      <div
        aria-hidden="true"
        className="structural-grid-wide pointer-events-none absolute inset-0 opacity-25 [mask-image:linear-gradient(to_bottom,black,transparent_78%)]"
      />
      <div className="relative mx-auto max-w-[1520px] px-4 sm:px-6 lg:px-10">
        <SectionHeading index="02" eyebrow="Interface" title="Four layers. One surface." />

        <div className="mx-auto mt-10 w-full max-w-[1240px] lg:mt-14">
          <div className="flex items-end justify-between gap-4 font-mono text-[8px] uppercase tracking-[0.14em] text-zinc-500">
            <span className="flex items-center gap-2">
              <span className="pulse-dot relative h-1 w-1 rounded-full bg-white" />
              Live application surface
            </span>
            <span className="hidden text-zinc-500 sm:inline">Click controls, type, and switch tabs</span>
            <span>
              {activeFeature.index} / {String(FEATURES.length).padStart(2, "0")}
            </span>
          </div>

          <div role="tablist" aria-label="LunarQuest interface features" className="mt-3 grid grid-cols-2 border-l border-t border-white/[0.08] sm:grid-cols-4">
            {FEATURES.map((feature, index) => {
              const isActive = index === activeIndex;
              const Icon = FEATURE_ICONS[feature.id];

              return (
                <motion.button
                  key={feature.id}
                  ref={(element) => {
                    tabRefs.current[index] = element;
                  }}
                  id={`feature-tab-${feature.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`feature-panel-${feature.id}`}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => setActiveIndex(index)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  whileTap={reduceMotion ? undefined : { scale: 0.985 }}
                  transition={{ type: "spring", stiffness: 360, damping: 28 }}
                  className={`group relative min-h-[98px] overflow-hidden border-b border-r border-white/[0.08] p-4 text-left transition-colors duration-500 ${
                    isActive ? "text-white" : "text-zinc-500 hover:bg-white/[0.02] hover:text-zinc-200"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="feature-tab-surface"
                      className="absolute inset-0 bg-white/[0.045]"
                      transition={{ type: "spring", stiffness: 240, damping: 30, mass: 0.5 }}
                    />
                  )}

                  <span className="relative z-10 flex h-full flex-col justify-between">
                    <span className="flex items-start justify-between gap-4">
                      <span
                        className={`flex h-8 w-8 items-center justify-center border transition-all duration-500 ${
                          isActive
                            ? "border-white bg-white text-black"
                            : "border-white/10 bg-white/[0.02] text-zinc-500 group-hover:border-white/25 group-hover:text-zinc-200"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </span>
                      <span className="font-mono text-[8px] tracking-[0.14em] text-zinc-500">{feature.index}</span>
                    </span>

                    <span className="mt-6 flex items-end justify-between gap-3">
                      <span className="text-[13px] font-medium tracking-[-0.015em]">{feature.label}</span>
                      <span className="hidden font-mono text-[7px] uppercase tracking-[0.08em] text-zinc-500 sm:inline">
                        {feature.meta[0]}
                      </span>
                    </span>
                  </span>

                  {isActive && (
                    <motion.span
                      layoutId="feature-tab-line"
                      className="absolute inset-x-0 bottom-0 z-20 h-px bg-white"
                      transition={{ type: "spring", stiffness: 240, damping: 30, mass: 0.5 }}
                    />
                  )}
                </motion.button>
              );
            })}
          </div>

          <div className="mt-3 grid min-w-0">
            <AnimatePresence initial={false}>
              <motion.div
                key={activeFeature.id}
                id={`feature-panel-${activeFeature.id}`}
                role="tabpanel"
                aria-labelledby={`feature-tab-${activeFeature.id}`}
                className="col-start-1 row-start-1 min-w-0"
                initial={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={reduceMotion ? { opacity: 1 } : { opacity: 0 }}
                transition={{ duration: reduceMotion ? 0.01 : 0.42, ease: [0.16, 1, 0.3, 1] }}
              >
                <ProductFrame
                  ariaLabel={activePanel.aria}
                  title={activePanel.title}
                  status={activePanel.status}
                  variant={activePanel.browser ? "browser" : "app"}
                  url={activePanel.url}
                  bodyClassName="h-[440px] sm:h-[640px]"
                  interactive
                >
                  {SCENES[activeFeature.id]}
                </ProductFrame>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2 font-mono text-[8px] uppercase tracking-[0.12em] text-zinc-500">
            <span className="flex items-center gap-2">
              <ActiveIcon className="h-3 w-3" strokeWidth={1.5} />
              {activeFeature.title}
            </span>
            <span className="hidden sm:inline">{activeFeature.meta[0]}</span>
            <span className="flex items-center gap-2">
              {activeFeature.meta[1]}
              <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
