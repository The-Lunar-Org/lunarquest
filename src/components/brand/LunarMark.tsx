import React from "react";

interface LunarMarkProps {
  size?: number;
  className?: string;
}

/**
 * Official LunarQuest square emblem: sharp geometric square frame with
 * signature waxing crescent, play chevron, and celestial guiding star.
 */
export const LunarMark: React.FC<LunarMarkProps> = ({ size = 24, className = "" }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 1024 1024"
    fill="none"
    role="img"
    aria-label="LunarQuest"
    className={className}
  >
    <rect width="1024" height="1024" rx="200" fill="#000000" />
    <rect
      x="12"
      y="12"
      width="1000"
      height="1000"
      rx="190"
      stroke="#FFFFFF"
      strokeOpacity="0.18"
      strokeWidth="24"
    />
    <g transform="translate(172 172) scale(6.8)">
      <path d="M 46 14 A 36 36 0 1 0 46 86 A 38 42 0 0 1 46 14 Z" fill="#FFFFFF" />
      <path d="M 54 34 L 78 50 L 54 66 L 61 50 Z" fill="#000000" fillOpacity="0.88" />
      <path
        d="M 76 20 C 76 24 74 26 70 26 C 74 26 76 28 76 32 C 76 28 78 26 82 26 C 78 26 76 24 76 20 Z"
        fill="#FFFFFF"
      />
    </g>
  </svg>
);

interface WordmarkProps {
  className?: string;
}

export const Wordmark: React.FC<WordmarkProps> = ({ className = "" }) => (
  <span className={`font-sans text-[13px] font-semibold tracking-[0.02em] ${className}`}>
    LunarQuest
  </span>
);
