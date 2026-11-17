import React, { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { FEATURES, type SceneId } from "../content";
import { ProductFrame } from "./ProductFrame";
import { SectionHeading } from "./SectionHeading";
import { Reveal } from "./Reveal";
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

const PANEL_LABELS: Record<SceneId, { title: string; status: string; aria: string; browser?: boolean; url?: string }> = {
  catalog: {
    title: "LunarQuest / Catalog",
    status: "Local",
    aria: "LunarQuest catalog screen with live campaigns, search, and executable metadata.",
  },
  ipc: {
    title: "LunarQuest / Direct IPC",
    status: "Connected",
    aria: "LunarQuest Direct IPC screen showing activity fields, socket path, and opcode handshake.",
  },
  video: {
    title: "LunarQuest / Video quest",
    status: "Muted",
    aria: "Browser video quest screen with away-shield active, muted audio, and 1.0x playback.",
    browser: true,
    url: "discord.com/quest-home",
  },
  runners: {
    title: "LunarQuest / Runners",
    status: "Verified",
    aria: "LunarQuest runner screen listing macOS, Windows, and Linux binary formats and process detection path.",
  },
};

export const ProductShowcase: React.FC = () => {
  const [activeIndex, setActiveIndex] = useState(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const reduceMotion = useReducedMotion();
  const activeFeature = FEATURES[activeIndex];
  const activePanel = useMemo(() => PANEL_LABELS[activeFeature.id], [activeFeature.id]);

  const selectTab = (index: number) => {
    setActiveIndex(index);
  };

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
    selectTab(nextIndex);
    requestAnimationFrame(() => tabRefs.current[nextIndex]?.focus());
  };

  return (
    <section id="interface" className="relative border-t border-white/[0.06] py-20 lg:py-28">
      <div
        aria-hidden="true"
        className="structural-grid-wide pointer-events-none absolute inset-0 opacity-35 [mask-image:linear-gradient(to_bottom,black,transparent_84%)]"
      />
      <div className="relative mx-auto max-w-[1520px] px-4 sm:px-6 lg:px-10">
        <SectionHeading
          index="01"
          eyebrow="Interface"
          title="One app. Four transport layers."
          description="The desktop surface is not a mockup. These views reproduce the real navigation, data, and states of LunarQuest 1.2.1."
        />

        <div className="mt-12 grid gap-7 lg:mt-16 lg:grid-cols-[340px_minmax(0,1fr)] lg:gap-10 xl:gap-14">
          <Reveal delay={0.08} className="min-w-0">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-2.5 font-mono text-[8px] uppercase tracking-[0.14em] text-zinc-500">
              <span>Feature selector</span>
              <span>
                {String(activeIndex + 1).padStart(2, "0")} / {String(FEATURES.length).padStart(2, "0")}
              </span>
            </div>

            <div
              role="tablist"
              aria-label="LunarQuest interface features"
              aria-orientation="vertical"
              className="scene-scroll flex w-full min-w-0 max-w-full overflow-x-auto lg:mt-1 lg:block lg:overflow-visible"
            >
              {FEATURES.map((feature, index) => {
                const isActive = index === activeIndex;
                return (
                  <button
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
                    onClick={() => selectTab(index)}
                    onKeyDown={(event) => handleTabKeyDown(event, index)}
                    className={`group relative flex min-h-[84px] w-[205px] shrink-0 flex-col justify-between border-b border-white/[0.08] px-3 py-3 text-left transition-colors duration-300 lg:w-full lg:border-b-0 lg:border-t lg:px-4 lg:py-4 ${
                      isActive
                        ? "bg-white/[0.035] text-white"
                        : "text-zinc-500 hover:bg-white/[0.018] hover:text-zinc-200"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="feature-active-indicator"
                        className="absolute inset-x-0 bottom-0 h-px bg-white lg:inset-x-auto lg:inset-y-0 lg:left-0 lg:h-auto lg:w-px"
                        transition={{ duration: reduceMotion ? 0.01 : 0.45, ease: [0.16, 1, 0.3, 1] }}
                      />
                    )}

                    <div className="flex w-full items-start justify-between gap-4">
                      <div>
                        <span className="font-mono text-[8px] tracking-[0.14em] text-zinc-500">
                          {feature.index}
                        </span>
                        <span className="mt-2 block text-[13px] font-medium tracking-[-0.015em]">
                          {feature.label}
                        </span>
                      </div>
                      <ArrowUpRight
                        className={`h-3.5 w-3.5 transition-transform duration-300 ${
                          isActive ? "translate-y-0 text-white" : "translate-y-1 text-zinc-500 group-hover:text-zinc-400"
                        }`}
                        strokeWidth={1.5}
                      />
                    </div>

                    <p className="mt-4 hidden text-[11px] leading-5 text-zinc-500 lg:block">{feature.description}</p>

                    <div className="mt-4 hidden items-center gap-2 font-mono text-[7px] uppercase tracking-[0.1em] text-zinc-500 lg:flex">
                      <span>{feature.meta[0]}</span>
                      <span className="text-zinc-500">/</span>
                      <span>{feature.meta[1]}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 min-w-0 border-l border-white/20 pl-3 lg:hidden">
              <p className="max-w-md text-[12px] leading-6 text-zinc-400">{activeFeature.description}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[7px] uppercase tracking-[0.1em] text-zinc-500">
                <span>{activeFeature.meta[0]}</span>
                <span className="text-zinc-500">/</span>
                <span>{activeFeature.meta[1]}</span>
              </div>
            </div>

            <div className="mt-8 hidden border border-white/[0.07] bg-white/[0.012] p-3 lg:block">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-white" />
                <p className="font-mono text-[8px] leading-5 text-zinc-500">
                  SOURCE-ACCURATE VIEW
                  <br />
                  Rendered in React, not a bitmap.
                </p>
              </div>
            </div>
          </Reveal>

          <Reveal delay={0.14} className="min-w-0">
            <div className="mb-3 flex items-end justify-between gap-4 font-mono text-[8px] uppercase tracking-[0.14em] text-zinc-500">
              <div className="flex items-center gap-2">
                <span className="text-zinc-400">{activeFeature.index}</span>
                <span className="text-zinc-500">/</span>
                <span>{activeFeature.label}</span>
              </div>
              <span className="hidden sm:inline">{activePanel.title}</span>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeFeature.id}
                id={`feature-panel-${activeFeature.id}`}
                role="tabpanel"
                aria-labelledby={`feature-tab-${activeFeature.id}`}
                initial={{ opacity: reduceMotion ? 1 : 0, scale: reduceMotion ? 1 : 0.985 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: reduceMotion ? 1 : 0, scale: reduceMotion ? 1 : 0.992 }}
                transition={{
                  duration: reduceMotion ? 0.01 : 0.44,
                  ease: [0.16, 1, 0.3, 1],
                }}
              >
                <ProductFrame
                  ariaLabel={activePanel.aria}
                  title={activePanel.title}
                  status={activePanel.status}
                  variant={activePanel.browser ? "browser" : "app"}
                  url={activePanel.url}
                  bodyClassName="h-[320px] sm:h-auto sm:aspect-[16/10]"
                >
                  {SCENES[activeFeature.id]}
                </ProductFrame>
              </motion.div>
            </AnimatePresence>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2 font-mono text-[8px] uppercase tracking-[0.12em] text-zinc-500">
              <span>Interaction / tab or arrow keys</span>
              <span className="hidden sm:inline">{activeFeature.meta[0]}</span>
              <span>{activeFeature.meta[1]}</span>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
};
