import React, { useId } from "react";

interface LunarLogoProps {
  size?: number;
  className?: string;
  glow?: boolean;
  showWordmark?: boolean;
}

/**
 * Clean, minimal, geometric LunarQuest emblem created directly in pure vector code.
 *
 * Features an elegant minimalist lunar crescent seamlessly integrated with
 * an inner quest compass / play icon and a crisp celestial guiding star.
 * Uses React.useId() for 100% collision-free SVG gradient definitions.
 */
export const LunarLogo: React.FC<LunarLogoProps> = ({
  size = 32,
  className = "",
  glow = true,
  showWordmark = false,
}) => {
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const crescentGradId = `lunar-crescent-${safeId}`;
  const chevronGradId = `quest-chevron-${safeId}`;
  const glowFilterId = `lunar-glow-${safeId}`;

  const iconElement = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 transition-all duration-300 ${
        glow ? "drop-shadow-[0_0_12px_rgba(56,189,248,0.35)]" : ""
      } ${className}`}
      aria-label="LunarQuest Logo"
    >
      <defs>
        {/* Subtle luminous drop glow */}
        <filter id={glowFilterId} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>

        {/* Crescent Moon: Silky gradient from pure starlight to sky & violet */}
        <linearGradient id={crescentGradId} x1="10%" y1="10%" x2="90%" y2="90%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="45%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#818cf8" />
        </linearGradient>

        {/* Quest Chevron: Forward directional energy gradient */}
        <linearGradient id={chevronGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="60%" stopColor="#6366f1" />
          <stop offset="100%" stopColor="#a855f7" />
        </linearGradient>
      </defs>

      {/* Elegant Minimalist Lunar Crescent */}
      <path
        d="M 46 14 A 36 36 0 1 0 46 86 A 38 42 0 0 1 46 14 Z"
        fill={`url(#${crescentGradId})`}
      />

      {/* Minimalist Quest Compass / Play Chevron */}
      <path
        d="M 54 34 L 78 50 L 54 66 L 61 50 Z"
        fill={`url(#${chevronGradId})`}
      />

      {/* Celestial 4-Pointed Guiding Star */}
      <path
        d="M 76 20 C 76 24 74 26 70 26 C 74 26 76 28 76 32 C 76 28 78 26 82 26 C 78 26 76 24 76 20 Z"
        fill="#f8fafc"
        opacity="0.95"
      />
    </svg>
  );

  if (!showWordmark) {
    return iconElement;
  }

  return (
    <div className="flex items-center space-x-2.5">
      {iconElement}
      <div className="flex flex-col">
        <span className="text-sm font-semibold tracking-tight text-white font-sans">
          Lunar<span className="text-sky-400">Quest</span>
        </span>
        <span className="text-[10px] text-zinc-400 font-mono tracking-wider">
          COMPANION
        </span>
      </div>
    </div>
  );
};
