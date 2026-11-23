export type ViewId =
  | "catalog"
  | "video"
  | "larp"
  | "runners"
  | "leaderboard"
  | "diagnostics"
  | "guide";

export type LarpPlatform = "desktop" | "ps5" | "xbox" | "ps4";

export interface LarpButton {
  label: string;
  url: string;
}

export interface LarpProfile {
  id: string;
  name: string;
  platform?: LarpPlatform;
  appId: string;
  activityName?: string;
  activityType: 0 | 2 | 3 | 5; // 0 = Playing, 2 = Listening to, 3 = Watching, 5 = Competing in
  details: string;
  state: string;
  largeImage: string;
  largeText: string;
  smallImage: string;
  smallText: string;
  timeMode: "elapsed" | "backdated" | "countdown" | "off";
  backdateHours: number;
  backdateMinutes: number;
  countdownMinutes: number;
  partyEnabled: boolean;
  partyCurrent: number;
  partyMax: number;
  buttonsEnabled: boolean;
  button1: LarpButton;
  button2Enabled: boolean;
  button2: LarpButton;
  dualMode: boolean; // Also spawn native sandbox runner
  execName?: string;
  dynamicProgressionEnabled?: boolean;
  progressionSpeed?: "realistic" | "fast";
  autoRotateMaps?: boolean;
  autoSyncRiot?: boolean;
}

export interface GameExecutable {
  name: string; // e.g. "Warhammer 40000 Space Marine 2.exe" or "Lethal Company.app"
  os: "win32" | "darwin" | "linux" | string;
  is_launcher?: boolean;
}

export interface GameEntry {
  id: string; // Application ID as string (e.g., "1261405904797044819")
  name: string; // Display Title (e.g. "Space Marine 2")
  executables: GameExecutable[];
  category?: string; // e.g. "RPG", "Shooter", "Action", "Indie"
  questDurationMinutes?: number; // default 15
  /** Per-entry override in seconds; 0 means continuous until stopped. */
  questDurationSeconds?: number;
  isCustom?: boolean;
  iconUrl?: string | null;
  coverUrl?: string | null;
  icon_hash?: string | null;
  cover_image_hash?: string | null;
  aliases?: string[];
  themes?: string[];
  isPopular?: boolean;
  isLiveQuest?: boolean;
  questReward?: string;
  questTitle?: string;
  /** Discord campaign/quest snowflake when the feed publishes one. */
  campaignId?: string | null;
  taskType?: "desktop" | "video" | "activity" | "in-app" | string;
  endsAt?: string | number | null;
  startsAt?: string | number | null;
  source?: "discordquest" | "community" | "builtin";
  communityVerified?: boolean;
  iconHash?: string | null;
  /** Presence-only profile (browsers). Never opens a Discord IPC activity. */
  processOnly?: boolean;
}

export interface ActiveGameRecord {
  app_id: number;
  game_name: string;
  exec_name: string;
  bundle_path: string;
  launched_at: number;
  /** PID of the spawned runner process — used as the Discord IPC activity PID */
  runner_pid: number;
  /** 0 means continuous until stopped. */
  duration_seconds?: number;
}

export interface DiscordIpcStatus {
  is_connected: boolean;
  active_client_id: string | null;
  socket_path: string | null;
  last_error: string | null;
  available_slots?: number[] | null;
}

export interface DiscordClientInfo {
  id: string;
  name: string;
  /** "native" for stock clients, "wrapper" for arRPC web wrappers. */
  kind: "native" | "wrapper" | string;
  arpc: boolean;
  running: boolean;
  process: string | null;
  path: string | null;
  mods: string[];
  /** Display label, e.g. `Discord + BetterDiscord` or `Vesktop (arRPC)`. */
  label: string;
}

export interface DiscordClientReport {
  clients: DiscordClientInfo[];
  nativeRunning: boolean;
  wrapperRunning: boolean;
  anyRunning: boolean;
  arpcSocketAvailable: boolean;
  arpcPorts: number[];
  availableSlots: number[];
  summary: string;
  activeClientId: string | null;
}

export interface SystemDiagnosticInfo {
  os: string;
  arch: string;
  app_version: string;
  active_processes_count: number;
  discord_running: boolean;
  discord_client_label?: string;
  discord_clients?: DiscordClientInfo[];
  arpc_ports?: number[];
  arpc_bridge?: boolean;
}

export interface GameConflict {
  game_id: string | null;
  game_name: string;
  executable: string;
  is_foreground: boolean;
}

export interface IpcFallbackRecord {
  app_id: string;
  game_name: string;
  started_at: number;
  /** 0 means continuous until stopped. */
  duration_seconds?: number;
}

export interface AppSettings {
  questDurationSeconds: number;
  customRegistryUrl: string | null;
  autoSyncRegistry: boolean;
  /** Safe Pace Mode (default on): one active session, natural jitter, and queue cooldowns. */
  safePace: boolean;
  machineUsername?: string | null;
  leaderboardOptIn?: boolean;
  soundEnabled?: boolean;
  theme?: string;
  density?: string;
  deviceId?: string | null;
  erasureToken?: string | null;
  onboardingAccepted?: boolean;
  /** Static legal-policy version, independent of the application version. */
  onboardingPolicyVersion?: string | null;
  /** Update feed: stable (default) or public beta. Both consume the same signed binaries. */
  releaseChannel?: "stable" | "beta";
  /** Native runner HUD: auto (default), minimal, themed, animated, or frameless card. */
  runnerOverlay?: "auto" | "minimal" | "themed" | "animated" | "card";
}

export interface CustomGameRecord {
  id: string;
  name: string;
  executables: GameExecutable[];
  questDurationSeconds: number | null;
  category: string | null;
}

export interface UserState {
  schemaVersion: number;
  pinnedGameIds: string[];
  customGames: CustomGameRecord[];
  ledger: LedgerEntry[];
}

export interface LedgerEntry {
  key: string;
  appId: string;
  gameName: string;
  completedAt: number;
  durationMinutes: number;
  orbs: number;
}

export interface LedgerSummary {
  totalQuests: number;
  totalMinutes: number;
  totalOrbs: number;
  entries: LedgerEntry[];
}

export interface InstalledGameCandidate {
  name: string;
  path: string;
  os: string;
}

export interface CatalogImportReport {
  imported: number;
  custom: number;
  totalCatalog: number;
  path: string;
}

export interface DetectableGame {
  id: string;
  name: string;
  aliases: string[];
  executables: GameExecutable[];
  icon_hash?: string | null;
  cover_image_hash?: string | null;
  themes?: string[] | null;
}

export type LegalDocType = "tos" | "privacy" | "charter" | "eula" | "disclaimer" | "license";

export interface LeaderboardUser {
  id: string;
  displayName: string;
  totalQuests: number;
  totalMinutes: number;
  totalOrbs: number;
  platform: "Desktop" | "Extension";
  favoriteGame: string;
  rank?: number;
}

export interface CommunityLeaderboardStats {
  totalUsers: number;
  desktopRunners: number;
  extensionUsers: number;
  totalQuests: number;
  totalHours: number;
  totalOrbs: number;
  activeNow: number;
}
