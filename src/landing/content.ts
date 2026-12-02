import { CURRENT_VERSION } from "../data/version";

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
  support: "https://www.patreon.com/1tsLunar",
  email: "mailto:contact.theraj01@gmail.com",
} as const;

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
  { label: "App Preview", shortLabel: "App", id: "app-preview" },
  { label: "How It Works", shortLabel: "How", id: "how-it-works" },
  { label: "Features", shortLabel: "Features", id: "features" },
  { label: "Security", shortLabel: "Security", id: "security" },
  { label: "Changelog", shortLabel: "Notes", id: "changelog" },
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
    iconUrl: "",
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
    iconUrl: "",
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
    iconUrl: "",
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
    iconUrl: "",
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
    iconUrl: "",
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
    iconUrl: "",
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
    iconUrl: "",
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

export type FeatureId = "queue" | "video" | "ipc" | "diagnostics";

export const FEATURES: Array<{
  id: FeatureId;
  index: string;
  label: string;
  title: string;
  description: string;
  meta: string;
}> = [
  {
    id: "queue",
    index: "01",
    label: "Smart Quest Queue",
    title: "Six quests. One clean sequence.",
    description:
      "Queue active quests, choose the exact executable for each game, and let LunarQuest run them one at a time with a real 15:00 session timer.",
    meta: "Sequential / 15:00 each",
  },
  {
    id: "video",
    index: "02",
    label: "Background Video Shield",
    title: "Keep the tab awake. Keep it honest.",
    description:
      "Visibility state is stabilized, audio stays muted, and playback stays locked at 1.0x so Discord still sees real elapsed time.",
    meta: "Muted / 1.0x locked",
  },
  {
    id: "ipc",
    index: "03",
    label: "LARP Studio",
    title: "Custom Rich Presence with live profile preview.",
    description:
      "Simulate a local gameplay presence with dynamic arena matchmaking, one-click console platform presets (Console 5 / Series / PC), and a real-time Discord card preview.",
    meta: "Console presets / Arena matchmaking",
  },
  {
    id: "diagnostics",
    index: "04",
    label: "Live Socket Diagnostics",
    title: "Watch the signal path.",
    description:
      "Trace the local runtime through discord-ipc-0 through discord-ipc-9 to the Discord desktop client, with a live socket matrix.",
    meta: "10 slots / read only",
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
      "No. IPC writes activity to the local Discord socket (discord-ipc-0..9). No token, password, cookie, or account handoff is requested at any point.",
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
    question: "What is LARP Studio?",
    answer:
      "LARP (Custom Rich Presence Studio) lets you broadcast any of our 25,296 indexed games or a custom activity with custom title, state, details, elapsed-time offsets, artwork/GIFs, squad counters, and clickable profile buttons with a pixel-accurate live preview.",
  },
  {
    question: "How do video quests work?",
    answer:
      "The video shield stabilizes visibility state and keeps the tab playing at 1.0x with audio muted. It does not alter Discord request payloads or timestamps.",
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
    version: "2.0.11",
    title: "Changelog Timeline Fix & Release Polish",
    date: "November 28, 2026",
    summary:
      "Fixes the floating Latest control at the top of the animated changelog and rebuilds every signed platform artifact from the final source.",
    highlights: [
      { type: "fix", description: "Latest control hides at timeline start and after filter changes." },
      { type: "ui", description: "Opening the changelog or changing filters resets scroll to newest." },
      { type: "arch", description: "Fresh signed macOS, Windows, and Linux builds." },
    ],
  },
  {
    version: "2.0.10",
    title: "Animated Changelog Timeline",
    date: "November 28, 2026",
    summary:
      "A scroll-linked timeline with staggered reveals, expandable release cards, smooth filtering, and a floating return-to-latest control.",
    highlights: [
      { type: "ui", description: "Timeline spine fills with scroll progress and current node breathes." },
      { type: "ui", description: "Release cards reveal with stagger and expand or collapse smoothly." },
      { type: "feat", description: "Search and release-type filters animate cards with layout transitions." },
      { type: "a11y", description: "All new motion respects reduced-motion preferences." },
    ],
  },
  {
    version: "2.0.1",
    title: "Zero-PII Account Recovery & Identity Suite",
    date: "November 23, 2026",
    summary:
      "Added unified, zero-PII account recovery and identity linking supporting native OS Keychain auto-restore, WebAuthn Passkeys, blind-hashed Steam OpenID, and Google Sign-In.",
    highlights: [
      { type: "security", description: "Zero-PII identity recovery: added support for native OS Keychain auto-restore, WebAuthn passkeys, blind-hashed Steam OpenID 2.0, and Google Sign-In." },
      { type: "feat", description: "Desktop deep-link handoff: added lunarquest://auth/claim handler with parameter-pollution protection and CLI cold-boot integration." },
      { type: "ui", description: "Settings Identity & Recovery panel: added live provider status, linking actions, and last-provider unlinking confirmation modal." },
    ],
  },
  {
    version: "2.0.0",
    title: "Mission Control 2.0 & Universal Operations Suite",
    date: "November 22, 2026",
    summary:
      "LunarQuest 2.0: Complete Swiss monochrome zero-trust Mission Control rebuild, edge telemetry resilience, stealth infrastructure sanitization, and unified cross-platform release suite.",
    highlights: [
      { type: "ui", description: "Rebuilt Mission Control into a clean, zero-trust Swiss monochrome dashboard with zero ads, elevated tactile animations, and SVG iconography." },
      { type: "security", description: "Stealth infrastructure sanitization: removed all internal database engines and server architectural leakage." },
      { type: "fix", description: "Broadened auto-updater endpoint target resolution to reliably service OS-level queries across all desktop clients." },
    ],
  },
  {
    version: "1.9.12",
    title: "Background Playback Only",
    date: "November 22, 2026",
    summary:
      "The bundled extension drops its quest sequencer and completion reporting. It now only keeps Discord video quests playing while the tab is unfocused: muted, 1.0x, compact player, manual claiming.",
    highlights: [
      { type: "feat", description: "The extension keeps background playback, mute, 1.0x pacing, and a 360px player; popup exposes enabled, mute, and low-quality switches." },
      { type: "fix", description: "Removed auto-advance, auto-claim, completion reporting, loopback bridge, and background worker." },
      { type: "ui", description: "Video Quest Hub now describes manual claiming and no longer shows a completion feed." },
    ],
  },
  {
    version: "1.9.11",
    title: "Leaderboard Identity Recovery & Clean Slate",
    date: "November 22, 2026",
    summary:
      "A clean public board plus a local recovery key that restores an existing handle and quest history after a reinstall.",
    highlights: [
      { type: "fix", description: "All test leaderboard profiles, events, telemetry, and bans removed." },
      { type: "feat", description: "Copyable recovery key and recover-existing-profile form in Privacy." },
      { type: "security", description: "Recovery requires the old handle and key, rotates the erasure proof, and preserves history." },
    ],
  },
  {
    version: "1.9.9",
    title: "Leaderboard v2 Admin and Telemetry Parity",
    date: "November 22, 2026",
    summary:
      "Desktop telemetry writes directly to the v2 ledger, legacy clients mirror into it, and Mission Control reads and mutates canonical profiles, events, and stats.",
    highlights: [
      { type: "feat", description: "Consent, completions, handle updates, and erasure now use the v2 API." },
      { type: "arch", description: "Legacy heartbeat and completion routes mirror into canonical lb_* tables." },
      { type: "ui", description: "Admin dashboard, health, moderation, events, and snapshots read v2 data." },
      { type: "security", description: "Bans, resets, revokes, sanitization, bulk actions, and erasure update v2 records." },
    ],
  },
  {
    version: "1.9.8",
    title: "Leaderboard v2 Rebuild",
    date: "November 22, 2026",
    summary:
      "An event-first ledger schema, modular v2 edge API, typed client, live completion feed, and rebuilt desktop and public rankings experience.",
    highlights: [
      { type: "arch", description: "New lb_* profile, event, stats, rate-limit, ban, abuse, and audit tables." },
      { type: "feat", description: "Typed v2 API for rankings, stats, events, profiles, consent, ingestion, identity, and erasure." },
      { type: "ui", description: "Rebuilt desktop leaderboard with server-driven filters, cursor pagination, live events, and local vault." },
      { type: "security", description: "Device and network rolling caps, campaign/day dedup, shadow bans, and transactional erasure retained." },
      { type: "ext", description: "Video-quest extension rebuilt as an event-driven sequencer with one shared visibility shield and no bookmarklet." },
      { type: "feat", description: "Finished video quests report into the desktop app over a loopback-only bridge and mark the catalog entry complete." },
    ],
  },
  {
    version: "1.9.6",
    title: "Ingestion Integrity, Runtime Performance & Motion Pass",
    date: "November 21, 2026",
    summary:
      "Closes ingestion and client-side integrity loopholes, removes redundant work from the hot paths, and adds reduced-motion-safe table, toast, skeleton, and counter motion.",
    highlights: [
      { type: "fix", description: "Heartbeats no longer seed the quest velocity window (first-completion false positive removed)." },
      { type: "security", description: "Rejected and shadowed submissions record a flagged risk attempt without resetting economy counters." },
      { type: "security", description: "Atomic per-device ceilings, campaign-bound deduplication, and IPv6 /64 rate-limit buckets." },
      { type: "perf", description: "Content-filter cache, grouped leaderboard aggregation, staggered polling, and an indexed catalog search." },
      { type: "security", description: "Desktop image policy is an explicit host allowlist instead of a wildcard scheme." },
      { type: "ui", description: "Toast hairline, staggered row reveal, loading skeleton, and count-up totals, all reduced-motion safe." },
    ],
  },
  {
    version: "1.9.5",
    title: "Console Presence Consent & Explicit Platform Disclosure",
    date: "November 21, 2026",
    summary:
      "Console 5, Console Series, and Console 4 presets require an explicit one-time Console Presence Disclosure before broadcast, with a neutral console label on the live card.",
    highlights: [
      { type: "legal", description: "Console presets stay locked until the user accepts the console presence disclosure." },
      { type: "feat", description: "The consent gate is enforced in the broadcast path, including saved profiles and simulation updates." },
      { type: "ui", description: "Locked console chips with an inline review action and matching legal sections." },
    ],
  },
  {
    version: "1.9.4",
    title: "Visual Setup Guide & Guided Quest Walkthroughs",
    date: "November 21, 2026",
    summary:
      "A dedicated visual Setup Guide walks through desktop quests, the extension video method, and the bookmarklet fallback with monochrome previews, keyboard navigation, and direct actions.",
    highlights: [
      { type: "feat", description: "New Setup Guide view with visual step previews for desktop, video extension, and bookmarklet quest flows." },
      { type: "ui", description: "Previews show the quest card, launch target, live timer, extension export folder, Chrome extensions page, Watch control, and auto-advance." },
      { type: "feat", description: "Open the guide from Video Quests, Settings, the command palette, Help menu, or Ctrl/Cmd+7." },
      { type: "a11y", description: "Keyboard-accessible Back/Next controls with aria-current step state." },
    ],
  },
  {
    version: "1.9.3",
    title: "Console Presence Polish, Onboarding Fixes & Update Consolidation",
    date: "November 21, 2026",
    summary:
      "Discord-style console presence headers and compact playtime in LARP Studio, onboarding acceptance decoupled from app versions, one consolidated update center, restored macOS Win32 runner emulation, and rebuilt quest lifecycle and artwork.",
    highlights: [
      { type: "feat", description: "LARP Studio renders a Playing on Console or PC header with compact console playtime." },
      { type: "ui", description: "Console logos move into the presence header and are no longer duplicated as corner badges." },
      { type: "fix", description: "Onboarding is keyed to a static policy version and never reopens after an app update." },
      { type: "ui", description: "The duplicate Settings update panel is removed in favor of one signed update modal." },
      { type: "fix", description: "macOS restores Win32-path native runner emulation for unprotected titles." },
      { type: "fix", description: "Active quests merge feeds, classify lifecycle states, and prune expired campaigns." },
      { type: "fix", description: "Discord CDN artwork renders with validated webp URLs and a monochrome fallback." },
      { type: "security", description: "Release checksums are regenerated from the exact staged directory and fail closed." },
    ],
  },
  {
    version: "1.9.2",
    title: "Security Audit Hardening & Release Integrity",
    date: "November 21, 2026",
    summary:
      "Security audit hardening across the edge, desktop runner, browser extension, and release pipeline, with cryptographic payload verification enforced before publication.",
    highlights: [
      { type: "security", description: "Client identity derives exclusively from CF-Connecting-IP; client-supplied forwarding headers are ignored." },
      { type: "security", description: "Exact-origin CORS replaces suffix and substring matching, and the origin rejection branch is enforced." },
      { type: "security", description: "Public leaderboard rows carry an opaque identifier; device, network, hardware, and erasure material is excluded." },
      { type: "security", description: "Per-device and per-network rolling caps bound quest, orb, and minute ingestion." },
      { type: "security", description: "Runner integrity verification fails closed when no build-time digest is embedded." },
      { type: "security", description: "Windows job-object failures terminate and reap the spawned runner; symlinked filesystem targets are refused." },
      { type: "security", description: "Tauri asset protocol disabled, CSP tightened, and Discord presence assets restricted to HTTPS." },
      { type: "security", description: "Browser extension configuration travels over a private MessagePort." },
      { type: "security", description: "Release gates cryptographically verify Minisign signatures against the published payload." },
    ],
  },
  {
    version: "1.9.1",
    title: "Anti-Cheat Compatibility Hardening & Clean Uninstaller Suite",
    date: "November 20, 2026",
    summary:
      "Full kernel-level anti-cheat compatibility hardening for Vanguard, Easy Anti-Cheat, BattlEye, Ricochet, and FACEIT, unprivileged standard-user manifest, active session detection with automatic Direct IPC routing, zero MPO GPU layers, and 100% clean uninstallation hooks across Windows, macOS, and Linux.",
    highlights: [
      { type: "security", description: "Hard-blocked runner disk emulation for all protected-title game binaries and actively running anti-cheat sessions, automatically routing through Direct Discord IPC." },
      { type: "perf", description: "Eliminated WebView2 MPO GPU compositing conflicts, green-screen flashes, and high-frequency background timer wakeups during gameplay." },
      { type: "arch", description: "Enforced unprivileged asInvoker execution level in Windows application manifest, strictly preventing UAC prompts and invasive Win32 process handles." },
      { type: "feat", description: "Added custom NSIS installer/uninstaller hooks terminating running processes and thoroughly purging AppData, LocalAppData, WebView2 cache, and registry keys." },
    ],
  },
  {
    version: "1.9.0",
    title: "Universal Cross-Platform Auto-Updater & Full Ecosystem Hardening",
    date: "November 20, 2026",
    summary:
      "Permanent auto-updater resolution across macOS (.app.tar.gz), Windows (.exe NSIS / .msi), and Linux. Clean updater retry flow, Minisign signature version binding, resilient panic hooks, and seamless multi-OS background updates.",
    highlights: [
      { type: "fix", description: "Enforced .app.tar.gz archives for macOS updates and native NSIS currentUser silent updates on Windows." },
      { type: "fix", description: "Eliminated install-mismatch lockout loops with 3-attempt resilience and instant manual retry." },
      { type: "arch", description: "Pre-update process tree termination ensures runner child processes are cleanly severed before update replacement." },
      { type: "perf", description: "Zero-delay update notifications and direct signed release feeds across Cloudflare Pages edge network." },
    ],
  },
  {
    version: "1.8.9",
    title: "Universal Cross-Platform Auto-Updater & Machine Identity Hardening",
    date: "November 20, 2026",
    summary:
      "Permanent auto-updater resolution across macOS (Apple Silicon & Intel), Windows, and Linux. Delivers proper .app.tar.gz decompression bundles, Minisign trusted comment version binding, bidirectional identity and settings persistence, and unblocked updater retry flows.",
    highlights: [
      { type: "fix", description: "Enforced .app.tar.gz archives for macOS updater endpoints, eliminating GzDecoder extraction failures caused by .dmg images." },
      { type: "fix", description: "Replaced premature install-mismatch lockout with a resilient 3-strike threshold and added direct in-app update retry capability." },
      { type: "arch", description: "Hardened bidirectional synchronization between localStorage and native Rust settings.json for device IDs, erasure tokens, and machine handles." },
      { type: "ui", description: "Introduced a dedicated Machine Handle & Privacy step during initial onboarding, allowing instant alias customization." },
    ],
  },
  {
    version: "1.8.8",
    title: "UI/UX Declutter, Leaderboard Column Overflow Fix & Sleek Brand Alignment",
    date: "November 20, 2026",
    summary:
      "Comprehensive UI/UX overhaul removing bloated text and cramped components. Resolved Leaderboard 'ORBS EAR' column header cutoff with explicit column width constraints and whitespace rules, unified the sidebar brand header with rounded icon geometry and no redundant subtitle clutter, and streamlined active session rows.",
    highlights: [
      { type: "ui", description: "Decluttered quest catalog view: removed redundant instructional callouts, joined-title run-on headings, and intrusive 188px catalog posture footer." },
      { type: "fix", description: "Fixed Leaderboard rankings table header truncation ('ORBS EAR' cutoff) and cramped columns with whitespace-nowrap and minimum column widths." },
      { type: "ui", description: "Modernized sidebar brand header into a single-line aligned layout with rounded emblem squircle, eliminating top spacing awkwardness and redundant text." },
      { type: "perf", description: "Streamlined active session progress rail into slim 42px status strips with zero micro-text repetition." },
    ],
  },
  {
    version: "1.8.7",
    title: "Exact 15:00 Quest Timing & Zero-Lag Transition Fix",
    date: "November 20, 2026",
    summary:
      "Eliminated the 16m-17m delay and slow queue transitions. Standardized default quest duration to exact 15:00 (900s) across all native runners (Windows, macOS, Linux) and the desktop companion. Slashed Safe Pace queue cooldowns from 45s-95s down to 5s-12s for near-instant progression.",
    highlights: [
      { type: "perf", description: "Standardized default quest duration to exact 15:00 (900s) across all native runners, eliminating unintended 16:15 / 17:30 delays." },
      { type: "fix", description: "Slashed Safe Pace queue cooldown gaps from 45s-95s down to 5s-12s for fast queue transitions." },
      { type: "ui", description: "Defaulted Settings timer to 15 min (Standard), retaining 15m +2.5m buffer as an optional choice." },
    ],
  },
  {
    version: "1.8.6",
    title: "Unique Machine Usernames, Swiss Monochrome Redesign & On-Demand HWID Bans",
    date: "November 20, 2026",
    summary:
      "Resolved mismatched usernames by introducing globally unique machine handles registered with unique edge constraints and real-time availability checks. Completed strict Swiss monochrome redesign across Leaderboard and UI cards with zero emojis. Added privacy-first on-demand hardware challenge ban enforcement (HWID) with zero normal telemetry, and feature-flagged low-resource muted sponsorship cards.",
    highlights: [
      { type: "feat", description: "Auto-generate unique machine pseudonyms (lunar-xxxx) on install, registered with unique collision prevention and real-time edge validation." },
      { type: "ui", description: "Strict Swiss monochrome overhaul: #050507 canvas, #0C0D10 surfaces, hairline borders, and zero emojis throughout the leaderboard and UI." },
      { type: "security", description: "On-demand hardware ban enforcement (HWID challenge) with zero hardware scanning during normal use, computing salted SHA-256 hashes only when challenged." },
      { type: "feat", description: "Feature-flagged low-resource muted mini-ad container during active quest emulation with zero background WebViews and instant unmounting." },
    ],
  },
  {
    version: "1.8.5",
    title: "macOS Dock Tray Hiding, Sidebar Truncation Fix & System Tray Controls",
    date: "November 19, 2026",
    summary:
      "Integrated macOS activation policy management to remove LunarQuest from the macOS Dock when minimized or hidden to the system tray, keeping the desktop uncluttered while background LARP broadcast sessions remain live. Redesigned the sidebar header layout geometry to eliminate text truncation and line wrapping on macOS, and introduced direct Hide to Tray controls.",
    highlights: [
      { type: "feat", description: "macOS Dock icon is cleanly removed via NSApplicationActivationPolicyAccessory when minimized or hidden to the system tray, and restored when reopened." },
      { type: "ui", description: "Fixed sidebar brand header truncation on macOS ('LunarQuest' and 'Companion' display in full without ellipses or multi-line wrapping)." },
      { type: "feat", description: "Added 'Hide to Tray' context menu option and native hide_to_tray/show_from_tray IPC commands for seamless window state management." },
    ],
  },
  {
    version: "1.8.4",
    title: "Official Valorant Presence Alignment, Crisp Hairline Brand Emblem & Background System Tray",
    date: "November 19, 2026",
    summary:
      "Aligned Valorant Rich Presence with official Riot Games styling featuring 1-click Official Red Emblem squircle artwork, authentic match detail formatting, and suppression of Discord's storefront download buttons. Restored the razor-sharp hairline architectural geometric crescent brand mark, and integrated native background System Tray minimization during active LARP broadcasts.",
    highlights: [
      { type: "feat", description: "Official Valorant Red Emblem squircle artwork toggle and authentic Riot presence formatting (Competitive (Haven) 0 - 1 with squad size (2 of 5))." },
      { type: "feat", description: "Suppressed Discord's auto-injected storefront Download button on user profile cards for authentic gameplay presence." },
      { type: "ui", description: "Restored crisp hairline architectural geometric crescent brand mark across sidebar, titlebar, and web components." },
    ],
  },
  {
    version: "1.8.3",
    title: "Dynamic Match Progression, Rank Badge Migration & Updater Direct Fallback",
    date: "November 19, 2026",
    summary:
      "Integrated dynamic match progression and round simulation into LARP Studio with realistic scoring, automatic map rotation across the active competitive pool, and leaf preview clocks. Automatically cleans and migrates legacy rainbow rank badges in local state to authentic Radiant rank emblems, guarantees Discord IPC tooltip presence for external assets, and adds 1-click direct installer recovery for clients updating across minisign key transitions.",
    highlights: [
      { type: "feat", description: "Dynamic Match Progression simulation engine in LARP Studio cycles match phases (Queue → Agent Select → In Game → Post Game), dynamically advances rounds and scores, and auto-rotates maps when a match concludes." },
      { type: "feat", description: "Automatic state migrator purges legacy placeholder badges in stored profiles, upgrading them to official high-resolution Radiant and competitive rank emblems." },
      { type: "fix", description: "Hardened native Discord IPC asset serialization to guarantee tooltip presence for small images, ensuring Discord desktop never drops custom rank badges." },
    ],
  },
  {
    version: "1.8.2",
    title: "Valorant Dynamic Matchmaker, Live Riot Lockfile Sync & Authentic Rich Presence Assets",
    date: "November 19, 2026",
    summary:
      "Added Valorant Dynamic Matchmaker card with 1-click stage simulation, 7 map splash quick-picks, 6 rank badge selectors from official valorant-api.com assets, and a live Riot lockfile reader that auto-fills LARP Studio from your running Valorant client. Replaced generic rank badges with crisp official rank emblems, and hardened Windows named-pipe IPC.",
    highlights: [
      { type: "feat", description: "Valorant Dynamic Matchmaker module in LARP Studio simulating live competitive lobby states, party compositions, and map rotations." },
      { type: "feat", description: "Local Riot Lockfile reader auto-detects running Valorant client credentials and session state." },
      { type: "fix", description: "Hardened Windows named-pipe Discord IPC transport to prevent pipe disconnects during long broadcasts." },
    ],
  },
  {
    version: "1.8.1",
    title: "LARP Studio 2-Column Interface, Multi-OS Pipe Engine & Custom Presets Vault",
    date: "November 19, 2026",
    summary:
      "Engineered LARP Studio ('Custom Rich Presence Studio') allowing users to broadcast any real game from our 25,296 catalog or a 100% custom title to Discord with custom text, images, custom elapsed-time offsets, party counters, and profile buttons. Built with full cross-platform Rust IPC engine across Windows named pipes and Unix domain sockets.",
    highlights: [
      { type: "feat", description: "LARP Studio workspace: 2-column layout with real-time interactive composer and pixel-accurate live Discord profile preview card." },
      { type: "arch", description: "Cross-platform Rust Discord IPC engine supporting Windows named pipes (\\\\.\\pipe\\discord-ipc-0..9) and Unix domain sockets with auto Vesktop/arRPC compatibility." },
      { type: "feat", description: "Time machine elapsed and countdown offsets, external image/GIF URLs, party size badges, and dual profile buttons." },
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
