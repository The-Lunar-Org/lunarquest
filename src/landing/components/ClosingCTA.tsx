import React from "react";
import { ArrowUpRight, Download } from "lucide-react";
import { RELEASE } from "../content";
import { MagneticLink } from "./MagneticLink";
import { Reveal } from "./Reveal";
import { Crosshair } from "./Crosshair";

const DOWNLOADS = [
  { label: "Windows", detail: "x86-64 runner", href: RELEASE.windows },
  { label: "Linux", detail: "static ELF", href: RELEASE.linux },
  { label: "macOS CLI", detail: "darwin runner", href: RELEASE.darwinRunner },
];

export const ClosingCTA: React.FC = () => (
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
            <span className="text-zinc-500">04</span>
            <span className="h-px w-4 bg-white/20" />
            <span>Download</span>
          </div>
          <h2 className="mt-7 max-w-4xl text-[clamp(3rem,6.7vw,7rem)] font-medium leading-[0.88] tracking-[-0.05em] text-white">
            Fifteen minutes.
            <br />
            <span className="text-[#8f8f8f]">Zero tokens.</span>
          </h2>
          <p className="mt-6 max-w-lg text-[13px] leading-7 text-zinc-500">
            Install the native app, keep the Discord desktop client open, and let the local runner handle the
            process table.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[8px] uppercase tracking-[0.12em] text-zinc-500">
            <span>macOS 11+</span>
            <span className="text-zinc-500">/</span>
            <span>Apple Silicon</span>
            <span className="text-zinc-500">/</span>
            <span>8.5 MB</span>
            <span className="text-zinc-500">/</span>
            <span>v{RELEASE.version}</span>
          </div>
        </Reveal>

        <Reveal delay={0.1} className="lg:col-span-4 lg:border-l lg:border-white/[0.09] lg:pl-8">
          <div className="relative border border-white/[0.12] bg-black p-4 sm:p-5">
            <Crosshair className="-left-[6px] -top-[6px]" />
            <Crosshair className="-bottom-[6px] -right-[6px]" />
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3 font-mono text-[8px] uppercase tracking-[0.12em] text-zinc-500">
              <span>Primary installer</span>
              <span>DMG</span>
            </div>

            <div className="py-6">
              <MagneticLink
                href={RELEASE.macos}
                external
                ariaLabel="Download LunarQuest 1.2.1 for macOS"
                className="w-full"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                Download for macOS
              </MagneticLink>
              <div className="mt-3 text-center font-mono text-[8px] uppercase tracking-[0.12em] text-zinc-500">
                LunarQuest_{RELEASE.version}_aarch64.dmg
              </div>
            </div>

            <div className="border-t border-white/[0.08]">
              {DOWNLOADS.map((download) => (
                <a
                  key={download.label}
                  href={download.href}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex min-h-11 items-center justify-between border-b border-white/[0.06] py-2.5 font-mono text-[8px] uppercase tracking-[0.1em] text-zinc-500 transition-colors last:border-b-0 hover:text-white"
                >
                  <span>{download.label}</span>
                  <span className="flex items-center gap-2 text-zinc-500 group-hover:text-zinc-400">
                    {download.detail}
                    <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
                  </span>
                </a>
              ))}
            </div>

            <div className="mt-4 flex items-start gap-2 border-t border-white/[0.06] pt-3 font-mono text-[7px] leading-4 text-zinc-500">
              <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-zinc-500" />
              Discord desktop must be running for IPC presence.
            </div>
          </div>
        </Reveal>
      </div>
    </div>
  </section>
);
