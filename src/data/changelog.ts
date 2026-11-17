export interface ChangelogItem {
  type: "feat" | "arch" | "ui" | "a11y" | "fix" | "perf" | "security";
  description: string;
}

export interface ReleaseEntry {
  version: string;
  title: string;
  date: string;
  releaseType: "major" | "minor" | "patch";
  summary: string;
  isOrigin?: boolean;
  isLatest?: boolean;
  highlights: ChangelogItem[];
}

export const CURRENT_VERSION = "1.3.1";

export const CHANGELOG_HISTORY: ReleaseEntry[] = [
  {
    version: "1.3.1",
    title: "Game Conflict Detection & Session Lifecycle Hardening",
    date: "November 17, 2026",
    releaseType: "patch",
    isLatest: true,
    summary:
      "Runtime detection of competing game processes, guaranteed cleanup of emulated sessions on quit, an interactive per-catalog executable selector, and a premium UI pass with sliding indicators and spotlight surfaces.",
    highlights: [
      {
        type: "feat",
        description:
          "Added active game conflict detection that scans the OS process table and warns when a real game may override a background Quest runner.",
      },
      {
        type: "feat",
        description:
          "Added a per-game executable selector that restores each title's exact native binary path and filters out invalid launcher entries.",
      },
      {
        type: "arch",
        description:
          "Guaranteed zero orphan emulated processes and empty sandbox folders on quit via a structured exit cleanup pass.",
      },
      {
        type: "arch",
        description:
          "Introduced a structured, cache-first detectable-games registry with a conservative offline fallback for conflict scanning.",
      },
      {
        type: "ui",
        description:
          "Added sliding active indicators to sidebar navigation and segmented controls, plus cursor-tracking spotlight surfaces across catalog and IPC cards.",
      },
      {
        type: "ui",
        description:
          "Rebuilt the Direct IPC surface with a live Discord presence preview, elapsed timer, and vector preset glyphs.",
      },
      {
        type: "fix",
        description:
          "Forced the macOS runner window to paint an opaque dark frame on launch so it is never shown as a blank white surface.",
      },
    ],
  },
  {
    version: "1.3.0",
    title: "Platform-Native Desktop Redesign & Adaptive Motion",
    date: "November 17, 2026",
    releaseType: "minor",
    summary:
      "A platform-native desktop rebuild with adaptive macOS, Windows 11, and Linux window chrome, a unified design-token system, command-first navigation, native dialogs, and a restrained premium motion layer.",
    highlights: [
      {
        type: "arch",
        description:
          "Added reactive OS, desktop environment, theme, accent, contrast, motion, and density detection with a persisted appearance inspector.",
      },
      {
        type: "arch",
        description:
          "Implemented macOS overlay traffic lights and vibrancy, Windows 11 caption controls with Mica fallback, and Linux CSD/SSD plus tiling-WM detection.",
      },
      {
        type: "feat",
        description:
          "Added a universal command palette, platform-aware shortcuts, roving sidebar navigation, and a native macOS application menu.",
      },
      {
        type: "ui",
        description:
          "Rebuilt every workspace and modal around shared accessible primitives, semantic tokens, and native dialog behavior.",
      },
      {
        type: "ui",
        description:
          "Added structural workspace lighting, staggered catalog motion, tactile controls, glass surfaces, and reduced-motion equivalents.",
      },
      {
        type: "ui",
        description:
          "Replaced static marketing mocks with a live interactive four-scene demo: searchable catalog, IPC fields, video controls, and runner state.",
      },
      {
        type: "ui",
        description:
          "Added a live Discord presence preview, animated IPC topology and socket matrix, runner sandbox spawn controls, a video visibility simulator, and an architectural offline ledger state.",
      },
      {
        type: "a11y",
        description:
          "Corrected macOS platform classification, removed synthetic zero-value leaderboard metrics, and resolved WCAG AA contrast and focus issues.",
      },
      {
        type: "fix",
        description:
          "Removed the duplicate current release entry from Version History and normalized release metadata across the timeline.",
      },
    ],
  },
  {
    version: "1.2.1",
    title: "Sequential SemVer Enforcement & Interactive Changelog Hub",
    date: "November 17, 2026",
    releaseType: "patch",
    summary:
      "Strict sequential semantic versioning engine with zero skipped releases, an interactive in-app Changelog modal showing where LunarQuest started, where it is now, and detailed recent update logs.",
    highlights: [
      {
        type: "feat",
        description:
          "Added interactive Changelog Hub accessible from the top navigation bar, footer, and update dialogs.",
      },
      {
        type: "feat",
        description:
          "Enforced strict non-skipping version sequence (1.0.0 through 1.0.9 -> 1.1.0 through 1.1.9 -> 1.2.0 -> 1.2.1).",
      },
      {
        type: "ui",
        description:
          "Clickable version badge in the Navbar with quick-peek release history and milestone progress bar.",
      },
      {
        type: "perf",
        description:
          "Optimized catalog cache reading and bundle hydration across startup sequences.",
      },
    ],
  },
  {
    version: "1.2.0",
    title: "Cyber-Lunar Monochrome Redesign & Production Packaging",
    date: "November 17, 2026",
    releaseType: "minor",
    summary:
      "Ultra-minimalist monochrome aesthetic overhaul, responsive window layouts, mandatory GDPR/EULA onboarding, and direct community support hub.",
    highlights: [
      {
        type: "ui",
        description:
          "Refactored entire interface to sleek cyber-lunar black-and-white glassmorphic styling.",
      },
      {
        type: "feat",
        description:
          "Added First-Run Setup & EULA acceptance modal with persistent compliance verification.",
      },
      {
        type: "feat",
        description:
          "Integrated direct support & game request hub routing directly to Discord server channels.",
      },
      {
        type: "perf",
        description:
          "Packaged multi-platform production binaries including Apple Silicon DMG and Win32 executable.",
      },
    ],
  },
  {
    version: "1.1.9",
    title: "GDPR Art. 6(1)(a) Telemetry Charter & Community Board Foundation",
    date: "November 16, 2026",
    releaseType: "patch",
    summary:
      "Established strict affirmative opt-in telemetry charter complying with EU/California privacy laws, plus Community Leaderboard foundation.",
    highlights: [
      {
        type: "security",
        description:
          "Switched telemetry reporting to strict opt-in default (GDPR Article 6(1)(a) compliance).",
      },
      {
        type: "feat",
        description:
          "Introduced optional anonymous Community Leaderboard for completed quest tracking.",
      },
      {
        type: "ui",
        description:
          "Added explicit telemetry consent toggles and privacy charter access in settings.",
      },
    ],
  },
  {
    version: "1.1.8",
    title: "Dynamic Cloud Quest Feed & Active Campaigns",
    date: "November 16, 2026",
    releaseType: "patch",
    summary:
      "Live synchronization engine fetching promotional Discord campaigns, active partner rewards, and expiration timers.",
    highlights: [
      {
        type: "feat",
        description:
          "Connected live cloud feed for active Discord quests, auto-flagging live promotions.",
      },
      {
        type: "feat",
        description:
          "Added visual 15-minute countdown and expiration badges on active quest cards.",
      },
      {
        type: "fix",
        description:
          "Resolved quest deduplication when multiple campaigns reference the same title.",
      },
    ],
  },
  {
    version: "1.1.7",
    title: "In-App Discord Server Dispatch & Webhook Routing",
    date: "November 16, 2026",
    releaseType: "patch",
    summary:
      "Direct in-app dispatching for user bug reports and game requests directly into Lunar Core Discord support channels.",
    highlights: [
      {
        type: "feat",
        description:
          "Embedded interactive Support / Request modal with direct Discord bot dispatching.",
      },
      {
        type: "security",
        description:
          "Sanitized all client payloads to avoid leaking environment paths or usernames.",
      },
    ],
  },
  {
    version: "1.1.6",
    title: "Quest Completion Audio Chime & Visual Celebration",
    date: "November 16, 2026",
    releaseType: "patch",
    summary:
      "Synthesized Web Audio celebration chime upon reaching the 15-minute milestone, paired with custom particle confetti.",
    highlights: [
      {
        type: "feat",
        description:
          "Synthesized multi-tone harmonic celebration chime on quest milestone completion.",
      },
      {
        type: "ui",
        description:
          "Integrated celebratory particle confetti and milestone celebration state in the Active Quest Bar.",
      },
      {
        type: "ui",
        description:
          "Added one-click mute/unmute audio control in the top navigation bar.",
      },
    ],
  },
  {
    version: "1.1.5",
    title: "Cross-Platform Win32 Named Pipes & Linux Static Musl",
    date: "November 16, 2026",
    releaseType: "patch",
    summary:
      "Direct Discord IPC named pipe implementation for Windows environments and Musl static ELF runner compilation for Linux distros.",
    highlights: [
      {
        type: "feat",
        description:
          "Implemented Windows Named Pipe client (\\\\.\\pipe\\discord-ipc-0 through 9) in native Rust.",
      },
      {
        type: "feat",
        description:
          "Compiled static-pie Musl runner binary for Linux distributions without glibc dependencies.",
      },
      {
        type: "fix",
        description:
          "Added automatic Unix domain socket scanning across TMPDIR and XDG_RUNTIME_DIR.",
      },
    ],
  },
  {
    version: "1.1.4",
    title: "Virtualized Paginated Quest Catalog & Fast Search",
    date: "November 16, 2026",
    releaseType: "patch",
    summary:
      "High-performance pagination and instant multi-field search allowing smooth navigation through 25,000+ games without DOM freezing.",
    highlights: [
      {
        type: "perf",
        description:
          "Implemented 24-item paginated grid with instant page jumping and zero-lag rendering.",
      },
      {
        type: "feat",
        description:
          "Added instant search across title, client application ID, aliases, and executable filenames.",
      },
      {
        type: "ui",
        description:
          "Added quick filter pills for All Titles, Popular Quests, macOS (.app), Windows (.exe), and Linux.",
      },
    ],
  },
  {
    version: "1.1.3",
    title: "Live Discord CDN App Icon Resolution Pipeline",
    date: "November 15, 2026",
    releaseType: "patch",
    summary:
      "Real-time icon extraction mapping Discord icon hashes directly to official CDN assets with graceful offline fallbacks.",
    highlights: [
      {
        type: "feat",
        description:
          "Integrated Discord CDN image pipeline (https://cdn.discordapp.com/app-icons/{id}/{hash}.png).",
      },
      {
        type: "ui",
        description:
          "Added styled cyber-lunar gamepad placeholder icons for games lacking remote hashes.",
      },
      {
        type: "fix",
        description:
          "Added image error boundary to prevent broken image badges on slow connections.",
      },
    ],
  },
  {
    version: "1.1.2",
    title: "Multi-Executable Selector & Cross-Platform Fallbacks",
    date: "November 15, 2026",
    releaseType: "patch",
    summary:
      "Dedicated multi-binary inspector modal allowing users to pick from any registered executable for a title with platform tags.",
    highlights: [
      {
        type: "feat",
        description:
          "Added Executable Selector Modal showing every binary path, launcher flag, and OS tag.",
      },
      {
        type: "feat",
        description:
          "Implemented automated cross-platform fallback (e.g. Windows .exe emulation on macOS/Linux).",
      },
      {
        type: "fix",
        description:
          "Cleaned leading arguments and subdirectories (e.g. _retail_/wow.exe, >javaw.exe).",
      },
    ],
  },
  {
    version: "1.1.1",
    title: "Detectable Games Offline Caching & Instant Startup",
    date: "November 15, 2026",
    releaseType: "patch",
    summary:
      "Cached remote Discord detectable database to disk to eliminate network latency on subsequent application boots.",
    highlights: [
      {
        type: "perf",
        description:
          "Implemented local JSON disk caching in the OS app data directory for instant bootup.",
      },
      {
        type: "feat",
        description:
          "Added manual 'Sync Full Library' trigger with animated sync indicator and toast status.",
      },
    ],
  },
  {
    version: "1.1.0",
    title: "25,000+ Game Library Integration (markterence/discord-quest-completer)",
    date: "November 15, 2026",
    releaseType: "minor",
    summary:
      "Integrated the complete 25,296-title detectable games directory powered by the markterence/discord-quest-completer mirror and Discord API.",
    highlights: [
      {
        type: "feat",
        description:
          "Integrated the markterence/discord-quest-completer GitHub mirror (detectable.json).",
      },
      {
        type: "feat",
        description:
          "Supported all 25,296 detectable titles across Steam, Epic Games, Battle.net, Riot, and indie stores.",
      },
      {
        type: "feat",
        description:
          "Expanded popular quest presets from 14 to 46+ verified top multiplayer games.",
      },
    ],
  },
  {
    version: "1.0.9",
    title: "Fast Local IPC Socket Reconnection & Fault Tolerance",
    date: "November 14, 2026",
    releaseType: "patch",
    summary:
      "Resilient socket reconnection handler that gracefully recovers when the Discord desktop client restarts.",
    highlights: [
      {
        type: "fix",
        description:
          "Added non-blocking retry loop for local IPC socket reconnection on Discord restart.",
      },
      {
        type: "fix",
        description:
          "Prevented orphaned Unix domain sockets from hanging the main process loop.",
      },
    ],
  },
  {
    version: "1.0.8",
    title: "Rich Presence Activity Framing & Start Timestamps",
    date: "November 14, 2026",
    releaseType: "patch",
    summary:
      "Standardized Rich Presence opcode framing with accurate elapsed timestamps and runner process PID validation.",
    highlights: [
      {
        type: "feat",
        description:
          "Emitted SET_ACTIVITY opcode with synchronized UNIX start timestamps.",
      },
      {
        type: "security",
        description:
          "Cross-referenced runner PID to confirm process validity before broadcasting presence.",
      },
    ],
  },
  {
    version: "1.0.7",
    title: "Multi-Process Lifecycle & PID Termination Engine",
    date: "November 14, 2026",
    releaseType: "patch",
    summary:
      "Enhanced process termination using exact OS PID signals (SIGTERM/SIGKILL) and Win32 taskkill commands.",
    highlights: [
      {
        type: "fix",
        description:
          "Switched process stopping to exact runner PID termination instead of relying solely on name matching.",
      },
      {
        type: "feat",
        description:
          "Added active game records registry in thread-safe Mutex state.",
      },
    ],
  },
  {
    version: "1.0.6",
    title: "Comprehensive Regulatory & Compliance Suite",
    date: "November 13, 2026",
    releaseType: "patch",
    summary:
      "Added in-app legal viewer with Terms of Service, Privacy Policy, End User License Agreement, and Legal Disclaimer.",
    highlights: [
      {
        type: "feat",
        description:
          "Implemented comprehensive LegalDocsModal with tabbed document viewer.",
      },
      {
        type: "security",
        description:
          "Published zero-credential guarantee and closed-source proprietary IP documentation.",
      },
    ],
  },
  {
    version: "1.0.5",
    title: "High-Resolution Assets & Emblem Pipeline",
    date: "November 13, 2026",
    releaseType: "patch",
    summary:
      "Created original vectorized SVG lunar emblems, app icons, and glassmorphic favicon packaging.",
    highlights: [
      {
        type: "ui",
        description:
          "Added pure vector LunarLogo component in code with configurable sizing and glow.",
      },
      {
        type: "ui",
        description:
          "Created production ICNS and ICO multi-resolution desktop icons.",
      },
    ],
  },
  {
    version: "1.0.4",
    title: "Live System Diagnostics & Discord Status Monitoring",
    date: "November 13, 2026",
    releaseType: "patch",
    summary:
      "Added Diagnostics tab inspecting host OS architecture, running Discord processes, and active emulated instances.",
    highlights: [
      {
        type: "feat",
        description:
          "Integrated sysinfo crate into Rust backend to detect local Discord process health.",
      },
      {
        type: "ui",
        description:
          "Built SystemDiagnostics view with one-click refresh and system telemetry.",
      },
    ],
  },
  {
    version: "1.0.3",
    title: "Custom Game Emulation Engine",
    date: "November 12, 2026",
    releaseType: "patch",
    summary:
      "Allowed users to add any Discord Application ID and arbitrary executable name with one click.",
    highlights: [
      {
        type: "feat",
        description:
          "Implemented Add Custom Game modal with automatic multi-OS binary name generation.",
      },
      {
        type: "feat",
        description:
          "Supported custom binary sandboxing under isolated app data directory paths.",
      },
    ],
  },
  {
    version: "1.0.2",
    title: "macOS .app Bundle Construction & Permissions Hardening",
    date: "November 12, 2026",
    releaseType: "patch",
    summary:
      "Constructed native macOS app bundles with Info.plist metadata and 0o755 executable permissions for macOS LaunchServices.",
    highlights: [
      {
        type: "feat",
        description:
          "Generated Contents/Info.plist and Contents/MacOS bundle hierarchy dynamically.",
      },
      {
        type: "fix",
        description:
          "Set executable POSIX permissions (0o755) to prevent gatekeeper launch failures.",
      },
    ],
  },
  {
    version: "1.0.1",
    title: "Process Table Detection & Socket Path Resolution",
    date: "November 11, 2026",
    releaseType: "patch",
    summary:
      "Fixed process table detection matching and resolved Discord Unix IPC socket path discovery across custom environments.",
    highlights: [
      {
        type: "fix",
        description:
          "Aligned emulated binary names with exact filenames Discord scans in the process table.",
      },
      {
        type: "fix",
        description:
          "Added iterative socket discovery across discord-ipc-0 through discord-ipc-9.",
      },
    ],
  },
  {
    version: "1.0.0",
    title: "Genesis Release: Dual-Engine Quest Companion",
    date: "November 10, 2026",
    releaseType: "major",
    isOrigin: true,
    summary:
      "Where it all began: LunarQuest launched as a desktop companion emulating game presence via OS process emulation and direct Discord IPC socket.",
    highlights: [
      {
        type: "feat",
        description:
          "Dual-engine architecture: OS process table emulation + local Discord IPC client.",
      },
      {
        type: "feat",
        description:
          "Live 15-minute quest countdown timer with active progress bar.",
      },
      {
        type: "feat",
        description:
          "Initial verified catalog of 14 popular Discord Quest games.",
      },
      {
        type: "feat",
        description:
          "Zero credentials required — fully local with zero external analytics.",
      },
      {
        type: "feat",
        description:
          "Cross-platform support for macOS (Apple Silicon/Intel), Windows, and Linux.",
      },
    ],
  },
];
