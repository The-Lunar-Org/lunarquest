import React from "react";

/**
 * Bespoke platform emblems - custom vector geometry, monochrome only.
 * Used for console spoofing pills, runner binary cards, and diagnostics.
 * Every icon inherits currentColor and renders at the caller's size.
 */

export const AppleIcon: React.FC<{ className?: string }> = ({ className = "h-4 w-4" }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.191-1.221-3.262-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2.002-.156-3.675 1.09-4.611 1.09zM15.53 3.83c.843-1.012 1.407-2.435 1.251-3.849-1.207.052-2.662.805-3.532 1.818-.78.896-1.455 2.338-1.273 3.714 1.338.104 2.715-.688 3.554-1.683z" />
  </svg>
);

export const WindowsIcon: React.FC<{ className?: string }> = ({ className = "h-4 w-4" }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M3.5 3.5h8v8h-8v-8Zm9 0h8v8h-8v-8Zm-9 9h8v8h-8v-8Zm9 0h8v8h-8v-8Z" />
  </svg>
);

export const LinuxIcon: React.FC<{ className?: string }> = ({ className = "h-4 w-4" }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.5" />
    <path
      d="M8 9.5l3.5 3-3.5 3"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M13.5 15.5H16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const DiscordIcon: React.FC<{ className?: string }> = ({ className = "h-4 w-4" }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.445.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.319 13.58.099 18.058a.082.082 0 0 0 .031.056 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.291.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.009c.12.099.246.198.373.293a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.226 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.06.06 0 0 0-.031-.029zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.175 1.096 2.156 2.42 0 1.333-.946 2.418-2.156 2.418z" />
  </svg>
);

export const XboxIcon: React.FC<{ className?: string }> = ({ className = "h-4 w-4" }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12 0C5.373 0 0 5.373 0 12c0 3.125 1.196 5.973 3.164 8.118.067-.09.324-.437.49-.664 1.742-2.38 3.59-4.832 6.042-7.512C8.75 10.978 7.42 9.775 6.46 8.78c-1.396-1.446-2.126-2.772-2.126-3.868 0-.498.152-.962.464-1.353C6.38 1.83 8.98 1 12 1s5.62.83 7.202 2.559c.312.39.464.855.464 1.353 0 1.096-.73 2.422-2.126 3.868-.96.995-2.29 2.198-3.236 3.162 2.452 2.68 4.3 5.132 6.042 7.512.166.227.423.574.49.664A11.95 11.95 0 0 0 24 12c0-6.627-5.373-12-12-12zm-3.28 14.614c-1.63 1.954-3.085 3.963-4.323 5.974A11.95 11.95 0 0 0 12 23.95c2.934 0 5.617-1.053 7.603-2.812-1.238-2.01-2.693-4.02-4.323-5.974-1.127 1.258-2.22 2.386-3.28 3.42-1.06-1.034-2.153-2.162-3.28-3.42z" />
  </svg>
);

export const PlayStationIcon: React.FC<{ className?: string }> = ({ className = "h-4 w-4" }) => (
  <svg viewBox="0 0 122.88 95.18" fill="currentColor" className={className} aria-hidden="true">
    <path d="M2.49 69.39c-4.61 3.07-3.07 8.9 6.75 11.67 10.13 3.38 21.18 4.3 31.93 2.46.61 0 1.23-.31 1.54-.31V72.76l-10.44 3.38c-3.99 1.23-7.98 1.54-11.97.61-3.07-.92-2.46-2.76 1.23-4.3l21.18-7.37V53.73L13.23 63.86C9.55 65.09 5.86 66.93 2.49 69.39zM73.71 23.33v29.78c12.59 6.14 22.41 0 22.41-15.96 0-16.27-5.83-23.64-22.72-29.47C64.5 4.6 55.29 1.84 46.08 0v88.73l21.49 6.45V20.57c0-3.38 0-5.83 2.46-4.91 3.38.92 3.68 4.3 3.68 7.67zM113.63 62.32c-8.9-3.07-18.42-4.3-27.63-3.38-4.91.31-9.52 1.54-13.82 3.07l-.92.31V74.3l19.96-7.37c3.99-1.23 7.98-1.54 11.97-.61 3.07.92 2.46 2.76-1.23 4.3l-30.7 11.36v11.67l42.37-15.66c3.07-1.23 5.83-2.76 8.29-5.22 3.68-3.07 2.76-7.37-6.76-10.44z" />
  </svg>
);

export const ValorantIcon: React.FC<{ className?: string }> = ({ className = "h-4 w-4" }) => (
  <svg viewBox="0 0 32 32" fill="currentColor" className={className} aria-hidden="true">
    <path d="M19.8 26.1h-7.4c-.3 0-.5-.1-.6-.3-2.5-3.2-5.1-6.3-7.6-9.5-.2-.3-.3-.4-.3-.6V6.5c0-.1 0-.2.1-.2h.1c5.2 6.5 10.4 13 15.5 19.5v.3z" />
    <path d="M27.8 16.3c-.7.9-1.5 1.8-2.2 2.8-.2.2-.4.3-.6.3h-7.1c-.1 0-.2-.1-.1-.2 2.4-3 4.7-5.9 7.1-8.9 1-1.2 2-2.5 2.9-3.7 0-.1.1-.1.2-.1h.1c0 .1 0 .1 0 .2v8.9c0 .2-.1.4-.3.6z" />
  </svg>
);

/**
 * Live signal node: a pulsing radio node used in topology and interceptor
 * diagrams. Pair with the `sig-node` CSS animation class.
 */
export const SignalNode: React.FC<{
  className?: string;
  active?: boolean;
}> = ({ className = "h-2 w-2", active = false }) => (
  <svg viewBox="0 0 8 8" className={active ? `${className} sig-node` : className} aria-hidden="true">
    <circle cx="4" cy="4" r="2.4" fill="currentColor" />
    <circle cx="4" cy="4" r="3.6" fill="none" stroke="currentColor" strokeOpacity="0.45" strokeWidth="0.8" />
  </svg>
);
