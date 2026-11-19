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
    aria-hidden="true"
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

export const Wordmark: React.FC<{ className?: string }> = ({ className = "" }) => (
  <span className={`lq-wordmark ${className}`}>LUNARQUEST</span>
);

export const GitHubMark: React.FC<{ className?: string }> = ({ className = "" }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M12 .5C5.73.5.5 5.73.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56v-2.17c-3.2.7-3.87-1.54-3.87-1.54-.53-1.34-1.29-1.7-1.29-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.43-2.69 5.41-5.25 5.69.41.35.78 1.05.78 2.12v3.14c0 .31.21.68.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.73 18.27.5 12 .5Z" />
  </svg>
);
