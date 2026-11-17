import React from "react";
import { Crosshair } from "./Crosshair";

interface ProductFrameProps {
  children: React.ReactNode;
  ariaLabel: string;
  title: string;
  status?: string;
  variant?: "app" | "browser";
  url?: string;
  className?: string;
  bodyClassName?: string;
  interactive?: boolean;
}

export const ProductFrame: React.FC<ProductFrameProps> = ({
  children,
  ariaLabel,
  title,
  status = "LIVE",
  variant = "app",
  url,
  className = "",
  bodyClassName = "aspect-[16/10]",
  interactive = false,
}) => (
  <div className={`relative w-full min-w-0 max-w-full ${className}`}>
    <div className="frame-ambient relative w-full min-w-0 overflow-hidden rounded-[10px] border border-white/[0.12] bg-[#080808]">
      <div className="frame-inner-highlight flex h-10 min-w-0 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0d0d0d] px-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-[7px] w-[7px] rounded-full border border-white/20 bg-white/[0.04]" />
            <span className="h-[7px] w-[7px] rounded-full border border-white/15 bg-white/[0.02]" />
            <span className="h-[7px] w-[7px] rounded-full border border-white/10 bg-transparent" />
          </div>
          {variant === "browser" && url ? (
            <div className="hidden min-w-0 items-center gap-2 border border-white/[0.08] bg-black/40 px-3 py-1 sm:flex">
              <span className="h-1.5 w-1.5 rounded-full border border-white/30" />
              <span className="truncate font-mono text-[9px] tracking-[0.04em] text-zinc-500">{url}</span>
            </div>
          ) : (
            <span className="truncate font-mono text-[9px] uppercase tracking-[0.16em] text-zinc-500">{title}</span>
          )}
        </div>
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="hidden truncate font-mono text-[8px] uppercase tracking-[0.14em] text-zinc-500 sm:inline">
            {title}
          </span>
          <span className="flex shrink-0 items-center gap-1.5 border border-white/10 bg-white/[0.03] px-2 py-1 font-mono text-[8px] uppercase tracking-[0.12em] text-zinc-400">
            <span className="pulse-dot relative h-1 w-1 rounded-full bg-white" />
            {status}
          </span>
        </div>
      </div>

      <div
        {...(interactive
          ? { role: "region", "aria-label": ariaLabel }
          : { "aria-hidden": true })}
        className={`relative overflow-hidden bg-black ${bodyClassName}`}
      >
        {children}
        <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_60px_rgba(0,0,0,0.28)]" />
      </div>
    </div>

    {!interactive && <div role="img" aria-label={ariaLabel} className="sr-only" />}
    <Crosshair className="-left-[6px] -top-[6px]" />
    <Crosshair className="-bottom-[6px] -right-[6px]" />
  </div>
);
