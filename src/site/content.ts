import { CURRENT_VERSION } from "../data/changelog";

export const APP_VERSION = CURRENT_VERSION;
export const INSTALLER_VERSION = CURRENT_VERSION;
export const RELEASE_FALLBACK_VERSION = CURRENT_VERSION;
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
  github: "https://github.com/The-Lunar-Org/lunarquest",
} as const;
export const LEADERBOARD_URL = "https://lunarquest-leaderboard.pages.dev";
export const MAIN_SITE_URL = "https://lunarquest.pages.dev";
export const LEGAL_URL = "/legal/";
export type PlatformKey = "macos" | "windows" | "linux";
export const PLATFORMS = {
  macos: { label: "macOS", detail: "Apple Silicon", format: "DMG installer", href: RELEASE.macos, fileName: `LunarQuest_${INSTALLER_VERSION}_aarch64.dmg` },
  windows: { label: "Windows", detail: "Windows 10 / 11 x64", format: "Setup EXE", href: RELEASE.windows, fileName: `LunarQuest_${INSTALLER_VERSION}_x64-setup.exe` },
  linux: { label: "Linux", detail: "Debian / Ubuntu x64", format: "DEB package", href: RELEASE.linux, fileName: `LunarQuest_${INSTALLER_VERSION}_amd64.deb` },
} as const;
export const PLATFORM_KEYS: PlatformKey[] = ["macos", "windows", "linux"];
export const NAV_ITEMS = [
  { label: "Workspace", id: "workspace" }, { label: "LARP Studio", id: "larp-studio" }, { label: "Video Shield", id: "video-shield" },
  { label: "Architecture", id: "architecture" }, { label: "Leaderboard", id: "leaderboard" }, { label: "Releases", id: "releases" }, { label: "FAQ", id: "faq" },
] as const;
export type NavId = (typeof NAV_ITEMS)[number]["id"];
export interface FeaturedQuest { id: string; name: string; category: string; reward: string; iconUrl: string; iconHash: string; executables: Record<PlatformKey, string>; executableOptions: Record<PlatformKey, string[]>; support: Record<PlatformKey, "native" | "ipc">; }
interface RawQuest extends Omit<FeaturedQuest, "executables" | "support"> { executableOptions: Record<PlatformKey, string[]>; }
const RAW_QUESTS: RawQuest[] = [
  { id: "1553234742529364018", name: "World of Warcraft: Forever", category: "MMORPG / Blizzard", reward: "700 Orbs", iconUrl: "https://cdn.discordapp.com/app-icons/1553234742529364018/2545836bb433906f74f1fa5785a1342e.png", iconHash: "2545836bb433906f74f1fa5785a1342e", executableOptions: { macos: ["_forever_/world of warcraft.app"], windows: ["wowb.exe", "_forever_/wow.exe"], linux: [] } },
  { id: "1314682894106497096", name: "Delta Force", category: "Tactical Shooter / Team Jade", reward: "700 Orbs", iconUrl: "https://cdn.discordapp.com/app-icons/1314682894106497096/4bdf24b519467ca45422f7337d093ea1.png", iconHash: "4bdf24b519467ca45422f7337d093ea1", executableOptions: { macos: ["Delta Force.app"], windows: ["deltaforceclient.exe", "win64/deltaforceclient-win64-shipping.exe"], linux: ["deltaforceclient"] } },
  { id: "1124351901702570034", name: "Asphalt Legends Unite", category: "Racing / Gameloft", reward: "700 Orbs", iconUrl: "https://cdn.discordapp.com/app-icons/1124351901702570034/5ef6801f10b038424d2541b89463df2f.png", iconHash: "5ef6801f10b038424d2541b89463df2f", executableOptions: { macos: ["Asphalt Legends Unite.app"], windows: ["asphalt 9 legends/asphalt9_steam_x64_rtl.exe"], linux: ["asphalt9_steam_x64_rtl"] } },
  { id: "363445589247131668", name: "Illegal Soccer on Roblox", category: "Metaverse / Roblox Corp", reward: "700 Orbs", iconUrl: "https://cdn.discordapp.com/app-icons/363445589247131668/f2b60e350a2097289b3b0b877495e55f.png", iconHash: "f2b60e350a2097289b3b0b877495e55f", executableOptions: { macos: ["Roblox.app"], windows: ["roblox.exe", "robloxplayerbeta.exe"], linux: [] } },
  { id: "1461154307171811401", name: "ARKNIGHTS: ENDFIELD", category: "3D RPG / Gryphline", reward: "700 Orbs", iconUrl: "https://cdn.discordapp.com/app-icons/1461154307171811401/a1c43f46f274856e6fb9edc8afda149d.png", iconHash: "a1c43f46f274856e6fb9edc8afda149d", executableOptions: { macos: [], windows: ["endfield.exe"], linux: [] } },
  { id: "1565580212664795249", name: "MapleStory Classic World", category: "MMORPG / Nexon America", reward: "700 Orbs", iconUrl: "https://cdn.discordapp.com/app-icons/1565580212664795249/fe17ff11b4cb337c3d03185ac8cdd997.png", iconHash: "fe17ff11b4cb337c3d03185ac8cdd997", executableOptions: { macos: ["MapleStory Classic World.app"], windows: ["maplestorycw/appdata/maplestory.exe", "mscw/maplestory.exe"], linux: [] } },
  { id: "1437509662303059998", name: "Where Winds Meet", category: "Open World Wuxia", reward: "700 Orbs", iconUrl: "https://cdn.discordapp.com/app-icons/1437509662303059998/54b48542501564ce5e9837f7fa3171a5.png", iconHash: "54b48542501564ce5e9837f7fa3171a5", executableOptions: { macos: [], windows: ["wwm.exe", "where winds meet.exe"], linux: [] } },
];
export const QUESTS: FeaturedQuest[] = RAW_QUESTS.map((quest) => {
  const executableOptions = {} as Record<PlatformKey, string[]>; const executables = {} as Record<PlatformKey, string>; const support = {} as Record<PlatformKey, "native" | "ipc">;
  for (const platform of PLATFORM_KEYS) { const options = quest.executableOptions[platform]; const hasNative = options.length > 0; executableOptions[platform] = hasNative ? options : ["Direct Discord IPC"]; executables[platform] = hasNative ? options[0] : "Direct Discord IPC"; support[platform] = hasNative ? "native" : "ipc"; }
  return { ...quest, executableOptions, executables, support };
});
export const HERO_STATS = [{ label: "Token access", value: "None" }, { label: "Indexed titles", value: "25,296" }, { label: "Transport", value: "Local IPC" }, { label: "Updater", value: "Ed25519 signed" }] as const;
export const TERMINAL_COMMANDS = {
  unix: { label: "macOS / Linux", shell: "sh", command: "curl -fsSL https://lunarquest.pages.dev/install.sh | sh", note: "Verifies SHA-256 before install, clears the browser quarantine attribute on macOS, and never requests credentials." },
  windows: { label: "Windows PowerShell", shell: "ps1", command: "irm https://lunarquest.pages.dev/install.ps1 | iex", note: "Verifies SHA-256, unblocks the downloaded installer, and launches setup. SmartScreen can still require Run anyway on first launch." },
} as const;
export type LarpPlatform = "ps5" | "xbox" | "pc";
export interface LarpPreset { id: string; label: string; title: string; line1: string; line2: string; platform: LarpPlatform; artwork: string | null; monogram: string; appId: string; }
export const LARP_PRESETS: LarpPreset[] = [
  { id: "gta6", label: "GTA VI", title: "Grand Theft Auto VI", line1: "Story Mode / Leonida", line2: "Vice City", platform: "ps5", artwork: "https://cdn.discordapp.com/app-icons/1445160676522856458/251322eb2a778edc62ecce8d791e3701.png", monogram: "GTA VI", appId: "1445160676522856458" },
  { id: "valorant", label: "VALORANT", title: "VALORANT", line1: "Competitive / Radiant", line2: "In Match / Overtime", platform: "pc", artwork: "https://cdn.discordapp.com/app-icons/700136079562375258/11f81959f4fdd76ca6c39c59eac256c1.png", monogram: "VAL", appId: "700136079562375258" },
  { id: "cs2", label: "Counter-Strike 2", title: "Counter-Strike 2", line1: "Mirage / Overtime", line2: "Faceit Level 10", platform: "pc", artwork: "https://cdn.discordapp.com/app-icons/1158877933042143272/558f5a26ecb3b17c3dea3d15c1df537a.png", monogram: "CS2", appId: "1158877933042143272" },
  { id: "hl3", label: "Half-Life 3", title: "Half-Life 3", line1: "Source 2 Engine Test", line2: "Campaign / Xen Citadel", platform: "pc", artwork: null, monogram: "HL3", appId: "1440139778141196421" },
];
export const LARP_PLATFORM_LABELS: Record<LarpPlatform, string> = { ps5: "PlayStation 5", xbox: "Xbox Series X|S", pc: "PC" };
export const LARP_TIME_CHIPS = [{ id: "live", label: "Live", hours: 0 }, { id: "2h", label: "+2h", hours: 2 }, { id: "12h", label: "+12h", hours: 12 }, { id: "100h", label: "+100h", hours: 100 }] as const;
export type LarpTimeChip = (typeof LARP_TIME_CHIPS)[number]["id"];
export const FAQ_ITEMS = [
  { question: "Does LunarQuest need the game installed?", answer: "No. LunarQuest starts a lightweight native runner with the executable name and window title Discord already detects. The game client is not downloaded, installed, or launched." },
  { question: "Does it read, request, or transmit my Discord token?", answer: "No. Presence is written to the local Discord IPC socket or named pipe. There is no token, password, cookie, session handoff, or account login. The edge API has no endpoint that accepts credentials." },
  { question: "How do I fix the macOS damaged app warning?", answer: "The release is ad-hoc signed and not notarized by Apple. Open System Settings, Privacy & Security, then choose Open Anyway for LunarQuest. The terminal installer is the cleanest path: it verifies SHA-256 and clears the quarantine attribute before installing." },
  { question: "What does Windows SmartScreen show?", answer: "The signed release can still trigger SmartScreen on a new publisher certificate. Choose More info, then Run anyway. The terminal installer verifies SHA-256 and removes the Zone.Identifier mark before launching setup." },
  { question: "How does the Video Shield keep a quest alive?", answer: "The MV3 extension or bookmarklet intercepts visibility events, keeps document.hidden false, mutes audio, and holds playback at 1.0x. Discord still sees wall-clock time. It does not alter quest payloads or timestamps." },
  { question: "Can LARP Studio show a console profile?", answer: "Yes. LunarQuest emits the platform key used by Vesktop and arRPC and attaches a console corner badge for stock Discord clients. The browser playground previews the same presence card without connecting to an account." },
  { question: "What does the leaderboard store?", answer: "Only opt-in public handles, platform category, quest totals, emulated minutes, Orbs, and the favorite game. No Discord IDs, tokens, IP addresses, emails, messages, or filesystem contents are exposed." },
] as const;
export const FOOTER_GROUPS = [
  { title: "Product", links: [{ label: "Workspace", href: "#workspace" }, { label: "LARP Studio", href: "#larp-studio" }, { label: "Video Shield", href: "#video-shield" }, { label: "Architecture", href: "#architecture" }] },
  { title: "Releases", links: [{ label: "Release matrix", href: "#releases" }, { label: "Downloads", href: "/downloads/" }, { label: "Updater manifest", href: "/releases/manifest.json" }, { label: "SHA-256 manifest", href: "/releases/SHA256SUMS.txt" }] },
  { title: "Evidence", links: [{ label: "Leaderboard", href: "#leaderboard" }, { label: "Architecture", href: "#architecture" }, { label: "FAQ", href: "#faq" }, { label: "Legal center", href: "/legal/" }] },
  { title: "Contact", links: [{ label: "Support", href: "https://ko-fi.com/1tslunar" }, { label: "Email", href: "mailto:contact.theraj01@gmail.com" }, { label: "GitHub", href: "https://github.com/The-Lunar-Org/lunarquest" }, { label: "Legal", href: "/legal/" }] },
] as const;
