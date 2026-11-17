import React from "react";

interface CrosshairProps {
  className?: string;
  size?: number;
}

export const Crosshair: React.FC<CrosshairProps> = ({ className = "", size = 13 }) => (
  <span
    aria-hidden="true"
    className={`pointer-events-none absolute z-10 block ${className}`}
    style={{ width: size, height: size }}
  >
    <span className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-white/20" />
    <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-white/20" />
    <span className="absolute left-1/2 top-1/2 h-[3px] w-[3px] -translate-x-1/2 -translate-y-1/2 bg-white/45" />
  </span>
);
