/**
 * Wire types for the Mission Control admin API.
 * Shapes mirror the D1 rows returned by `cloudflare-web/functions/lib/admin-api.js`.
 */

export interface MemberRow {
  id: string;
  deviceLabel: string;
  platform: string;
  clientVersion: string;
  status: string;
  totalQuests: number;
  totalMinutes: number;
  totalOrbs: number;
  favoriteGame: string;
  lastActiveAt: string;
  riskScore: number;
  flagged: boolean;
  lastEventAt: string;
  banMode: string;
  moderationStatus: string;
  deviceHash: string;
  networkHash: string;
  hwidHash: string;
  hwidChallengePending: boolean;
  isApproved?: boolean;
}

export interface BanRow {
  id: string;
  member_id: string;
  device_hash: string;
  network_hash: string;
  hwid_hash: string;
  mode: string;
  reason: string;
  expires_at: string;
  active: number;
  created_by: string;
  created_at: string;
}

export interface AbuseFlagRow {
  id: string;
  member_id: string;
  user_id: string;
  device_hash: string;
  network_hash: string;
  kind: string;
  detail: string;
  risk_score: number;
  resolved: number;
  created_at: string;
}

export interface AuditRow {
  id: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
  ip_hash: string;
  created_at: string;
}

export interface SupportRow {
  id: string;
  ticket_id: string;
  type: string;
  title: string;
  description: string;
  contact: string;
  platform: string;
  arch: string;
  application_id: string;
  executable_name: string;
  status: string;
  created_at: string;
  updated_at: string;
  diagnostics_json?: string;
  client_version?: string;
  release_channel?: string;
  attachment_count?: number;
}

export interface SupportAttachment {
  id: string;
  file_name: string;
  mime_type: string;
  byte_size: number;
  width: number;
  height: number;
  created_at: string;
}

export interface SupportNoteRow {
  id: string;
  ticket_id: string;
  author: string;
  body: string;
  created_at: string;
}

export interface CampaignRow {
  id: string;
  name: string;
  category: string;
  quest_title: string;
  quest_duration_minutes: number;
  quest_reward: string;
  executables_json: string;
  icon_url: string;
  icon_hash: string;
  is_popular: number;
  is_live: number;
  task_type: string;
  starts_at: string;
  ends_at: string;
  updated_at: string;
}

export interface ConfigShape {
  pauseIngestion: boolean;
  pauseSupport: boolean;
  disableSupportUploads: boolean;
  strictAutoShadowban: boolean;
  appVersion: string;
  installerVersion: string;
  channel: string;
  catalogVerifiedAt: string;
  catalogChecksum: string;
}

export interface TrendPoint {
  day: string;
  quests: number;
  minutes: number;
  orbs: number;
  joined: number;
}

export interface OverviewResponse {
  success: boolean;
  latencyMs: number;
  config: ConfigShape;
  stats: {
    totalMembers: number;
    desktopMembers: number;
    extensionMembers: number;
    totalQuests: number;
    totalMinutes: number;
    totalHours: number;
    totalOrbs: number;
    activeNow: number;
    activeDevices24h?: number;
    completions24h?: number;
  };
  platforms?: {
    macos: number;
    windows: number;
    linux: number;
    other: number;
  };
  versions?: Array<{
    version: string;
    count: number;
  }>;
  counts: {
    members: number;
    events: number;
    support: number;
    openSupport: number;
    banned: number;
    bans: number;
    flagged: number;
    campaigns: number;
  };
  trends: TrendPoint[];
}

export interface GitHubTelemetryResponse {
  success: boolean;
  repo: {
    fullName: string;
    url: string;
    stars: number;
    forks: number;
    watchers: number;
    openIssues: number;
    license: string;
    pushedAt: string | null;
    isPrivate: boolean;
  };
  recentForks: Array<{
    fullName: string;
    url: string;
    owner: string;
    avatarUrl: string;
    stars: number;
    pushedAt: string;
    createdAt: string;
  }>;
  releases: Array<{
    tag: string;
    name: string;
    url: string;
    publishedAt: string;
    downloads: number;
  }>;
}

export interface MemberDetailResponse {
  success: boolean;
  member: MemberRow;
  telemetry: {
    riskScore: number;
    flagged: boolean;
    lastEventAt: string;
    orbs1h: number;
    updatedAt: string;
  };
  questsPerDay: string;
  bans: BanRow[];
  flags: AbuseFlagRow[];
}

export interface MemberEventRow {
  id: string;
  game_id: string;
  game_name: string;
  quest_title: string;
  method: string;
  duration_minutes: number;
  orbs_earned: number;
  completed_at: string;
}

export interface ModerationRow {
  id: string;
  display_name: string;
  platform: string;
  total_quests: number;
  total_minutes: number;
  total_orbs: number;
  last_active_at: string;
  active_days: number;
  risk_score: number;
  flagged: number;
  open_flags: number;
  moderation_status: string;
  moderation_reason: string;
  heuristics: string[];
}

export interface SupportDetailResponse {
  success: boolean;
  ticket: SupportRow;
  notes: SupportNoteRow[];
  attachments: SupportAttachment[];
}

export interface ReleaseConfigShape {
  betaVersion: string;
  betaPublishedAt: string;
  betaRolloutPct: number;
  betaGateSha: string;
  stableVersion: string;
  stableRolloutPct: number;
  minSupportedVersion: string;
  requireSignatures: boolean;
}

export interface UpdateStatRow {
  channel: string;
  outcome: string;
  count: number;
}

export interface ReleaseShape {
  success: boolean;
  appVersion: string;
  installerVersion: string;
  channel: string;
  catalogVerifiedAt: string;
  catalogChecksum: string;
  releaseConfig?: ReleaseConfigShape;
  channels?: {
    stable: { version: string; rolloutPct: number };
    beta: {
      version: string;
      publishedAt: string;
      rolloutPct: number;
      gateSha: string;
      deviceCount: number;
      openBugs: number;
    };
  };
  updateStats?: UpdateStatRow[];
}

export interface CatalogResponse {
  success: boolean;
  activeQuests: number;
  verifiedAt: string;
  checksum: string;
  campaigns: CampaignRow[];
}
