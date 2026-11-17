import React from "react";
import { Reveal } from "./Reveal";

interface SectionHeadingProps {
  index: string;
  eyebrow: string;
  title: React.ReactNode;
  description?: string;
  className?: string;
}

export const SectionHeading: React.FC<SectionHeadingProps> = ({
  index,
  eyebrow,
  title,
  description,
  className = "",
}) => (
  <Reveal className={`border-t border-white/[0.09] pt-5 ${className}`}>
    <div className="grid gap-6 md:grid-cols-12">
      <div className="flex items-center gap-2 self-start font-mono text-[9px] uppercase tracking-[0.16em] text-zinc-500 md:col-span-3">
        <span className="text-zinc-500">{index}</span>
        <span className="h-px w-4 bg-white/20" />
        <span>{eyebrow}</span>
      </div>
      <div className="md:col-span-9">
        <h2 className="max-w-4xl text-[clamp(2.15rem,4.3vw,4.6rem)] font-medium leading-[0.95] tracking-[-0.045em] text-white">
          {title}
        </h2>
        {description && (
          <p className="mt-5 max-w-2xl text-[13px] leading-7 text-zinc-500 sm:text-sm">{description}</p>
        )}
      </div>
    </div>
  </Reveal>
);
