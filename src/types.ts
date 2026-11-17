export type ViewId =
  | "catalog"
  | "video"
  | "leaderboard"
  | "ipc"
  | "runners"
  | "diagnostics";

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
  iconUrl?: string | null;
  coverUrl?: string | null;
  icon_hash?: string | null;
  cover_image_hash?: string | null;
  aliases?: string[];
  themes?: string[];
  isPopular?: boolean;
  isLiveQuest?: boolean;
  questReward?: string;
}

export interface ActiveGameRecord {
  app_id: number;
  game_name: string;
  exec_name: string;
  bundle_path: string;
  launched_at: number;
  /** PID of the spawned runner process — used as the Discord IPC activity PID */
  runner_pid: number;
}

export interface DiscordIpcStatus {
  is_connected: boolean;
  active_client_id: string | null;
  socket_path: string | null;
  last_error: string | null;
  available_slots?: number[] | null;
}

export interface SystemDiagnosticInfo {
  os: string;
  arch: string;
  app_version: string;
  active_processes_count: number;
  discord_running: boolean;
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
