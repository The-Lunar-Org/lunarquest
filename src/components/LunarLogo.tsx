import React from "react";

interface LunarLogoProps {
  size?: number;
  className?: string;
  glow?: boolean;
}

/**
 * Clean, minimal, geometric LunarQuest emblem created directly in vector code.
 * Features an elegant minimalist lunar crescent seamlessly unified with an inner quest chevron.
 */
export const LunarLogo: React.FC<LunarLogoProps> = ({
  size = 32,
  className = "",
  glow = true,
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${glow ? "drop-shadow-[0_0_12px_rgba(56,189,248,0.35)]" : ""} ${className}`}
    >
      <defs>
        <linearGradient id="lunarMinimalGrad" x1="15%" y1="15%" x2="85%" y2="85%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="50%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#818cf8" />
        </linearGradient>
        <linearGradient id="chevronGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#c084fc" />
        </linearGradient>
      </defs>

      {/* Elegant Minimalist Lunar Crescent */}
      <path
        d="M 52 10 
           C 28 10 12 28 12 50 
           C 12 72 28 90 52 90 
           C 62 90 71 86 78 80 
           C 54 78 38 66 38 50 
           C 38 34 54 22 78 20 
           C 71 14 62 10 52 10 Z"
        fill="url(#lunarMinimalGrad)"
      />

      {/* Minimalist Quest Nexus Chevron */}
      <path
        d="M 55 35 
           L 75 50 
           L 55 65 
           L 62 50 Z"
        fill="url(#chevronGrad)"
      />

      {/* Delicate Guiding Star */}
      <circle cx="82" cy="30" r="3" fill="#ffffff" opacity="0.9" />
    </svg>
  );
};
