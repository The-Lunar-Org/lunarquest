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
    viewBox="0 0 32 32"
    fill="none"
    role="img"
    aria-label="LunarQuest"
    className={className}
  >
    <path
      d="M16 3.75 26.25 9.375v13.25L16 28.25 5.75 22.625V9.375L16 3.75Z"
      stroke="currentColor"
      strokeOpacity="0.28"
      strokeWidth="1"
      strokeLinejoin="round"
    />
    <path
      d="M16 6.6 23.4 10.8v10.4L16 25.4 8.6 21.2V10.8L16 6.6Z"
      stroke="currentColor"
      strokeOpacity="0.14"
      strokeWidth="0.75"
      strokeLinejoin="round"
    />
    <path
      d="M19.9 9.55a8.2 8.2 0 1 0 0 12.9 9.1 9.1 0 0 1 0-12.9Z"
      fill="currentColor"
    />
    <path
      d="M23.4 7.1v4.4M21.2 9.3h4.4"
      stroke="currentColor"
      strokeOpacity="0.85"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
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
