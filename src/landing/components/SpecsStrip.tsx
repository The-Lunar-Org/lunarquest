import React from "react";
import { SPECS, TICKER_ITEMS } from "../content";
import { SectionHeading } from "./SectionHeading";
import { Reveal } from "./Reveal";

export const SpecsStrip: React.FC = () => (
  <section id="specs" className="relative border-t border-white/[0.06] py-20 lg:py-28">
    <div className="mx-auto max-w-[1520px] px-4 sm:px-6 lg:px-10">
      <SectionHeading
        index="03"
        eyebrow="Specification"
        title="Measured, not promised."
        description="The facts behind the interface. No dependency on a game client, a cloud account, or an undisclosed background service."
      />

      <Reveal delay={0.08} className="mt-10 overflow-hidden border-y border-white/[0.08] py-3">
        <div className="ticker-track flex w-max" aria-hidden="true">
          {[0, 1].map((group) => (
            <div key={group} className="flex shrink-0 items-center gap-8 pr-8">
              {TICKER_ITEMS.map((item) => (
                <div key={`${group}-${item}`} className="flex items-center gap-8">
                  <span className="whitespace-nowrap font-mono text-[8px] uppercase tracking-[0.16em] text-zinc-500">
                    {item}
                  </span>
                  <span className="h-1 w-1 rotate-45 border border-white/20" />
                </div>
              ))}
            </div>
          ))}
        </div>
      </Reveal>

      <Reveal delay={0.12} className="mt-12 lg:mt-16">
        <div className="flex items-center justify-between border-b border-white/[0.1] pb-2 font-mono text-[8px] uppercase tracking-[0.14em] text-zinc-500">
          <span>Spec sheet / 09 fields</span>
          <span>LunarQuest v1.2.1</span>
        </div>

        <div>
          {SPECS.map((spec, index) => (
            <div
              key={spec.label}
              className="group grid grid-cols-[24px_1fr] gap-x-4 gap-y-1 border-b border-white/[0.07] py-4 transition-colors hover:bg-white/[0.015] sm:grid-cols-[44px_190px_1fr_1fr] sm:items-baseline sm:gap-x-6 sm:py-5"
            >
              <span className="font-mono text-[8px] tracking-[0.1em] text-zinc-500 transition-colors group-hover:text-zinc-500">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-zinc-500">{spec.label}</span>
              <span className="col-start-2 text-[13px] font-medium tracking-[-0.015em] text-zinc-100 sm:col-auto sm:text-sm">
                {spec.value}
              </span>
              <span className="col-start-2 font-mono text-[8px] uppercase tracking-[0.08em] text-zinc-500 sm:col-auto">
                {spec.detail}
              </span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 font-mono text-[8px] uppercase tracking-[0.1em] text-zinc-500">
          <span>Build target / native desktop</span>
          <span>No remote runtime dependency</span>
        </div>
      </Reveal>
    </div>
  </section>
);
