/**
 * Single source of truth for the app version on the web landing.
 * Kept separate from `changelog.ts` so the 125 KB release history is not
 * pulled into the landing bundle just to read a version string.
 */
export const CURRENT_VERSION = "2.1.3";
