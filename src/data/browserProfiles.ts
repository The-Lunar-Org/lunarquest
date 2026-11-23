import type { GameEntry } from "../types";

/**
 * Browser presence profiles.
 *
 * Discord periodically runs "use <browser> for N minutes" quests. Browsers are not in the
 * detectable *game* registry, so they never appear in the catalog through the normal feed.
 * These entries create a process-presence session only: the native runner presents the browser's
 * executable name, and the app never opens a Discord IPC activity for them (`processOnly`).
 *
 * Browser quests can be telemetry-verified by Discord. If the quest requires real browsing, a
 * process-presence session will not complete it. The category text says so explicitly.
 */

function browserIcon(label: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<rect width="64" height="64" rx="14" fill="#0C0C10"/>` +
    `<rect x="1" y="1" width="62" height="62" rx="13" fill="none" stroke="#2A2A2E"/>` +
    `<text x="32" y="41" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" ` +
    `font-size="17" font-weight="600" fill="#FAFAFA">${label}</text>` +
    `</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const BROWSER_PRESENCE_PROFILES: GameEntry[] = [
  {
    id: "browser-firefox",
    name: "Firefox",
    category: "Browser / Mozilla · process presence",
    questDurationMinutes: 15,
    isPopular: false,
    isLiveQuest: false,
    processOnly: true,
    iconUrl: browserIcon("FF"),
    executables: [
      { name: "firefox", os: "darwin", is_launcher: false },
      { name: "firefox.exe", os: "win32", is_launcher: false },
      { name: "firefox", os: "linux", is_launcher: false },
    ],
  },
  {
    id: "browser-chrome",
    name: "Google Chrome",
    category: "Browser / Google · process presence",
    questDurationMinutes: 15,
    isPopular: false,
    isLiveQuest: false,
    processOnly: true,
    iconUrl: browserIcon("GC"),
    executables: [
      { name: "Google Chrome", os: "darwin", is_launcher: false },
      { name: "chrome.exe", os: "win32", is_launcher: false },
      { name: "google-chrome", os: "linux", is_launcher: false },
    ],
  },
  {
    id: "browser-edge",
    name: "Microsoft Edge",
    category: "Browser / Microsoft · process presence",
    questDurationMinutes: 15,
    isPopular: false,
    isLiveQuest: false,
    processOnly: true,
    iconUrl: browserIcon("ED"),
    executables: [
      { name: "Microsoft Edge", os: "darwin", is_launcher: false },
      { name: "msedge.exe", os: "win32", is_launcher: false },
      { name: "microsoft-edge", os: "linux", is_launcher: false },
    ],
  },
  {
    id: "browser-brave",
    name: "Brave",
    category: "Browser / Brave · process presence",
    questDurationMinutes: 15,
    isPopular: false,
    isLiveQuest: false,
    processOnly: true,
    iconUrl: browserIcon("BR"),
    executables: [
      { name: "Brave Browser", os: "darwin", is_launcher: false },
      { name: "brave.exe", os: "win32", is_launcher: false },
      { name: "brave-browser", os: "linux", is_launcher: false },
    ],
  },
];
