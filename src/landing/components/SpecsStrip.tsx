import React from "react";
import { SPECS, TICKER_ITEMS } from "../content";
import { SectionHeading } from "./SectionHeading";
import { Reveal } from "./Reveal";
import { Crosshair } from "./Crosshair";

export const SpecsStrip: React.FC = () => (
  <section id="specs" className="relative border-t border-white/[0.06] py-20 lg:py-28">
    <div className="mx-auto max-w-[1520px] px-4 sm:px-6 lg:px-10">
      <SectionHeading index="05" eyebrow="Specification" title="Measured, not promised." />

      <Reveal delay={0.06} className="mt-10 overflow-hidden border-y border-white/[0.08] py-3">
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

      <Reveal delay={0.1} className="mt-10 grid grid-cols-1 border-l border-t border-white/[0.08] sm:grid-cols-2 lg:grid-cols-3">
        {SPECS.map((spec, index) => (
          <div
            key={spec.label}
            className="group relative flex min-h-[138px] flex-col justify-between border-b border-r border-white/[0.08] p-5 transition-colors hover:bg-white/[0.02]"
          >
            <Crosshair className="-left-[5px] -top-[5px] opacity-0 transition-opacity group-hover:opacity-100" size={10} />
            <div className="flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.13em] text-zinc-500">
              <span>{spec.label}</span>
              <span>{String(index + 1).padStart(2, "0")}</span>
            </div>
            <div className="mt-8 text-[clamp(1rem,1.7vw,1.4rem)] font-medium leading-tight tracking-[-0.03em] text-white">
              {spec.value}
            </div>
          </div>
        ))}
      </Reveal>
    </div>
  </section>
);
