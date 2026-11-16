export interface GameEntry {
  id: string; // Application ID as string (e.g., "1261405904797044819")
  name: string; // Display Title (e.g. "Space Marine 2")
  executables: Array<{
    name: string; // e.g. "Warhammer 40000 Space Marine 2.exe" or "Lethal Company.app"
    os: "win32" | "darwin" | "linux";
  }>;
  category?: string; // e.g. "RPG", "Shooter", "Action", "Indie"
  questDurationMinutes?: number; // default 15
  iconUrl?: string;
  coverUrl?: string;
  isPopular?: boolean;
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
}

export interface SystemDiagnosticInfo {
  os: string;
  arch: string;
  app_version: string;
  active_processes_count: number;
  discord_running: boolean;
}

export type LegalDocType = "tos" | "privacy" | "eula" | "disclaimer" | "license";
