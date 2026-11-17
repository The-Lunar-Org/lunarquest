import React, { useState } from "react";
import { ArrowUpRight, Download, Laptop, Monitor, Terminal } from "lucide-react";
import { PLATFORMS, RELEASE, type PlatformKey } from "../content";
import { MagneticLink } from "./MagneticLink";
import { Reveal } from "./Reveal";
import { Crosshair } from "./Crosshair";
import { useDetectedPlatform } from "../lib/platform";

const PLATFORM_KEYS: PlatformKey[] = ["macos", "windows", "linux"];
const PLATFORM_ICONS = {
  macos: Laptop,
  windows: Monitor,
  linux: Terminal,
} as const;

export const ClosingCTA: React.FC = () => {
  const detected = useDetectedPlatform();
  const detectedKey = detected === "unknown" ? null : detected;
  const [selected, setSelected] = useState<PlatformKey | null>(null);
  const activeKey = selected ?? detectedKey ?? "macos";
  const active = PLATFORMS[activeKey];
  const ActiveIcon = PLATFORM_ICONS[activeKey];
  const isDetected = detectedKey === activeKey;

  return (
    <section id="download" className="relative overflow-hidden border-t border-white/[0.08] bg-[#050505]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_58%_70%_at_18%_48%,rgba(255,255,255,0.06),transparent_68%)]"
      />
      <div
        aria-hidden="true"
        className="structural-grid pointer-events-none absolute inset-0 opacity-35 [mask-image:linear-gradient(to_right,black,transparent_82%)]"
      />
      <div className="relative mx-auto max-w-[1520px] px-4 py-20 sm:px-6 lg:px-10 lg:py-28">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-10">
          <Reveal className="lg:col-span-8">
            <div className="flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.16em] text-zinc-500">
              <span>06</span>
              <span className="h-px w-4 bg-white/20" />
              <span>Download</span>
            </div>
            <h2 className="mt-7 max-w-4xl text-[clamp(3rem,6.7vw,7rem)] font-medium leading-[0.88] tracking-[-0.05em] text-white">
              Fifteen minutes.
              <br />
              <span className="text-[#8f8f8f]">Zero tokens.</span>
            </h2>
            <p className="mt-6 max-w-lg text-[13px] leading-7 text-zinc-500">
              The installer adapts to this device. Choose another target if the detection is wrong.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[8px] uppercase tracking-[0.12em] text-zinc-500">
              <span>{active.detail}</span>
              <span className="text-zinc-500">/</span>
              <span>{active.format}</span>
              <span className="text-zinc-500">/</span>
              <span>v{RELEASE.version}</span>
            </div>
            <div className="mt-7 flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.12em] text-zinc-500">
              <span className="pulse-dot relative h-1.5 w-1.5 rounded-full bg-white" />
              {detectedKey
                ? `Detected ${detectedKey === "macos" ? "macOS" : detectedKey === "windows" ? "Windows" : "Linux"} locally`
                : "Platform not detected"}
            </div>
          </Reveal>

          <Reveal delay={0.1} className="lg:col-span-4 lg:border-l lg:border-white/[0.09] lg:pl-8">
            <div className="relative border border-white/[0.12] bg-black p-4 sm:p-5">
              <Crosshair className="-left-[6px] -top-[6px]" />
              <Crosshair className="-bottom-[6px] -right-[6px]" />
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3 font-mono text-[8px] uppercase tracking-[0.12em] text-zinc-500">
                <span>Install target</span>
                <span className={isDetected ? "text-white" : ""}>{isDetected ? "Detected" : "Selected"}</span>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-px border border-white/[0.08] bg-white/[0.08]" role="group" aria-label="Choose download platform">
                {PLATFORM_KEYS.map((key) => {
                  const Icon = PLATFORM_ICONS[key];
                  const isActive = key === activeKey;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelected(key)}
                      aria-pressed={isActive}
                      className={`flex min-h-12 flex-col items-center justify-center gap-1.5 bg-black px-1.5 py-2 font-mono text-[7px] uppercase tracking-[0.08em] transition-colors ${
                        isActive ? "bg-white text-black" : "text-zinc-500 hover:bg-white/[0.04] hover:text-white"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" strokeWidth={1.5} />
                      {PLATFORMS[key].label}
                    </button>
                  );
                })}
              </div>

              <div className="py-5">
                <MagneticLink
                  href={active.href}
                  external
                  ariaLabel={`Download LunarQuest for ${active.label}`}
                  className="w-full"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Download for {active.label}
                </MagneticLink>
                <div className="mt-3 text-center font-mono text-[8px] uppercase tracking-[0.1em] text-zinc-500">
                  {active.fileName}
                </div>
              </div>

              <div className="border-t border-white/[0.08]">
                <div className="flex min-h-11 items-center justify-between py-2.5 font-mono text-[8px] uppercase tracking-[0.1em] text-zinc-500">
                  <span className="flex items-center gap-2 text-zinc-300">
                    <ActiveIcon className="h-3.5 w-3.5" strokeWidth={1.5} />
                    {active.format}
                  </span>
                  <span>{active.detail}</span>
                </div>
                <a
                  href={RELEASE.releasePage}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex min-h-11 items-center justify-between border-t border-white/[0.06] py-2.5 font-mono text-[8px] uppercase tracking-[0.1em] text-zinc-500 transition-colors hover:text-white"
                >
                  All release artifacts
                  <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
                </a>
              </div>

              <div className="mt-4 flex items-start gap-2 border-t border-white/[0.06] pt-3 font-mono text-[7px] leading-4 text-zinc-500">
                <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-zinc-500" />
                Detection stays in this browser. Nothing is transmitted.
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
};
