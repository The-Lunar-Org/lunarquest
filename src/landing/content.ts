export const RELEASE = {
  version: "1.3.0",
  macos:
    "https://github.com/The-Lunar-Org/lunarquest/releases/download/v1.3.0/LunarQuest_1.3.0_aarch64.dmg",
  windows:
    "https://github.com/The-Lunar-Org/lunarquest/releases/download/v1.3.0/lunarquest-runner.exe",
  linux:
    "https://github.com/The-Lunar-Org/lunarquest/releases/download/v1.3.0/lunarquest-runner-linux",
  darwinRunner:
    "https://github.com/The-Lunar-Org/lunarquest/releases/download/v1.3.0/lunarquest-runner-darwin",
  releasePage: "https://github.com/The-Lunar-Org/lunarquest/releases/tag/v1.3.0",
  support: "https://ko-fi.com/1tslunar",
  email: "mailto:contact.theraj01@gmail.com",
} as const;

export const LEADERBOARD_URL = "https://lunarquest-leaderboard.pages.dev";
export const MAIN_SITE_URL = "https://lunarquest.pages.dev";

export const NAV_ITEMS = [
  { label: "Community", index: "01", href: "#community" },
  { label: "Interface", index: "02", href: "#interface" },
  { label: "System", index: "03", href: "#system" },
] as const;

export type SceneId = "catalog" | "ipc" | "video" | "runners";

export interface Feature {
  id: SceneId;
  index: string;
  label: string;
  title: string;
  meta: [string, string];
}

export const FEATURES: Feature[] = [
  {
    id: "catalog",
    index: "01",
    label: "Catalog",
    title: "Index every detectable title.",
    meta: ["25,296 TITLES", "DISK-CACHED"],
  },
  {
    id: "ipc",
    index: "02",
    label: "Direct IPC",
    title: "Write presence to the local socket.",
    meta: ["UDS / NAMED PIPE", "LOCAL ONLY"],
  },
  {
    id: "video",
    index: "03",
    label: "Video quests",
    title: "Keep the tab awake.",
    meta: ["MUTED AUDIO", "1.0X PLAYBACK"],
  },
  {
    id: "runners",
    index: "04",
    label: "Runners",
    title: "Native processes, three platforms.",
    meta: ["MACOS / WINDOWS / LINUX", "NO WRAPPER"],
  },
];

export const SPECS = [
  { label: "Runtime", value: "Tauri 2 / Rust" },
  { label: "Targets", value: "macOS arm64 · Windows x64 · Linux musl" },
  { label: "Catalog", value: "25,296 detectable titles" },
  { label: "Transport", value: "Unix socket / Named pipe" },
  { label: "Credentials", value: "None requested" },
  { label: "Telemetry", value: "Opt-in only" },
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
  "v1.3.0",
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
