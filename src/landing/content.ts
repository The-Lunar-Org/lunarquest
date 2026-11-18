import { CURRENT_VERSION } from "../data/changelog";

export const APP_VERSION = CURRENT_VERSION;
export const INSTALLER_VERSION = CURRENT_VERSION;
/**
 * Base URL for hosted release artifacts. Point this at your CDN/release host if installers live
 * somewhere other than `/downloads`. Never point it at a private GitHub releases URL.
 */
export const RELEASE_BASE_URL = "/releases";

export const RELEASE = {
  appVersion: APP_VERSION,
  installerVersion: INSTALLER_VERSION,
  macos: `${RELEASE_BASE_URL}/LunarQuest_${INSTALLER_VERSION}_aarch64.dmg`,
  windows: `${RELEASE_BASE_URL}/LunarQuest_${INSTALLER_VERSION}_x64-setup.exe`,
  windowsMsi: `${RELEASE_BASE_URL}/LunarQuest_${INSTALLER_VERSION}_x64_en-US.msi`,
  linux: `${RELEASE_BASE_URL}/LunarQuest_${INSTALLER_VERSION}_amd64.deb`,
  linuxRpm: `${RELEASE_BASE_URL}/LunarQuest-${INSTALLER_VERSION}-1.x86_64.rpm`,
  releasePage: "/downloads/",
  support: "https://ko-fi.com/1tslunar",
  email: "mailto:contact.theraj01@gmail.com",
} as const;

export const LEADERBOARD_URL = "https://lunarquest-leaderboard.pages.dev";
export const MAIN_SITE_URL = "https://lunarquest.pages.dev";
export const LEGAL_URL = "/legal/";

export type PlatformKey = "macos" | "windows" | "linux";

export const PLATFORMS = {
  macos: {
    label: "macOS",
    detail: "Apple Silicon & Intel",
    format: "DMG installer",
    href: RELEASE.macos,
    fileName: `LunarQuest_${INSTALLER_VERSION}_aarch64.dmg`,
  },
  windows: {
    label: "Windows",
    detail: "Windows 10 / 11 x64",
    format: "Setup EXE",
    href: RELEASE.windows,
    fileName: `LunarQuest_${INSTALLER_VERSION}_x64-setup.exe`,
  },
  linux: {
    label: "Linux",
    detail: "Debian / Ubuntu / Fedora",
    format: "DEB / RPM",
    href: RELEASE.linux,
    fileName: `LunarQuest_${INSTALLER_VERSION}_amd64.deb`,
  },
} as const;

export const PLATFORM_KEYS: PlatformKey[] = ["macos", "windows", "linux"];

export const NAV_ITEMS = [
  { label: "How It Works", shortLabel: "How", id: "how-it-works" },
  { label: "App Preview", shortLabel: "App", id: "app-preview" },
  { label: "Features", shortLabel: "Features", id: "features" },
  { label: "Security", shortLabel: "Security", id: "security" },
  { label: "FAQ", shortLabel: "FAQ", id: "faq" },
] as const;

export type NavId = (typeof NAV_ITEMS)[number]["id"];

export interface FeaturedQuest {
  id: string;
  name: string;
  category: string;
  reward: string;
  iconUrl: string;
  iconHash: string;
  executables: Record<PlatformKey, string>;
  executableOptions: Record<PlatformKey, string[]>;
  support: Record<PlatformKey, "native" | "ipc">;
}

interface RawQuest extends Omit<FeaturedQuest, "executables" | "support"> {
  executableOptions: Record<PlatformKey, string[]>;
}

const RAW_QUESTS: RawQuest[] = [
  {
    id: "1553234742529364018",
    name: "World of Warcraft: Forever",
    category: "MMORPG / Blizzard",
    reward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/1553234742529364018/2545836bb433906f74f1fa5785a1342e.png",
    iconHash: "2545836bb433906f74f1fa5785a1342e",
    executableOptions: {
      macos: ["_forever_/world of warcraft.app"],
      windows: ["wowb.exe", "_forever_/wow.exe"],
      linux: [],
    },
  },
  {
    id: "1314682894106497096",
    name: "Delta Force",
    category: "Tactical Shooter / Team Jade",
    reward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/1314682894106497096/4bdf24b519467ca45422f7337d093ea1.png",
    iconHash: "4bdf24b519467ca45422f7337d093ea1",
    executableOptions: {
      macos: [],
      windows: ["deltaforceclient.exe", "win64/deltaforceclient-win64-shipping.exe"],
      linux: [],
    },
  },
  {
    id: "1124351901702570034",
    name: "Asphalt Legends",
    category: "Racing / Gameloft",
    reward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/1124351901702570034/5ef6801f10b038424d2541b89463df2f.png",
    iconHash: "5ef6801f10b038424d2541b89463df2f",
    executableOptions: {
      macos: [],
      windows: ["asphalt 9 legends/asphalt9_steam_x64_rtl.exe"],
      linux: [],
    },
  },
  {
    id: "363445589247131668",
    name: "Illegal Soccer on Roblox",
    category: "Metaverse / Roblox Corp",
    reward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/363445589247131668/f2b60e350a2097289b3b0b877495e55f.png",
    iconHash: "f2b60e350a2097289b3b0b877495e55f",
    executableOptions: {
      macos: ["roblox.app"],
      windows: ["roblox.exe", "robloxplayerbeta.exe"],
      linux: [],
    },
  },
  {
    id: "1461154307171811401",
    name: "ARKNIGHTS: ENDFIELD",
    category: "3D RPG / Gryphline",
    reward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/1461154307171811401/a1c43f46f274856e6fb9edc8afda149d.png",
    iconHash: "a1c43f46f274856e6fb9edc8afda149d",
    executableOptions: {
      macos: [],
      windows: ["endfield.exe"],
      linux: [],
    },
  },
  {
    id: "1565580212664795249",
    name: "MapleStory Classic World",
    category: "MMORPG / Nexon America",
    reward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/1565580212664795249/fe17ff11b4cb337c3d03185ac8cdd997.png",
    iconHash: "fe17ff11b4cb337c3d03185ac8cdd997",
    executableOptions: {
      macos: ["maplestory classic world.app"],
      windows: ["maplestorycw/appdata/maplestory.exe", "mscw/maplestory.exe"],
      linux: [],
    },
  },
  {
    id: "1437509662303059998",
    name: "Where Winds Meet",
    category: "Open World Wuxia",
    reward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/1437509662303059998/54b48542501564ce5e9837f7fa3171a5.png",
    iconHash: "54b48542501564ce5e9837f7fa3171a5",
    executableOptions: {
      macos: [],
      windows: ["wwm.exe", "where winds meet.exe"],
      linux: [],
    },
  },
];

export const QUESTS: FeaturedQuest[] = RAW_QUESTS.map((quest) => {
  const executableOptions = {} as Record<PlatformKey, string[]>;
  const executables = {} as Record<PlatformKey, string>;
  const support = {} as Record<PlatformKey, "native" | "ipc">;
  for (const platform of PLATFORM_KEYS) {
    const options = quest.executableOptions[platform];
    const hasNative = options.length > 0;
    executableOptions[platform] = hasNative ? options : ["Direct Discord IPC"];
    executables[platform] = hasNative ? options[0] : "Direct Discord IPC";
    support[platform] = hasNative ? "native" : "ipc";
  }
  return { ...quest, executableOptions, executables, support };
});

export const HOW_IT_WORKS = [
  {
    index: "01",
    title: "Pick an active quest",
    detail:
      "Choose from the synced Discord detectable games catalog and pin any title into your queue. Every entry is matched to the exact game ID Discord expects.",
    meta: "Synced catalog",
  },
  {
    index: "02",
    title: "Spawn a 2 MB sandbox runner",
    detail:
      "LunarQuest creates an empty native window and matching IPC session for the game signature, using a fraction of a percent of CPU and no game install.",
    meta: "0.1% CPU",
  },
  {
    index: "03",
    title: "Claim your Discord Orbs",
    detail:
      "Let the 15-minute timer finish in the background while you work or browse, then claim the reward in Discord. Stop the session whenever you want.",
    meta: "15:00 session",
  },
] as const;

export type FeatureId = "quests" | "video" | "diagnostics" | "runners";

export const FEATURES: Array<{
  id: FeatureId;
  index: string;
  label: string;
  title: string;
  description: string;
  meta: string;
}> = [
  {
    id: "quests",
    index: "01",
    label: "Live Quests",
    title: "25,296 Indexed Quests & Posture View",
    description:
      "All active Discord campaigns indexed and matched to verified native executables. Zero token access, zero game downloads, automatic parallel and sequential runner queues.",
    meta: "25,296 Indexed / Zero Token",
  },
  {
    id: "video",
    index: "02",
    label: "Video Shield",
    title: "Visibility Simulator & Signal Chain",
    description:
      "Simulate focused video playback in the background. Intercepts tab visibility events, maintains authentic 1.0x progress packets, and prevents pausing when switching windows.",
    meta: "Visibility Simulator / 1.0x Locked",
  },
  {
    id: "diagnostics",
    index: "03",
    label: "Process Topology",
    title: "Live Process Topology & Socket Matrix",
    description:
      "Inspect discord-ipc-0 through discord-ipc-9 in real-time across official Discord, Vencord, and Vesktop (arRPC). Live latency metrics, slot state, and handshake telemetry.",
    meta: "Discord + Vencord + Vesktop arRPC",
  },
  {
    id: "runners",
    index: "04",
    label: "Native Runners",
    title: "Runner Binaries Schematic View",
    description:
      "Isolated multi-platform native runners for Windows 10/11 (PE32+), macOS Apple Silicon/Intel (Mach-O), and Linux (Static ELF). Minimal 0.1% CPU overhead, genuine window handles.",
    meta: "PE32+ / Mach-O / ELF",
  },
];

export const FAQ_ITEMS = [
  {
    question: "Does LunarQuest need the game installed?",
    answer:
      "No. LunarQuest starts a lightweight native process with the executable name and window title Discord already detects. The game client is never downloaded or launched.",
  },
  {
    question: "Does it read my Discord token?",
    answer:
      "No. IPC writes activity to the local Discord socket. No token, password, cookie, or account handoff is requested at any point.",
  },
  {
    question: "Which systems are supported?",
    answer:
      "macOS Apple Silicon and Intel, Windows 10 and 11 x64, and Linux x64. The download panel detects this browser locally and can be switched manually if the result is wrong.",
  },
  {
    question: "How long does a quest take?",
    answer:
      "Most Discord game quests require 15 minutes of detected play time. LunarQuest shows the live remaining time and stops the runner automatically when the session ends.",
  },
  {
    question: "Is the leaderboard live?",
    answer:
      "It is opt-in and still being built. The app never invents runners, orbs, or community totals. If you do not opt in, nothing is submitted.",
  },
  {
    question: "How do video quests work?",
    answer:
      "The video shield intercepts visibility events and keeps the tab playing at 1.0x with audio muted. It does not alter Discord request payloads or timestamps.",
  },
  {
    question: "How do I erase leaderboard data?",
    answer:
      "Leaderboard participation is opt-in. Erasure requires the anonymous device identifier used for submission, which removes the profile and all quest events.",
  },
] as const;

export interface ChangelogPreviewEntry {
  version: string;
  title: string;
  date: string;
  summary: string;
  highlights: Array<{ type: string; description: string }>;
}

export const CHANGELOG_PREVIEW: ChangelogPreviewEntry[] = [
  {
    version: "1.5.3",
    title: "Legal Suite Correction & Enforced Data Boundaries",
    date: "November 18, 2026",
    summary:
      "All seven legal documents now match the shipped code and closed-source distribution model. Consent is an explicit checkbox, erasure and access are authenticated by a client-generated token, credential-shaped payloads are rejected at the edge, and the Accessibility Statement is published as LEGAL / 07.",
    highlights: [
      { type: "legal", description: "Telemetry is strictly off by default with zero packets until opt-in; the Privacy Policy now matches the Terms and Data Charter." },
      { type: "security", description: "The edge rejects Discord-token, Bearer, password, and authorization patterns, stores only daily-salted IP hashes, and requires an erasure token for Art. 15/17 requests." },
      { type: "legal", description: "Published LEGAL / 07 Accessibility Statement and unified every document on the November 18, 2026 revision date." },
    ],
  },
  {
    version: "1.5.2",
    title: "Accessible by Structure, Honest by Policy",
    date: "November 17, 2026",
    summary:
      "Skip links, landmarks, real focus traps and restoration, live announcements, and a keyboard-only bookmarklet path across every surface. Reduced motion, high contrast, and text scaling now genuinely override the OS, and the legal set matches the code.",
    highlights: [
      { type: "a11y", description: "Every surface gains a skip link, semantic landmarks, and dialogs that trap focus, dismiss on Escape, and restore focus to the trigger." },
      { type: "a11y", description: "Settings → Appearance adds Auto/On/Off reduced motion and high contrast plus 100/115/130% text scaling; the website footer mirrors the controls." },
      { type: "legal", description: "Opt-in telemetry is off with zero packets until consent, erasure is self-serve by device identifier, and an Accessibility Statement is published." },
    ],
  },
  {
    version: "1.5.1",
    title: "Edge Authentication Hardening",
    date: "November 18, 2026",
    summary:
      "A security-only edge update hardening administrator authentication and session isolation.",
    highlights: [
      { type: "security", description: "Server-side PBKDF2 admin sessions with strict HttpOnly cookie isolation." },
    ],
  },
  {
    version: "1.5.0",
    title: "Evergreen Autonomy & Self-Healing Architecture",
    date: "November 18, 2026",
    summary:
      "Zero-maintenance release: an eight-step registry cascade ending in a compressed baseline inside the binary, user-pinned quest queues, per-game timers, offline JSON catalogs, a local achievements vault, and automatic state repair.",
    highlights: [
      { type: "arch", description: "Game discovery falls back through a custom HTTPS registry, Discord v10, v9, the unversioned API, a mirror, the last-known-good cache, and a bundled gzip baseline." },
      { type: "feat", description: "Pin any title into a persistent Active Quest Queue with 10/15/30/60-minute, custom, or continuous timers and offline custom-game import/export." },
      { type: "security", description: "Corrupted state files repair themselves into clean defaults, production CSP drops localhost dev URLs, and the extension relies only on semantic APIs." },
    ],
  },
  {
    version: "1.4.1",
    title: "macOS Signature Fix & Clean-Download Hardening",
    date: "November 18, 2026",
    summary:
      "Ad-hoc signed macOS bundle and nested runner (no more \"damaged\" error), complete Windows VERSIONINFO publisher metadata, clean binary download headers, and zero-quarantine terminal installers.",
    highlights: [
      { type: "fix", description: "The macOS app and its embedded runner are signed before bundling, with a CI codesign seal check so broken builds can never ship." },
      { type: "security", description: "Windows binaries carry CompanyName, FileDescription, ProductName, and LegalCopyright; releases use opt-level 3 with no packers." },
      { type: "feat", description: "One-line install.sh / install.ps1 verify SHA-256 and install without the browser quarantine flag." },
    ],
  },
  {
    version: "1.4.0",
    title: "Zero-Trust Hardening & Unified Web Suite",
    date: "November 18, 2026",
    summary:
      "Locked-down Tauri capabilities and CSP, compile-time runner integrity, a symlink-safe sandbox jail, a hardened MV3 extension, a server-gated Admin console, accurate macOS detection, a sequential quest queue, and a rebuilt Swiss-monochrome web suite.",
    highlights: [
      { type: "security", description: "Scoped Tauri v2 capabilities and a strict CSP, with compile-time SHA-256 runner integrity and a symlink-safe sandbox jail." },
      { type: "arch", description: "Fixed macOS Discord detection via $TMPDIR, removed false-positive cross-OS conflict warnings, and added a sequential quest queue." },
      { type: "web", description: "Rebuilt the landing site, leaderboard, and Admin console in high-contrast Swiss monochrome and removed private-repo links." },
    ],
  },
  {
    version: "1.3.2",
    title: "Search, Shortcut & Surface Precision Pass",
    date: "November 18, 2026",
    summary:
      "A zero-regression interaction pass across every view: shared search inputs, sequential shortcuts, live Discord presence titles, consolidated conflict alerts, richer quest cards, host-aware runner controls, automatic IPC socket discovery, and masked modal scrolling.",
    highlights: [
      { type: "fix", description: "Search fields now use a shared flex input so the icon and placeholder can never overlap, with a clear action when text is present." },
      { type: "fix", description: "Sidebar shortcuts follow visual order: Quests, Video, Direct IPC, Leaderboard, Runners, Diagnostics." },
      { type: "ui", description: "Quest cards show semantic execution pills, an executable mode popover, and live 15:00 progress rings." },
    ],
  },
  {
    version: "1.3.1",
    title: "Game Conflict Detection & Session Lifecycle Hardening",
    date: "November 17, 2026",
    summary:
      "Runtime detection of competing game processes, guaranteed cleanup of emulated sessions on quit, an interactive per-catalog executable selector, and a premium UI pass with sliding indicators and spotlight surfaces.",
    highlights: [
      { type: "feat", description: "Active game conflict detection warns when a real game may override a background quest runner." },
      { type: "feat", description: "Each title remembers its exact native binary and filters invalid launcher entries." },
      { type: "arch", description: "Structured exit cleanup prevents orphan emulated processes and empty sandbox folders." },
    ],
  },
  {
    version: "1.3.0",
    title: "Platform-Native Desktop Redesign & Adaptive Motion",
    date: "November 17, 2026",
    summary:
      "A platform-native desktop rebuild with adaptive macOS, Windows 11, and Linux window chrome, a unified design-token system, command-first navigation, native dialogs, and a restrained premium motion layer.",
    highlights: [
      { type: "arch", description: "Reactive OS, desktop environment, theme, accent, contrast, motion, and density detection." },
      { type: "ui", description: "macOS overlay traffic lights, Windows 11 caption controls, and Linux CSD/SSD support." },
      { type: "feat", description: "A universal command palette and platform-aware keyboard shortcuts." },
    ],
  },
];
