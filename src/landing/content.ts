export const RELEASE = {
  version: "1.2.1",
  macos:
    "https://github.com/The-Lunar-Org/lunarquest/releases/download/v1.2.1/LunarQuest_1.2.1_aarch64.dmg",
  windows:
    "https://github.com/The-Lunar-Org/lunarquest/releases/download/v1.2.1/lunarquest-runner.exe",
  linux:
    "https://github.com/The-Lunar-Org/lunarquest/releases/download/v1.2.1/lunarquest-runner-linux",
  darwinRunner:
    "https://github.com/The-Lunar-Org/lunarquest/releases/download/v1.2.1/lunarquest-runner-darwin",
  releasePage: "https://github.com/The-Lunar-Org/lunarquest/releases/tag/v1.2.1",
  support: "https://ko-fi.com/1tslunar",
  email: "mailto:contact.theraj01@gmail.com",
} as const;

export const NAV_ITEMS = [
  { label: "Interface", index: "01", href: "#interface" },
  { label: "System", index: "02", href: "#system" },
  { label: "Specs", index: "03", href: "#specs" },
] as const;

export type SceneId = "catalog" | "ipc" | "video" | "runners";

export interface Feature {
  id: SceneId;
  index: string;
  label: string;
  title: string;
  description: string;
  meta: [string, string];
}

export const FEATURES: Feature[] = [
  {
    id: "catalog",
    index: "01",
    label: "Catalog",
    title: "Index every detectable title.",
    description:
      "Search 25,296 entries, inspect executables, and start a session without the game.",
    meta: ["25,296 TITLES", "DISK-CACHED"],
  },
  {
    id: "ipc",
    index: "02",
    label: "Direct IPC",
    title: "Write presence to the local socket.",
    description:
      "Opcode 0 handshake. Opcode 1 SET_ACTIVITY. No account token involved.",
    meta: ["UDS / NAMED PIPE", "LOCAL ONLY"],
  },
  {
    id: "video",
    index: "03",
    label: "Video quests",
    title: "Keep the tab awake.",
    description:
      "Suppress away-pause while audio stays muted and playback remains at 1.0x.",
    meta: ["MUTED AUDIO", "1.0X PLAYBACK"],
  },
  {
    id: "runners",
    index: "04",
    label: "Runners",
    title: "Native processes, three platforms.",
    description:
      "ARM64, x86-64, and Musl binaries with the window titles Discord validates.",
    meta: ["MACOS / WINDOWS / LINUX", "NO WRAPPER"],
  },
];

export const SPECS = [
  { label: "Runtime", value: "Tauri 2 / Rust", detail: "Native host and IPC bridge" },
  { label: "Frontend", value: "React 19 / TypeScript", detail: "Typed interface layer" },
  { label: "Targets", value: "macOS arm64 · Windows x64 · Linux musl", detail: "Three compiled runner formats" },
  { label: "Catalog", value: "25,296 detectable titles", detail: "Searchable and disk-cached" },
  { label: "Transport", value: "Unix socket / Named pipe", detail: "Discord local IPC" },
  { label: "Credentials", value: "None requested", detail: "No token access by design" },
  { label: "Telemetry", value: "Opt-in only", detail: "Leaderboard requires consent" },
  { label: "Quest threshold", value: "15:00", detail: "Live progress and claim alert" },
  { label: "Release", value: "v1.2.1 / stable", detail: "Apple Silicon build" },
] as const;

export const TICKER_ITEMS = [
  "TAURI 2",
  "RUST",
  "REACT 19",
  "25,296 TITLES",
  "UNIX SOCKET / NAMED PIPE",
  "ZERO TOKEN ACCESS",
  "MACOS · WINDOWS · LINUX",
  "15:00 THRESHOLD",
  "v1.2.1",
];

export const CAMPAIGNS = [
  { name: "Delta Force", code: "DF", category: "Tactical shooter", reward: "700 Orbs" },
  { name: "Roblox", code: "RB", category: "Metaverse", reward: "700 Orbs" },
  { name: "Genshin Impact", code: "GI", category: "Action RPG", reward: "700 Orbs" },
  { name: "Space Marine 2", code: "SM", category: "Action shooter", reward: "700 Orbs" },
] as const;

export const FOOTER_GROUPS = [
  {
    title: "Product",
    links: [
      { label: "Interface", href: "#interface" },
      { label: "System", href: "#system" },
      { label: "Specification", href: "#specs" },
      { label: "Download", href: "#download" },
    ],
  },
  {
    title: "Releases",
    links: [
      { label: "macOS · .dmg", href: RELEASE.macos },
      { label: "Windows · .exe", href: RELEASE.windows },
      { label: "Linux · ELF", href: RELEASE.linux },
      { label: "All releases", href: RELEASE.releasePage },
    ],
  },
  {
    title: "Legal",
    links: [
      {
        label: "Terms of service",
        href: "https://github.com/The-Lunar-Org/lunarquest/blob/main/TERMS_OF_SERVICE.md",
      },
      {
        label: "Privacy policy",
        href: "https://github.com/The-Lunar-Org/lunarquest/blob/main/PRIVACY_POLICY.md",
      },
      {
        label: "End-user license",
        href: "https://github.com/The-Lunar-Org/lunarquest/blob/main/EULA.md",
      },
      {
        label: "Disclaimer",
        href: "https://github.com/The-Lunar-Org/lunarquest/blob/main/DISCLAIMER.md",
      },
    ],
  },
] as const;
