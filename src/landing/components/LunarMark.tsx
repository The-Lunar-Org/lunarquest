import React from "react";

interface LunarMarkProps {
  size?: number;
  className?: string;
}

export const LunarMark: React.FC<LunarMarkProps> = ({ size = 28, className = "" }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    role="img"
    aria-label="LunarQuest"
    className={className}
  >
    <rect x="0.5" y="0.5" width="31" height="31" rx="6.5" stroke="currentColor" strokeOpacity="0.16" />
    <path
      d="M16 5.25 25.6 10.75v10.5L16 26.75 6.4 21.25v-10.5L16 5.25Z"
      stroke="currentColor"
      strokeOpacity="0.32"
      strokeWidth="1.1"
    />
    <path
      d="M20.34 10.12a7.45 7.45 0 1 0 0 11.76 8.3 8.3 0 0 1 0-11.76Z"
      fill="currentColor"
    />
    <path d="M22.7 7.25v3.6M20.9 9.05h3.6" stroke="currentColor" strokeOpacity="0.72" strokeWidth="1.1" />
  </svg>
);

interface WordmarkProps {
  className?: string;
}

export const Wordmark: React.FC<WordmarkProps> = ({ className = "" }) => (
  <span className={`font-sans text-[13px] font-semibold tracking-[0.16em] ${className}`}>
    LUNARQUEST
  </span>
);
