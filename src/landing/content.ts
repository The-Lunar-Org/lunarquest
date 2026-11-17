export const RELEASE = {
  version: "1.3.1",
  macos:
    "https://github.com/The-Lunar-Org/lunarquest/releases/download/v1.3.1/LunarQuest_1.3.1_aarch64.dmg",
  windows:
    "https://github.com/The-Lunar-Org/lunarquest/releases/download/v1.3.1/LunarQuest_1.3.1_x64-setup.exe",
  windowsMsi:
    "https://github.com/The-Lunar-Org/lunarquest/releases/download/v1.3.1/LunarQuest_1.3.1_x64_en-US.msi",
  linux:
    "https://github.com/The-Lunar-Org/lunarquest/releases/download/v1.3.1/LunarQuest_1.3.1_amd64.deb",
  linuxRpm:
    "https://github.com/The-Lunar-Org/lunarquest/releases/download/v1.3.1/LunarQuest-1.3.1-1.x86_64.rpm",
  darwinRunner: "/downloads/lunarquest-runner-darwin",
  releasePage: "https://github.com/The-Lunar-Org/lunarquest/releases",
  support: "https://ko-fi.com/1tslunar",
  email: "mailto:contact.theraj01@gmail.com",
} as const;

export const LEADERBOARD_URL = "https://lunarquest-leaderboard.pages.dev";
export const MAIN_SITE_URL = "https://lunarquest.pages.dev";
export const LEGAL_URL = "/legal/";

export const PLATFORMS = {
  macos: {
    label: "macOS",
    detail: "Apple Silicon",
    format: "DMG installer",
    href: RELEASE.macos,
    fileName: `LunarQuest_${RELEASE.version}_aarch64.dmg`,
  },
  windows: {
    label: "Windows",
    detail: "x86-64",
    format: "Setup installer",
    href: RELEASE.windows,
    fileName: `LunarQuest_${RELEASE.version}_x64-setup.exe`,
  },
  linux: {
    label: "Linux",
    detail: "x86-64",
    format: "DEB installer",
    href: RELEASE.linux,
    fileName: `LunarQuest_${RELEASE.version}_amd64.deb`,
  },
} as const;

export type PlatformKey = keyof typeof PLATFORMS;

export const NAV_ITEMS = [
  { label: "Community", index: "01", href: "#community" },
  { label: "Interface", index: "02", href: "#interface" },
  { label: "System", index: "03", href: "#system" },
  { label: "FAQ", index: "04", href: "#faq" },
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
  { label: "Targets", value: "macOS arm64 · Windows x64 · Linux x64" },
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
  "v1.3.1",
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
      { label: "FAQ", href: "#faq" },
      { label: "Specification", href: "#specs" },
      { label: "Download", href: "#download" },
      { label: "Leaderboard", href: LEADERBOARD_URL },
    ],
  },
  {
    title: "Releases",
    links: [
      { label: "macOS · .dmg", href: RELEASE.macos },
      { label: "Windows · .exe", href: RELEASE.windows },
      { label: "Linux · .deb", href: RELEASE.linux },
      { label: "All releases", href: RELEASE.releasePage },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Legal center", href: LEGAL_URL },
      { label: "Terms of service", href: "/legal/terms/" },
      { label: "Privacy policy", href: "/legal/privacy/" },
      { label: "End-user license", href: "/legal/eula/" },
      { label: "Disclaimer", href: "/legal/disclaimer/" },
      { label: "Data charter", href: "/legal/data/" },
    ],
  },
] as const;
