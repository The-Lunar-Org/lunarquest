export interface ChangelogItem {
  type: "feat" | "arch" | "ui" | "a11y" | "legal" | "fix" | "perf" | "security" | "web" | "ext";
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

export { CURRENT_VERSION } from "./version";

export const CHANGELOG_HISTORY: ReleaseEntry[] = [
  {
    version: "4.0.2",
    title: "Stranger Than Heaven Executable & Feed Metadata Fix",
    date: "December 27, 2026",
    releaseType: "patch",
    isLatest: true,
    summary:
      "Adds Discord's canonical stranger than heaven.exe alongside strangerthanheaven.exe and preserves verified executables and metadata from remote quest feeds.",
    highlights: [
      {
        type: "fix",
        description:
          "Updated fetch_feed() and merge_quests() in active_quests.rs to parse and preserve validated executables, source, communityVerified, isPromoted, and category from remote JSON feeds.",
      },
      {
        type: "feat",
        description:
          "Added stranger than heaven.exe (win32) alongside strangerthanheaven.exe for STRANGER THAN HEAVEN (1515195453799665706) in data/active-quests.json.",
      },
    ],
  },
  {
    version: "4.0.1",
    title: "Background Completion Chime Fix",
    date: "December 21, 2026",
    releaseType: "patch",
    summary:
      "Fixes quest completion chimes not playing while minimized or hidden by adding a native OS audio fallback, and includes strangerthanheaven.exe for the STRANGER THAN HEAVEN community quest.",
    highlights: [
      {
        type: "fix",
        description:
          "Added native Rust command play_completion_chime (afplay on macOS, SystemSounds on Windows, paplay on Linux) so completion audio fires even when the WebView is suspended.",
      },
      {
        type: "feat",
        description:
          "Added strangerthanheaven.exe (win32) for STRANGER THAN HEAVEN PROLOGUE DEMO QUEST in data/active-quests.json.",
      },
    ],
  },
  {
    version: "4.0.0",
    title: "Evergreen Quest Patch Feed & New Quest Added",
    date: "December 21, 2026",
    releaseType: "major",
    summary:
      "Adds a permanent GitHub raw quest patch feed so new quests deploy to every app without rebuilding, renames Live Quests to New Quest Added with a 30-day filter, and removes the Activity Quests nav tab.",
    highlights: [
      {
        type: "feat",
        description:
          "Added permanent GITHUB_FEED_URL (raw.githubusercontent.com/The-Lunar-Org/lunarquest/main/data/active-quests.json) so pushing new quests updates all apps with no rebuild required.",
      },
      {
        type: "ui",
        description:
          "Renamed Live Quests to New Quest Added with an automatic 30-day archive filter into All Games.",
      },
      {
        type: "ui",
        description: "Removed the deprecated Activity Quests item from the sidebar navigation.",
      },
    ],
  },
  {
    version: "3.0.1",
    title: "Community Quest Update — STRANGER THAN HEAVEN",
    date: "December 20, 2026",
    releaseType: "patch",
    summary:
      "Community update adding the STRANGER THAN HEAVEN Prologue Demo Quest (SEGA) to the built-in offline quest lineup.",
    highlights: [
      {
        type: "feat",
        description:
          "Added STRANGER THAN HEAVEN PROLOGUE DEMO QUEST (promoted by SEGA, 700 Orbs, 15 min, ends 2027-01-01) as a community-verified entry in data/active-quests.json.",
      },
    ],
  },
  {
    version: "3.0.0",
    title: "Final Official Release & End-of-Life Retirement",
    date: "December 4, 2026",
    releaseType: "major",
    summary:
      "Final unified official release for Windows, Linux, and macOS. LunarQuest is officially retired at v3.0.0; any subsequent updates or builds come solely from community maintainers.",
    highlights: [
      {
        type: "arch",
        description:
          "Unified v3.0.0 release across Windows, Linux, and macOS, delivering parity for Windows and Linux builds that missed v2.1.5.",
      },
      {
        type: "legal",
        description:
          "LunarQuest is officially retired at v3.0.0. No further official updates, patches, or support will be issued by The Lunar Org.",
      },
      {
        type: "legal",
        description:
          "Any future updates or forks come from independent community contributors; verify source code, SHA-256 checksums, and signatures before running third-party builds.",
      },
    ],
  },
  {
    version: "2.1.3",
    title: "Active Session & Runner HUD Fixes",
    date: "November 28, 2026",
    releaseType: "patch",
    summary:
      "The Orbit deck now features the live session, the presence timer ticks with real elapsed time, and the native runner HUD gets a denser layout with a mark tile and a large remaining-time readout.",
    highlights: [
      {
        type: "fix",
        description:
          "The active native or IPC session is now the featured quest, labelled In session with a Stop session action, instead of a different live campaign.",
      },
      {
        type: "fix",
        description:
          "Rich Presence and the active-session row resolve the game icon/initials for custom games, and Elapsed shows a real ticking duration instead of 'active'.",
      },
      {
        type: "fix",
        description:
          "The runner HUD now uses a mark tile, a large remaining-time readout, and a subtle pulse instead of the stray scan band.",
      },
      {
        type: "fix",
        description:
          "Disabled Queue all explains why it is unavailable when the only live quest is already running.",
      },
      {
        type: "fix",
        description:
          "Build copies are unregistered from LaunchServices so Open With shows one LunarQuest icon.",
      },
    ],
  },
  {
    version: "2.1.2",
    title: "Runner Overlay, Presence & Orbit Fixes",
    date: "November 28, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "The native session window now reflects the selected overlay style, Discord Rich Presence carries the game artwork, and the Orbit layout no longer lets the command dock cover primary controls.",
    highlights: [
      {
        type: "fix",
        description:
          "Auto no longer collapses to Themed: it resolves to Animated on machines with 8+ logical cores and Themed otherwise.",
      },
      {
        type: "fix",
        description:
          "The Runner Sandbox test-spawn now passes the selected overlay style and reports the concrete style applied.",
      },
      {
        type: "fix",
        description:
          "Native and IPC-fallback Rich Presence now send the validated 512px game icon and game name, so Discord shows the banner and logo.",
      },
      {
        type: "fix",
        description:
          "The Orbit command dock sits in the workspace flow instead of covering Start/Begin buttons, and view changes reset the workspace scroll.",
      },
      {
        type: "fix",
        description:
          "The featured quest card keeps its category/end-date subtitle, uses the right half for artwork, and switches the queue button to Stop queue while a queue is running.",
      },
      {
        type: "fix",
        description:
          "Visual-first no longer hides functional errors, notices, conflict details, or Setup Guide instructions.",
      },
      {
        type: "fix",
        description:
          "Build copies are unregistered from LaunchServices so Open With shows one LunarQuest icon.",
      },
      {
        type: "ui",
        description:
          "Animated adds a slow scan line and the active rail destination no longer leaves a tooltip covering the page.",
      },
    ],
  },
  {
    version: "2.1.1",
    title: "Orbit Interaction & Security Fixes",
    date: "November 28, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Starting a quest from the full catalog now returns to the Orbit deck, single-quest decks use the full width, and deck/catalog transitions and the presence timer are corrected. This build also closes the admin, legacy telemetry, signature-enforcement, and release-staging gaps found in the security review.",
    highlights: [
      {
        type: "security",
        description:
          "Mission Control now verifies the signed admin session (HMAC, UA binding, epoch, idle timeout, revocation) instead of only checking that a cookie exists.",
      },
      {
        type: "security",
        description:
          "The legacy /api/telemetry/quest-complete path now requires the same signed request and single-use server session as v2/quest-events.",
      },
      {
        type: "security",
        description:
          "Missing or old client versions can no longer skip Ed25519 signing or the minimum-version gate; registered device keys are pinned against replacement.",
      },
      {
        type: "security",
        description:
          "Temporary bans now expire, IPv6 network identities collapse to their /64, support proofs and HWID challenges are single-use, and the macOS updater refuses a stale app bundle.",
      },
      {
        type: "fix",
        description:
          "Starting a native or IPC quest from Browse catalog returns to the Orbit deck automatically and scrolls the workspace back to the top.",
      },
      {
        type: "fix",
        description:
          "A single live quest now gets a full-width featured card instead of leaving a large empty stack beside it.",
      },
      {
        type: "fix",
        description:
          "The presence panel normalises the session timestamp, so Elapsed shows the real duration (or active) instead of a dash.",
      },
      {
        type: "fix",
        description:
          "Opening the full catalog and returning to the deck both reset the workspace scroll position.",
      },
    ],
  },
  {
    version: "2.1.0",
    title: "Orbit Beta — Layout, Deck & Visual Mode",
    date: "November 28, 2026",
    releaseType: "minor",
    isLatest: false,
    summary:
      "Introduces the optional Orbit beta layout, a visual catalog deck, an accent-and-finish studio, and a visual-first pass across every screen. Classic remains the default and every feature stays available.",
    highlights: [
      {
        type: "feat",
        description:
          "Optional Orbit layout (beta): floating rail, compact top strip and command dock. Classic remains the default, with a beta notice and one-click return.",
      },
      {
        type: "feat",
        description:
          "Orbit opens on a catalog deck: featured live quest, mini quests, rich presence, up-next queue and telemetry, with the full filtered catalog one click away.",
      },
      {
        type: "ui",
        description:
          "Appearance adds eight accent presets, the system accent, any custom colour and six finishes derived across surfaces, buttons, glows and charts.",
      },
      {
        type: "ui",
        description:
          "Visual-first Orbit: secondary prose and long technical blocks collapse, while icons, game art, labels, values and controls carry the layout.",
      },
      {
        type: "ui",
        description:
          "Video Quests gains icon capability/export tiles, Runners keeps its schematic cards and detection rail, and Diagnostics keeps topology, sockets and stats.",
      },
      {
        type: "fix",
        description:
          "Orbit notices are compact, and both layouts share the same sessions, IPC fallback, pinned queue, settings and updater.",
      },
    ],
  },
  {
    version: "2.0.13",
    title: "Orbit Catalog Deck",
    date: "November 28, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Brings the Orbit catalog deck into the app: a featured live quest, two mini quests, rich presence, up-next queue and telemetry, with the complete filtered catalog one click away.",
    highlights: [
      {
        type: "feat",
        description:
          "Orbit now opens on a real deck: a featured live campaign with game art, two mini quests, rich presence, up-next queue and telemetry, all driven by the live app state.",
      },
      {
        type: "ui",
        description:
          "The featured and mini tiles use real Discord game icons with blurred art washes, accent gradients and the editorial display face, instead of placeholder monograms.",
      },
      {
        type: "feat",
        description:
          "Browse catalog opens the complete filtered catalog — search, lifecycle filters, custom games, pinning, executable pickers and queue controls — and returns to the deck with one click.",
      },
      {
        type: "fix",
        description:
          "The deck reads the same live feed, active sessions, IPC fallback, pinned queue and completion records as Classic, so starting and stopping stay in sync across both layouts.",
      },
      {
        type: "a11y",
        description:
          "Every deck action keeps its accessible label and tooltip, and the layout continues to respect reduced motion, high contrast, density and text scale.",
      },
    ],
  },
  {
    version: "2.0.12",
    title: "Orbit Beta Layout & Accent Studio",
    date: "November 28, 2026",
    releaseType: "minor",
    isLatest: false,
    summary:
      "Adds an optional Orbit layout (beta) with a floating rail, top strip and command dock, a full accent-and-finish studio, and a calmer Geist-based surface system. Classic stays the default; Orbit can be enabled from Appearance and switched back at any time.",
    highlights: [
      {
        type: "feat",
        description:
          "New optional Orbit shell (beta): floating icon rail, compact top strip and a bottom command dock. Classic remains the default layout.",
      },
      {
        type: "ui",
        description:
          "Appearance now includes an accent colour picker with eight presets, the system accent, any custom colour, and six finishes (Solid, Haze, Aurora, Bloom, Ember, Mono).",
      },
      {
        type: "ui",
        description:
          "Typography and surfaces refreshed with Geist / Geist Mono, softer radii, calmer panels, accent-tinted surfaces and improved card headers.",
      },
      {
        type: "a11y",
        description:
          "Accent ink is contrast-computed automatically, and the existing high-contrast, reduced-motion, text-scale and density controls continue to apply in both layouts.",
      },
      {
        type: "arch",
        description:
          "Layout choice is stored locally with the rest of Appearance. Both layouts share the same views, settings, data and shortcuts, so no feature is lost when switching.",
      },
      {
        type: "fix",
        description:
          "Orbit is explicitly labelled beta in the UI and shows a one-time notice with a direct Use Classic action while the layout is being refined.",
      },
    ],
  },
  {
    version: "2.0.11",
    title: "Changelog Timeline Fix & Release Polish",
    date: "November 28, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Fixes the floating Latest control remaining visible at the top of the animated changelog after opening or changing filters, and packages the complete 2.0.10 runner and changelog work into a fresh signed build.",
    highlights: [
      {
        type: "fix",
        description:
          "The changelog now resets to the newest release and hides the floating Latest control whenever it opens or the search/release filter changes.",
      },
      {
        type: "ui",
        description:
          "Timeline scroll state is reset on every filter change, so filtered lists always begin at the top with accurate floating-control state.",
      },
      {
        type: "arch",
        description:
          "All platforms are rebuilt from the final source commit so the changelog fix ships in the signed macOS, Windows, and Linux artifacts.",
      },
    ],
  },
  {
    version: "2.0.10",
    title: "Runner Card Themes & Animated Changelog Timeline",
    date: "November 28, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Runner overlay modes now produce distinct Minimal, Themed, Animated, and Card scenes on every desktop platform, alongside the rebuilt scroll-linked changelog timeline.",
    highlights: [
      {
        type: "fix",
        description:
          "Runner card themes: macOS and Linux now parse the selected overlay style and render distinct Minimal, Themed, Animated, and Card scenes, matching the existing Windows implementation.",
      },
      {
        type: "ui",
        description:
          "Minimal uses a compact strip, Themed the hairline card, Animated adds a live shimmer and 30 fps redraw, and Card adds a monogram tile and wider layout.",
      },
      {
        type: "ui",
        description:
          "Scroll-linked timeline spine fills as you move through releases, with a breathing current-release node and staggered card reveals.",
      },
      {
        type: "ui",
        description:
          "Release cards expand and collapse smoothly, with the current release open by default and older entries showing the first two highlights.",
      },
      {
        type: "feat",
        description:
          "Search and release-type filtering now animate cards in and out with layout transitions instead of abruptly replacing the list.",
      },
      {
        type: "a11y",
        description:
          "All reveal, sheen, pulse, expand, and floating-button motion respects reduced-motion preferences.",
      },
    ],
  },
  {
    version: "2.0.9",
    title: "Orphaned Runner Cleanup",
    date: "November 27, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Clears runner processes and overlays left behind by a crash, forced quit, or app update, so a stale session can never block the next quest with Safe Pace.",
    highlights: [
      {
        type: "fix",
        description:
          "Startup cleanup terminates sandbox runner processes that have no tracked session and removes their temporary copies before the first window appears.",
      },
      {
        type: "fix",
        description:
          "Stop all sessions now also clears orphaned runners, so the next quest starts from a clean process table.",
      },
    ],
  },
  {
    version: "2.0.8",
    title: "Remote Runtime Config & Gatekeeper Guidance",
    date: "November 27, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Added an admin-editable remote runtime config so catalog metadata, feature visibility, notices, and support links can change without another desktop rebuild. Added clear macOS first-launch guidance for the ad-hoc signed build.",
    highlights: [
      {
        type: "feat",
        description:
          "Remote runtime config: `/api/v2/runtime-config` serves a strict, non-executable document with catalog metadata overrides, feature visibility, announcements, maintenance notices, and support links. Clients cache it offline and refresh every ten minutes.",
      },
      {
        type: "ui",
        description:
          "Admin runtime editor: Release Config now includes a validated JSON editor for the remote config, with the same session, CSRF, exact-origin, and audit protections as every admin write.",
      },
      {
        type: "fix",
        description:
          "macOS first launch: downloads now explain the ad-hoc signing state and the Privacy & Security or `xattr` path when Gatekeeper blocks a downloaded build.",
      },
    ],
  },
  {
    version: "2.0.7",
    title: "Startup Fix for 2.0.6 & ARKHERON",
    date: "November 27, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Fixed a 2.0.6 startup failure on desktop and reissued all platforms with ARKHERON and the security hardening intact.",
    highlights: [
      {
        type: "fix",
        description:
          "Desktop startup: the main window is now created exactly once even on runtimes that instantiate the declared window before the setup hook, removing the duplicate-label panic.",
      },
      {
        type: "feat",
        description:
          "ARKHERON early access remains in the live catalog with arkheron.exe detection, a 15-minute desktop task, and the 700 Orb reward through 11/30.",
      },
      {
        type: "security",
        description:
          "Includes the hardened Tauri IPC, Cloudflare cost and proof-of-work guards, immutable release feeds, and supply-chain checks.",
      },
    ],
  },
  {
    version: "2.0.6",
    title: "ARKHERON Early Access & All-Platform Security Release",
    date: "November 27, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Added the ARKHERON early-access quest and reissued the 2.0.x line for macOS, Windows, and Linux with the hardened IPC, edge cost guards, and release supply-chain checks.",
    highlights: [
      {
        type: "feat",
        description:
          "ARKHERON early access: the Bonfire campaign is in the live catalog with arkheron.exe detection, a 15-minute desktop task, and the 700 Orb reward through 11/30.",
      },
      {
        type: "security",
        description:
          "Hardened Tauri IPC command surface, Cloudflare cost and proof-of-work guards, release feed immutability, and additional supply-chain verification.",
      },
      {
        type: "fix",
        description:
          "All three desktop platforms are built from the same commit and version, with matching signed updater entries for macOS, Windows, and Linux.",
      },
    ],
  },
  {
    version: "2.0.5",
    title: "Focused Runtime: Browser Profiles, Overlay Modes & Retirement",
    date: "November 26, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Retired the leaderboard, username/handle, and external recovery surfaces while keeping every core quest, runner, diagnostics, support, and updater path intact. Added process-presence browser profiles and the native runner overlay modes.",
    highlights: [
      {
        type: "security",
        description:
          "Retired cloud identity: leaderboard, machine handles, WebAuthn passkeys, Steam/Google sign-in, /recover, and the lunarquest://auth/claim handoff now return 410 Gone. No table or column was dropped, and legacy telemetry fields are accepted and ignored for older clients.",
      },
      {
        type: "feat",
        description:
          "Browser presence profiles: Firefox, Chrome, Edge, and Brave are searchable in the catalog under a Browser category. They create a process-presence session only and never open a Discord IPC activity.",
      },
      {
        type: "ui",
        description:
          "Runner overlay modes: Auto, Minimal, Themed, Animated, and frameless Card, with game art, progress ring, pulse, and a 30 fps frame-time governor.",
      },
      {
        type: "ui",
        description:
          "Simplified navigation and onboarding: Leaderboard removed, shortcuts reindexed 1-6, Settings trimmed to working local privacy controls, and the onboarding wizard collapsed to one disclosure/terms step without re-prompting existing users.",
      },
      {
        type: "arch",
        description:
          "Least-privilege desktop: removed the deep-link plugin, auth claim parser, identity rebind commands, and retired client API calls so the console stays free of 410 network errors.",
      },
    ],
  },
  {
    version: "2.0.4",
    title: "Support Desk Appeal Category & Cross-OS Identity Synchronization",
    date: "November 24, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Added in-app Appeal option in the support modal, resolved Windows WebView2 CORS/CORP header issues for unique handles, and unified multi-OS Google account identity synchronization.",
    highlights: [
      {
        type: "ui",
        description:
          "In-App Ban & Sanction Appeal Category: Added dedicated Appeal option in the support desk modal with pre-attached diagnostics and reference handling.",
      },
      {
        type: "fix",
        description:
          "Windows WebView2 CORS/CORP Fix: Configured Cross-Origin-Resource-Policy cross-origin headers to prevent Failed to fetch errors during handle registration.",
      },
      {
        type: "feat",
        description:
          "Multi-OS Google Identity Sync: Unified account handle synchronization across macOS, Windows, and Linux devices linked to the same Google identity.",
      },
    ],
  },
  {
    version: "2.0.3",
    title: "Instant Hardware Ban Enforcement & Modal Lockout Desk",
    date: "November 23, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Added immediate startup security posture verification, edge-to-kernel hardware ban enforcement regardless of telemetry opt-in, and an unclosable Hardware Suspension lockout modal with one-click appeal submission and cryptographic GDPR erasure.",
    highlights: [
      {
        type: "security",
        description:
          "Enforced Ban Posture: Client queries security and challenge status immediately at launch even if leaderboard telemetry is turned off, ensuring edge-issued administrative sanctions cannot be avoided by disabling network preferences.",
      },
      {
        type: "ui",
        description:
          "Hardware Ban Lockout Modal: Fullscreen unclosable security modal on hardware-locked devices featuring direct Ban Appeal dispatch with pre-attached system diagnostics.",
      },
      {
        type: "legal",
        description:
          "Cryptographic Self-Serve Purge: Added one-click 'Delete All Data' to the lockout modal, enabling immediate GDPR Art. 17 edge erasure and local data wiping.",
      },
      {
        type: "perf",
        description:
          "Replaced PowerShell fallback process scanning with inline sysinfo enumeration, eliminating powershell.exe spawns during Windows session cleanup.",
      },
    ],
  },
  {
    version: "2.0.2",
    title: "Windows Trust Hygiene & Native Lifecycle Hardening",
    date: "November 23, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Hardened Windows binary metadata and process lifecycle, removed inherited repository identifiers, minimized the dependency surface, and added explicit installer download headers with a local SHA-256 verifier.",
    highlights: [
      {
        type: "security",
        description:
          "Windows PE metadata: complete VERSIONINFO and asInvoker manifests for the desktop app and native runner, a stable WiX UpgradeCode, and optional Authenticode signing hooks.",
      },
      {
        type: "arch",
        description:
          "Replaced taskkill.exe with owned Win32 job-object termination (TerminateJobObject + CloseHandle), eliminating external process-kill utilities.",
      },
      {
        type: "web",
        description:
          "Installers now download with explicit media types and attachment disposition; the downloads page hashes files locally with Web Crypto against SHA256SUMS.txt.",
      },
      {
        type: "security",
        description:
          "Removed the inherited detectable-games mirror and legacy identifiers, and minimized sysinfo features and Unix-only dependency scope.",
      },
    ],
  },
  {
    version: "2.0.1",
    title: "Zero-PII Account Recovery & Identity Suite",
    date: "November 23, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Added unified, zero-PII account recovery and identity linking supporting native OS Keychain auto-restore, WebAuthn Passkeys, blind-hashed Steam OpenID, and Google Sign-In.",
    highlights: [
      {
        type: "security",
        description:
          "Zero-PII identity recovery: added support for native OS Keychain auto-restore, WebAuthn passkeys, blind-hashed Steam OpenID 2.0, and Google Sign-In.",
      },
      {
        type: "feat",
        description:
          "Desktop deep-link handoff: added lunarquest://auth/claim handler with parameter-pollution protection and CLI cold-boot integration.",
      },
      {
        type: "ui",
        description:
          "Settings Identity & Recovery panel: added live provider status, linking actions, and last-provider unlinking confirmation modal.",
      },
      {
        type: "arch",
        description:
          "Atomic desktop handoff, automatic 60-day inactive reclamation, and inherited ban synchronization on restored devices.",
      },
    ],
  },
  {
    version: "2.0.0",
    title: "Mission Control 2.0 & Universal Operations Suite",
    date: "November 22, 2026",
    releaseType: "major",
    isLatest: false,
    summary:
      "LunarQuest 2.0: Complete Swiss monochrome zero-trust Mission Control rebuild, edge telemetry resilience, stealth infrastructure sanitization, and unified cross-platform release suite.",
    highlights: [
      {
        type: "ui",
        description:
          "Rebuilt Mission Control into a clean, zero-trust Swiss monochrome dashboard with zero ads, elevated tactile animations, and SVG iconography.",
      },
      {
        type: "security",
        description:
          "Stealth infrastructure sanitization: removed all internal database engines and server architectural leakage across public dashboards, legal documents, and application diagnostics.",
      },
      {
        type: "fix",
        description:
          "Broadened auto-updater endpoint target resolution to reliably service OS-level queries (windows, darwin, linux) across all desktop clients.",
      },
      {
        type: "arch",
        description:
          "Hardened ledger schema resilience and edge request diagnostics for members, telemetry, and leaderboard moderation.",
      },
      {
        type: "security",
        description:
          "Cryptographic rate-limiting and brute-force lockouts enforced with edge audit trails.",
      },
      {
        type: "fix",
        description:
          "Resolved dual-header scroll clipping, KPI telemetry counters, and table select-all synchronization across administrative queues.",
      },
    ],
  },
  {
    version: "1.9.12",
    title: "Background Playback Only",
    date: "November 22, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "The bundled extension drops its quest sequencer and completion reporting. It now only keeps Discord video quests playing while the tab is unfocused: muted, 1.0x, compact player, manual claiming.",
    highlights: [
      {
        type: "feat",
        description:
          "The extension keeps background playback, mute, 1.0x pacing, and a 360px player; the popup exposes enabled, mute, and low-quality switches.",
      },
      {
        type: "fix",
        description:
          "Removed auto-advance, auto-claim, completion reporting, the loopback bridge, background worker, alarms, host permissions, and the extension self-updater.",
      },
      {
        type: "ui",
        description:
          "Video Quest Hub now describes manual claiming and no longer shows a completion feed.",
      },
    ],
  },
  {
    version: "1.9.11",
    title: "Leaderboard Identity Recovery & Clean Slate",
    date: "November 22, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "The public board is reset to a clean slate and identity now survives reinstalls through a local recovery key that rebinds an existing handle and quest history to a new device.",
    highlights: [
      {
        type: "fix",
        description:
          "Removed all test profiles, events, telemetry, moderation records, and bans from the production leaderboard.",
      },
      {
        type: "feat",
        description:
          "Privacy panel now shows a copyable recovery key and a recover-existing-profile form for reinstalls or new devices.",
      },
      {
        type: "security",
        description:
          "Recovery requires the original handle plus the old recovery key, rotates the erasure proof, preserves history, and refuses devices that already have quest events.",
      },
      {
        type: "arch",
        description:
          "New v2 identity recovery endpoint rebinds device and erasure hashes, mirrors the legacy ledger, and records an audit entry.",
      },
    ],
  },
  {
    version: "1.9.9",
    title: "Leaderboard v2 Admin and Telemetry Parity",
    date: "November 22, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Every leaderboard surface now uses the v2 ledger: desktop telemetry writes directly to v2, legacy clients mirror into v2, and Mission Control reads and mutates canonical profiles, events, stats, bans, and audit data.",
    highlights: [
      {
        type: "feat",
        description:
          "Desktop consent, quest completion, handle updates, and erasure now call the v2 consent, quest-events, identity, and erase endpoints.",
      },
      {
        type: "arch",
        description:
          "Legacy heartbeat and quest-complete routes mirror into lb_profiles, lb_events, lb_profile_stats, and lb_daily_stats so older clients keep feeding the rebuilt leaderboard.",
      },
      {
        type: "ui",
        description:
          "Mission Control dashboard, health, moderation, member events, and snapshot export now read canonical v2 tables.",
      },
      {
        type: "security",
        description:
          "Admin bans, resets, event revokes, sanitization, bulk actions, and erasure update canonical v2 profiles and aggregates in the same operation.",
      },
      {
        type: "web",
        description:
          "Public leaderboard, desktop leaderboard, and admin console now share one event-first source of truth.",
      },
    ],
  },
  {
    version: "1.9.8",
    title: "Leaderboard v2 Rebuild",
    date: "November 22, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "The community leaderboard is rebuilt around an event-first ledger schema, a modular v2 edge API, typed client, live completion feed, server-driven filters, and a cleaner desktop and public rankings experience.",
    highlights: [
      {
        type: "arch",
        description:
          "New lb_profiles, lb_events, lb_profile_stats, lb_daily_stats, lb_rate_limits, lb_bans, lb_abuse_flags, and lb_audit_log tables replace aggregate-only user rows.",
      },
      {
        type: "feat",
        description:
          "Typed v2 API for leaderboard, stats, live events, profiles, consent, quest events, identity, and erasure, with legacy endpoints kept as compatibility shims.",
      },
      {
        type: "ui",
        description:
          "Desktop leaderboard rebuilt with server-driven window, platform, and sort filters, cursor pagination, live completions, and a private local vault.",
      },
      {
        type: "feat",
        description:
          "Public leaderboard now reads the v2 edge ledger directly with the same canonical data as the desktop app.",
      },
      {
        type: "security",
        description:
          "Ingestion keeps device and network rolling caps, campaign/day deduplication, ban and shadow-ban checks, content filters, and salted identity hashes.",
      },
      {
        type: "security",
        description:
          "Erasure removes canonical events, profile stats, profile rows, and the compatibility mirror in one transaction.",
      },
      {
        type: "ext",
        description:
          "The bundled video-quest extension is rebuilt as a single event-driven sequencer: MutationObserver plus native media events replace the 700ms poll, the visibility shield is one shared implementation, and the duplicated away-shield bookmarklet is removed everywhere.",
      },
      {
        type: "feat",
        description:
          "Real video-quest completions now report back into the desktop app over a loopback-only (127.0.0.1) bridge and mark the matching quest complete in the catalog — no external network, no credentials.",
      },
      {
        type: "ui",
        description:
          "Video Quests and the extension popup replace simulated telemetry with honest live status, and the extension popup shows a real per-session completion count and last completed quest.",
      },
    ],
  },
  {
    version: "1.9.7",
    title: "Clean GTA VI Presence & Minimal Card",
    date: "November 21, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "GTA VI now defaults to a clean PC activity — Playing, the game name, artwork, and the compact green timer — with no console label or crest. Saved PlayStation/Xbox GTA profiles migrate automatically.",
    highlights: [
      {
        type: "ui",
        description:
          "Added a GTA VI · Clean preset that renders only the game name, artwork, and compact playtime.",
      },
      {
        type: "ui",
        description:
          "The compact green controller timer now applies to every Playing activity, matching Discord's live card on PC as well as consoles.",
      },
      {
        type: "fix",
        description:
          "Saved GTA VI PlayStation 5 and Xbox profiles migrate to the clean preset on launch.",
      },
    ],
  },
  {
    version: "1.9.6",
    title: "Ingestion Integrity, Runtime Performance & Motion Pass",
    date: "November 21, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Closes ingestion and client-side integrity loopholes, removes redundant work from the hot paths, and adds reduced-motion-safe table, toast, skeleton, and counter motion.",
    highlights: [
      {
        type: "fix",
        description:
          "Heartbeats no longer seed the quest velocity window, removing the false-positive risk score on the first completion after opt-in.",
      },
      {
        type: "security",
        description:
          "Rejected and shadowed submissions persist a flagged risk attempt without resetting the rolling economy counters, so threshold probing is no longer free.",
      },
      {
        type: "security",
        description:
          "Per-device economy ceilings use atomic counters, closing the concurrent-submission race in the previous read-then-insert check.",
      },
      {
        type: "security",
        description:
          "Completion deduplication binds to the server-known campaign snowflake instead of the client-supplied game id.",
      },
      {
        type: "security",
        description:
          "Rate-limit identity collapses IPv6 to its /64 prefix, and user log access accepts the erasure token in a POST body.",
      },
      {
        type: "security",
        description:
          "Desktop image policy is an explicit host allowlist instead of a wildcard scheme.",
      },
      {
        type: "perf",
        description:
          "Content filters are cached per isolate, leaderboard active-day counts use a grouped join, desktop polling is staggered, catalog search uses a precomputed index, and LARP simulation skips unchanged ticks.",
      },
      {
        type: "ui",
        description:
          "Added a toast auto-dismiss hairline, staggered leaderboard row reveal, loading skeleton, and count-up totals, all disabled under reduced motion.",
      },
    ],
  },
  {
    version: "1.9.5",
    title: "Console Presence Consent & Explicit Platform Disclosure",
    date: "November 21, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "PlayStation, Xbox, and PS4 presets now require an explicit one-time Console Presence Disclosure before they can be broadcast, and the live card carries the platform name plus brand crest while Discord's console-only header is clearly documented.",
    highlights: [
      {
        type: "legal",
        description:
          "Console presets stay locked until the user affirmatively accepts a disclosure covering the cosmetic scope, the absence of any PSN/Xbox Live connection, the console-only Discord header, and the account risk of platform misrepresentation.",
      },
      {
        type: "feat",
        description:
          "The disclosure gate is enforced in the broadcast path itself, including saved profiles and dynamic simulation updates, so a console preset can never be sent without consent.",
      },
      {
        type: "ui",
        description:
          "Console chips display a lock until consent is granted, with an inline Review action and a matching Console Presence Consent section in the EULA and Disclaimer.",
      },
    ],
  },
  {
    version: "1.9.4",
    title: "Visual Setup Guide & Guided Quest Walkthroughs",
    date: "November 21, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "A dedicated visual Setup Guide walks through desktop quests, the extension video method, and the bookmarklet fallback with monochrome previews, keyboard step navigation, and direct actions.",
    highlights: [
      {
        type: "feat",
        description:
          "New Setup Guide view with visual step previews for desktop quests, video plus extension, and the bookmarklet away-shield fallback.",
      },
      {
        type: "ui",
        description:
          "Each step previews the exact quest card, launch target, active timer, export folder, chrome://extensions page, Watch control, and auto-advance state.",
      },
      {
        type: "feat",
        description:
          "Video Quests and Settings now link directly to the visual guide; the native Help menu and command palette open it too.",
      },
      {
        type: "ui",
        description:
          "Onboarding's video companion step gains an Export, Load, Watch visual strip, and the sidebar footer is renamed Onboarding & ToS to remove the duplicate Setup guide label.",
      },
      {
        type: "a11y",
        description:
          "Guide steps are keyboard accessible with Back/Next controls, aria-current state, and a Ctrl/Cmd+7 shortcut.",
      },
    ],
  },
  {
    version: "1.9.3",
    title: "Console Presence Polish, Onboarding Fixes & Update Consolidation",
    date: "November 21, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "LARP Studio gains Discord-style console presence headers and compact playtime, onboarding acceptance is decoupled from app versions, update controls are consolidated, and macOS Win32-only quests, active quest lifecycle, game artwork, and release checksums are corrected.",
    highlights: [
      {
        type: "feat",
        description:
          "LARP Studio prints Discord's console-style Playing on PlayStation, Xbox, or PC header with a compact 17:47 / 2:17:47 playtime and controller glyph, while the live card carries the platform name and artwork crest.",
      },
      {
        type: "ui",
        description:
          "Console cards now show the platform name as the second line and keep the artwork crest, so PlayStation 5 / Xbox Series X|S stays visible in the live Discord client.",
      },
      {
        type: "fix",
        description:
          "The Playing on … header is preview-only: Discord reserves that line for console-linked accounts, so third-party RPC cannot set it.",
      },
      {
        type: "fix",
        description:
          "Onboarding and ToS acceptance are keyed to a static legal-policy version, so app updates never reopen the wizard or overwrite an existing handle and leaderboard preference.",
      },
      {
        type: "ui",
        description:
          "The duplicate Settings software-update panel is removed; one signed update modal is the single update surface.",
      },
      {
        type: "fix",
        description:
          "macOS spawns the SHA-256-verified native runner at the sanitized Win32 executable path for unprotected titles instead of forcing Direct IPC.",
      },
      {
        type: "fix",
        description:
          "Active quests merge live and bundled feeds, refresh stale caches on Refresh, classify Active, Ending Soon, Completed, and prune expired campaigns.",
      },
      {
        type: "fix",
        description:
          "Discord CDN app icons and campaign artwork render through validated webp URLs with no-referrer and a monochrome fallback instead of blank tiles.",
      },
      {
        type: "fix",
        description:
          "Running cards match sessions by canonical app ID, duplicate toasts are collapsed, and completion counters no longer truncate.",
      },
      {
        type: "security",
        description:
          "Release staging regenerates SHA256SUMS from the exact artifact directory and refuses stale, unlisted, or mis-signed payloads.",
      },
    ],
  },
  {
    version: "1.9.2",
    title: "Security Audit Hardening & Release Integrity",
    date: "November 21, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Security audit hardening across the edge, desktop runner, browser extension, and release pipeline, with cryptographic payload verification enforced before publication.",
    highlights: [
      {
        type: "security",
        description:
          "Edge client identity now derives exclusively from CF-Connecting-IP; client-supplied forwarding headers are ignored.",
      },
      {
        type: "security",
        description:
          "Exact-origin CORS replaces suffix and substring matching, and the origin gate cannot be widened.",
      },
      {
        type: "security",
        description:
          "Public leaderboard rows carry an opaque identifier; device, network, hardware, and erasure material is no longer published.",
      },
      {
        type: "security",
        description:
          "Per-device and per-network rolling ceilings bound quest, orb, and minute ingestion, closing synthetic-identity farming.",
      },
      {
        type: "security",
        description:
          "Admin hardware-ban challenges are upserted before issuance, and ban targets are validated as SHA-256 hex.",
      },
      {
        type: "security",
        description:
          "Runner binary integrity verification fails closed when no build-time digest is embedded.",
      },
      {
        type: "arch",
        description:
          "Windows job-object failures terminate and reap the spawned runner; symlinked sandbox, cache, wipe, and extension-export targets are refused.",
      },
      {
        type: "security",
        description:
          "Tauri asset protocol is disabled, the CSP is tightened, and Discord presence assets must be HTTPS URLs or plain asset keys.",
      },
      {
        type: "ext",
        description:
          "Browser extension configuration travels over a private MessagePort instead of a public window message channel.",
      },
      {
        type: "security",
        description:
          "Release gates now verify Minisign signatures cryptographically against the published payload and block on any mismatch.",
      },
    ],
  },
  {
    version: "1.9.1",
    title: "Anti-Cheat Compatibility Hardening & Clean Uninstaller Suite",
    date: "November 20, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Full kernel-level anti-cheat compatibility hardening for Vanguard, Easy Anti-Cheat, BattlEye, Ricochet, and FACEIT, unprivileged standard-user manifest, active session detection with automatic Direct IPC routing, and 100% clean installation and uninstallation hooks across Windows, macOS, and Linux.",
    highlights: [
      {
        type: "security",
        description:
          "Hard-blocked runner disk emulation for all protected-title game binaries and actively running anti-cheat sessions, automatically routing through Direct Discord IPC.",
      },
      {
        type: "arch",
        description:
          "Enforced unprivileged asInvoker execution level in Windows application manifest, strictly preventing UAC prompts and invasive Win32 process handles.",
      },
      {
        type: "feat",
        description:
          "Added custom NSIS installer/uninstaller hooks terminating running processes and thoroughly purging AppData, LocalAppData, WebView2 cache, and registry keys.",
      },
      {
        type: "feat",
        description:
          "Introduced Settings 'Uninstall & Wipe Local Data' utility with two-step confirmation to completely erase local data, cache, and sandbox environments.",
      },
    ],
  },
  {
    version: "1.9.0",
    title: "Universal Cross-Platform Auto-Updater & Full Ecosystem Hardening",
    date: "November 20, 2026",
    releaseType: "minor",
    isLatest: false,
    summary:
      "Permanent auto-updater resolution across macOS (.app.tar.gz), Windows (.exe NSIS / .msi), and Linux. Clean updater retry flow, Minisign signature version binding, resilient panic hooks, and seamless multi-OS background updates.",
    highlights: [
      {
        type: "fix",
        description:
          "Enforced .app.tar.gz archives for macOS updates and native NSIS currentUser silent updates on Windows.",
      },
      {
        type: "fix",
        description:
          "Eliminated install-mismatch lockout loops with 3-attempt resilience and instant manual retry.",
      },
      {
        type: "arch",
        description:
          "Pre-update process tree termination ensures runner child processes are cleanly severed before update replacement.",
      },
      {
        type: "perf",
        description:
          "Zero-delay update notifications and direct signed release feeds across Cloudflare Pages edge network.",
      },
    ],
  },
  {
    version: "1.8.9",
    title: "Universal Cross-Platform Auto-Updater & Machine Identity Hardening",
    date: "November 20, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Permanent auto-updater resolution across macOS (Apple Silicon & Intel), Windows, and Linux. Delivers proper .app.tar.gz decompression bundles, Minisign trusted comment version binding, bidirectional identity and settings persistence, and unblocked updater retry flows.",
    highlights: [
      {
        type: "fix",
        description:
          "Enforced .app.tar.gz archives for macOS updater endpoints, eliminating GzDecoder extraction failures caused by .dmg images.",
      },
      {
        type: "fix",
        description:
          "Replaced premature install-mismatch lockout with a resilient 3-strike threshold and added direct in-app update retry capability.",
      },
      {
        type: "arch",
        description:
          "Hardened bidirectional synchronization between localStorage and native Rust settings.json for device IDs, erasure tokens, and machine handles.",
      },
      {
        type: "ui",
        description:
          "Introduced a dedicated Machine Handle & Privacy step during initial onboarding, allowing instant alias customization.",
      },
    ],
  },
  {
    version: "1.8.8",
    title: "UI/UX Declutter, Leaderboard Column Overflow Fix & Sleek Brand Alignment",
    date: "November 20, 2026",
    releaseType: "patch",
    summary:
      "Comprehensive UI/UX overhaul removing bloated text and cramped components. Resolved Leaderboard 'ORBS EAR' column header cutoff with explicit column width constraints and whitespace rules, unified the sidebar brand header with rounded icon geometry and no redundant subtitle clutter, and streamlined active session rows.",
    highlights: [
      {
        type: "ui",
        description:
          "Decluttered quest catalog view: removed redundant instructional callouts, joined-title run-on headings, and intrusive 188px catalog posture footer.",
      },
      {
        type: "fix",
        description:
          "Fixed Leaderboard rankings table header truncation ('ORBS EAR' cutoff) and cramped columns with whitespace-nowrap and minimum column widths.",
      },
      {
        type: "ui",
        description:
          "Modernized sidebar brand header into a single-line aligned layout with rounded emblem squircle, eliminating top spacing awkwardness and redundant text.",
      },
      {
        type: "perf",
        description:
          "Streamlined active session progress rail into slim 42px status strips with zero micro-text repetition.",
      },
    ],
  },
  {
    version: "1.8.7",
    title: "Exact 15:00 Quest Timing & Zero-Lag Transition Fix",
    date: "November 20, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Eliminated the 16m-17m delay and slow queue transitions. Standardized the default quest duration to the exact 15:00 Discord completion target across all native runners (Windows, macOS, Linux) and the desktop companion. Slashed Safe Pace queue cooldowns from 45s-95s down to a rapid 5s-12s, with minimal jitter.",
    highlights: [
      {
        type: "perf",
        description:
          "Standardized default quest duration to exact 15:00 (900s) across all runners and app settings, eliminating unintended 16:15 / 17:30 delays.",
      },
      {
        type: "fix",
        description:
          "Slashed Safe Pace queue dwell and cooldown gaps from 45s-95s down to 5s-12s for near-instant queue advancement.",
      },
      {
        type: "ui",
        description:
          "Updated Settings timer options to feature 15 min (Standard) as default, keeping 15m +2.5m buffer as an optional choice.",
      },
    ],
  },
  {
    version: "1.8.6",
    title: "Unique Machine Usernames, Swiss Monochrome Redesign & On-Demand HWID Bans",
    date: "November 20, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Resolved mismatched usernames by introducing globally unique machine handles registered with unique edge constraints and real-time availability checks. Completed strict Swiss monochrome redesign across Leaderboard and UI cards with zero emojis. Added privacy-first on-demand hardware challenge ban enforcement (HWID) with zero normal telemetry, and feature-flagged low-resource muted sponsorship cards.",
    highlights: [
      {
        type: "feat",
        description:
          "Auto-generate unique machine pseudonyms (lunar-xxxx) on install, registered with unique collision prevention and real-time edge validation.",
      },
      {
        type: "ui",
        description:
          "Strict Swiss monochrome overhaul: #050507 canvas, #0C0D10 surfaces, hairline borders, and zero emojis throughout the leaderboard and UI.",
      },
      {
        type: "security",
        description:
          "On-demand hardware ban enforcement (HWID challenge) with zero hardware scanning during normal use, computing salted SHA-256 hashes only when challenged.",
      },
      {
        type: "feat",
        description:
          "Feature-flagged low-resource muted mini-ad container during active quest emulation with zero background WebViews and instant unmounting.",
      },
    ],
  },
  {
    version: "1.8.5",
    title: "macOS Dock Tray Hiding, Sidebar Truncation Fix & System Tray Controls",
    date: "November 19, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Integrated macOS activation policy management to remove LunarQuest from the macOS Dock when minimized or hidden to the system tray, keeping the desktop uncluttered while background LARP broadcast sessions remain live. Redesigned the sidebar header layout geometry to eliminate text truncation and line wrapping on macOS, and introduced direct Hide to Tray controls.",
    highlights: [
      {
        type: "feat",
        description:
          "macOS Dock icon is cleanly removed via NSApplicationActivationPolicyAccessory when minimized or hidden to the system tray, and restored when reopened.",
      },
      {
        type: "ui",
        description:
          "Fixed sidebar brand header truncation on macOS ('LunarQuest' and 'Companion' display in full without ellipses or multi-line wrapping).",
      },
      {
        type: "feat",
        description:
          "Added 'Hide to Tray' context menu option and native hide_to_tray/show_from_tray IPC commands for seamless window state management.",
      },
    ],
  },
  {
    version: "1.8.4",
    title: "Official Valorant Presence Alignment, Crisp Hairline Brand Emblem & Background System Tray",
    date: "November 19, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Aligned Valorant Rich Presence with official Riot Games styling featuring 1-click Official Red Emblem squircle artwork, authentic match detail formatting, and suppression of Discord's storefront download buttons. Restored the razor-sharp hairline architectural geometric crescent brand mark, and integrated native background System Tray minimization during active LARP broadcasts.",
    highlights: [
      {
        type: "feat",
        description:
          "Official Valorant Red Emblem squircle artwork toggle and authentic Riot presence formatting (Competitive (Haven) 0 - 1 with squad size (2 of 5)).",
      },
      {
        type: "feat",
        description:
          "Suppressed Discord's auto-injected storefront Download button on user profile cards for authentic gameplay presence.",
      },
      {
        type: "ui",
        description:
          "Restored crisp hairline architectural geometric crescent brand mark across sidebar, titlebar, and web components.",
      },
      {
        type: "feat",
        description:
          "Native background System Tray support: closing the window during an active LARP broadcast minimizes to tray to keep presence alive.",
      },
    ],
  },
  {
    version: "1.8.3",
    title: "Dynamic Match Progression, Rank Badge Migration & Updater Direct Fallback",
    date: "November 19, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Integrated dynamic match progression and round simulation into LARP Studio with realistic scoring, automatic map rotation across the active competitive pool, and leaf preview clocks. Automatically cleans and migrates legacy rainbow rank badges in local state to authentic Radiant rank emblems, guarantees Discord IPC tooltip presence for external assets, and adds 1-click direct installer recovery for clients updating across minisign key transitions.",
    highlights: [
      {
        type: "feat",
        description:
          "Dynamic Match Progression simulation engine in LARP Studio cycles match phases (Queue → Agent Select → In Game → Post Game), dynamically advances rounds and scores, and auto-rotates maps when a match concludes.",
      },
      {
        type: "feat",
        description:
          "Automatic state migrator purges legacy Unsplash rainbow placeholder badges in stored profiles and vaults, upgrading them to official high-resolution Radiant and competitive rank emblems.",
      },
      {
        type: "fix",
        description:
          "Hardened native Discord IPC asset serialization to guarantee tooltip presence for small images, ensuring Discord desktop never drops custom rank badges.",
      },
      {
        type: "perf",
        description:
          "Decoupled live playtime and countdown ticking into an isolated leaf PreviewClock component, eliminating whole-studio re-render overhead during broadcasts.",
      },
      {
        type: "ui",
        description:
          "Added direct installer download action in UpdateToast for instant recovery if minisign key mismatches occur on older client versions.",
      },
      {
        type: "ext",
        description:
          "Upgraded Chrome Companion Extension with live quest telemetry, animated progress bar, auto-accept quest enrollment, configurable audio muting, iframe child-frame completion fixes, and route-resilient auto-advance.",
      },
    ],
  },
  {
    version: "1.8.2",
    title: "Valorant Dynamic Matchmaker, Live Riot Lockfile Sync & Authentic Rich Presence Assets",
    date: "November 19, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Added Valorant Dynamic Matchmaker card with 1-click stage simulation, 7 map splash quick-picks, 6 rank badge selectors from official valorant-api.com assets, and a live Riot lockfile reader that auto-fills LARP Studio from your running Valorant client. Replaced generic rank badges and Unsplash artwork with authentic map splash art and competitive tier icons. Expanded curated presets with Immortal (Sunset) and In Queue (Lobby) variants.",
    highlights: [
      {
        type: "feat",
        description:
          "Valorant Dynamic Matchmaker card auto-appears in LARP Studio when VALORANT is selected, providing 1-click stage chips (In Match · Overtime, Agent Select, In Lobby, In Queue), 7 map splashes, and 6 rank badge selectors — all from official valorant-api.com.",
      },
      {
        type: "feat",
        description:
          "Live Riot lockfile reader (get_valorant_live_state Tauri command) discovers the local Riot Client lockfile on Windows and Wine paths, decodes the base64 private presence payload, and auto-fills map, score, party size and phase into LARP Studio with 1 click.",
      },
      {
        type: "feat",
        description:
          "Replaced generic rainbow placeholder rank badge with authentic competitive tier icons (Radiant through Gold 3) and replaced Valorant cover art with real in-game map splash artwork matching genuine Discord Rich Presence.",
      },
      {
        type: "feat",
        description:
          "Added VALORANT · Immortal (Sunset) and VALORANT · In Queue (Lobby) curated presets alongside updated Radiant (Ascent) with correct Ascent splash and Radiant badge.",
      },
      {
        type: "ui",
        description:
          "Updated PlayStationIcon to authentic PlayStation SVG geometry, added ValorantIcon dual-triangle vector component, and replaced Unsplash console badge URLs with official jsdelivr dashboard icons.",
      },
    ],
  },
  {
    version: "1.8.1",
    title: "Real GTA VI Discord Presence, Solid Popovers, Layout Geometry & macOS Insets",
    date: "November 19, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Resolved GTA VI Discord presence resolving to Space Marine 2 by implementing dynamic real Application ID resolution, added status_display_type support for custom names, fixed transparent dropdown menus with solid carbon popovers, corrected Quests tab scroll overlap, removed duplicate preview titles, and added macOS traffic light titlebar inset padding.",
    highlights: [
      {
        type: "fix",
        description:
          "Permanently banned Space Marine 2 ID (1261405904797044819) from neutral game templates and added dynamic Application ID resolution from live quests and the 25,296-game catalog.",
      },
      {
        type: "feat",
        description:
          "Included 'name' and 'status_display_type: 2' in SET_ACTIVITY frames for seamless custom title display in Vesktop/arRPC, with graceful status guidance for stock Discord.",
      },
      {
        type: "ui",
        description:
          "Gave all dropdown and popover menus a 100% opaque solid carbon background (#0E0E11), 1px solid rgba(255,255,255,0.14) border, drop shadow, and portal rendering at z-index 9999.",
      },
      {
        type: "ui",
        description:
          "Fixed Quests tab flex/scroll layout so header and filter toolbars remain shrink-0 while the quest cards scroll cleanly below the divider with zero overlap.",
      },
      {
        type: "ui",
        description:
          "Replaced raw Unicode checkmarks in the Auto-playable filter with a vector Check icon and prevented duplicate subtitle rendering in the LARP Studio live Discord preview.",
      },
      {
        type: "ui",
        description:
          "Added top-left titlebar inset padding (pl-20, pt-5) to the left sidebar header on macOS, eliminating overlap with the native traffic light window controls.",
      },
    ],
  },
  {
    version: "1.8.0",
    title: "Console Platform Presence Engine & Architectural Bridge",
    date: "November 19, 2026",
    releaseType: "minor",
    summary:
      "Introduced 1-click platform presence simulation across PlayStation 5, Xbox Series X|S, PS4, and PC, resilient Rust payload deserialization, and unified live quest synchronization.",
    highlights: [
      {
        type: "feat",
        description:
          "Engineered 1-click console platform presets with dual-layer presence delivery (native platform opcode for arRPC + hosted CDN badges for Discord clients).",
      },
      {
        type: "fix",
        description:
          "Hardened Rust IPC deserializer with JSON defensive normalization to gracefully handle camelCase and snake_case payloads without duplicate key crashes.",
      },
      {
        type: "ui",
        description:
          "Rebuilt LARP Studio around 4 clean consumer cards, eliminating all developer plumbing and accordion clutter.",
      },
    ],
  },
  {
    version: "1.7.3",
    title: "1-Click Console Platform Presets, Launch-Day Presets & Zero-Bloat LARP Studio",
    date: "November 19, 2026",
    releaseType: "patch",
    summary:
      "Added 1-click console platform presets (PC, PS5, Xbox Series X|S, PS4) with authentic profile badges and Vesktop/arRPC compatibility, updated curated presets for launch-day GTA VI and tactical PC titles, eliminated all developer plumbing from the UI for a clean 4-card consumer experience, and fixed the set_larp_activity IPC deserialization crash.",
    highlights: [
      {
        type: "feat",
        description:
          "Added 1-click console platform presets (PC | PlayStation 5 | Xbox Series X|S | PS4) in Step 1, dynamically updating the profile preview header to 'PLAYING ON PS5' or 'PLAYING ON XBOX' with vector console badges.",
      },
      {
        type: "feat",
        description:
          "Engineered dual-layer platform presence: emits the native platform key in SET_ACTIVITY for Vesktop/arRPC, while auto-attaching high-res hosted console corner badges (small_image / small_text) so stock Discord desktop and mobile clients render the console badge.",
      },
      {
        type: "feat",
        description:
          "Replaced outdated alpha presets with authentic launch-day scenarios: 'GTA VI · PlayStation 5', 'GTA VI · Xbox Series X|S', 'VALORANT · Radiant Ranked', 'Counter-Strike 2 · Faceit Lvl 10', and 'Half-Life 3 · Playtest Build'.",
      },
      {
        type: "ui",
        description:
          "Purged developer plumbing and the Advanced Options accordion: removed raw Discord Application ID inputs, hover tooltip fields, small badge raw URL inputs, and dual-mode process simulation to deliver an effortless 4-card consumer layout.",
      },
      {
        type: "ui",
        description:
          "Streamlined sidebar navigation by retiring the standalone Direct IPC developer tab, focusing Discord presence tooling entirely on LARP Studio.",
      },
      {
        type: "fix",
        description:
          "Resolved the 'missing field client_id' broadcast crash by aligning frontend camelCase payloads with Serde serde(default, rename_all = 'camelCase') in Rust, with automatic 25,296-game catalog ID resolution and fallback.",
      },
      {
        type: "fix",
        description:
          "Hardened bottom status bar with shrink-0 whitespace-nowrap and edge padding, preventing OS/arch/version string truncation on compact window resolutions.",
      },
    ],
  },
  {
    version: "1.7.2",
    title: "LARP Studio 3-Step Simple Flow, Catalog Search Ranking & CSP Hardening",
    date: "November 19, 2026",
    releaseType: "patch",
    summary:
      "Redesigned LARP Custom Rich Presence Studio into an effortless 3-step simple composer with interactive click-to-edit Discord preview card, overhauled 25,296 game search with Roman/Arabic acronym generator and strict tiered scoring, enabled external HTTPS artwork in WebView CSP, and hardened status bar layout against clipping.",
    highlights: [
      {
        type: "ui",
        description:
          "Redesigned LARP Studio composer into a streamlined 4-part flow (Step 1 Pick Any Game, Step 2 Status Text, Step 3 Elapsed Time chips, Step 4 Cover Art & Badges) with simplified activity selector.",
      },
      {
        type: "ui",
        description:
          "Tucked technical controls (Clickable Profile Buttons, custom Discord App ID, image hover tooltips, small corner badge URLs, and native process simulation) inside a sleek collapsible [ + Advanced Options ] drawer.",
      },
      {
        type: "feat",
        description:
          "Made elements inside the authentic Discord Profile Preview card interactive: clicking Game Title, Top Line, Bottom Line, Playtime, Artwork, or Buttons smoothly highlights and focuses the matching input on the left.",
      },
      {
        type: "fix",
        description:
          "Upgraded catalog search index with Roman/Arabic numeral aliases (Grand Theft Auto VI <-> gta vi, gta 6; Counter-Strike 2 <-> cs2; Call of Duty <-> cod) and tiered scoring (Exact/acronym 1000 > Word prefix 800 > Whole word 500 > Substring 100).",
      },
      {
        type: "fix",
        description:
          "Disabled .exe substring matching in game catalog search unless .exe is explicitly typed, preventing unrelated games from ranking above major titles.",
      },
      {
        type: "feat",
        description:
          "Added a 1-click '+ Use <query> as Custom Game Title' row in catalog search dropdown so users can immediately broadcast unindexed or joke games without setup.",
      },
      {
        type: "fix",
        description:
          "Updated WebView CSP img-src to include 'self' asset: http://asset.localhost https: data: blob:, allowing external HTTPS images, animated GIFs, and Discord CDN assets to render in preview card.",
      },
      {
        type: "fix",
        description:
          "Updated all 5 Curated Presets with verified Discord Application IDs and official CDN artwork, replacing the Space Marine 2 ID on GTA VI.",
      },
      {
        type: "ui",
        description:
          "Added shrink-0 whitespace-nowrap and margin clearance to bottom status bar to prevent platform/version text clipping on constrained windows, and fixed top scroll clipping in LARP Studio.",
      },
    ],
  },
  {
    version: "1.7.1",
    title: "Auto-Updater Multi-Tier CDN Resiliency & Offline False-Positive Fix",
    date: "November 19, 2026",
    releaseType: "patch",
    summary:
      "Resolved update channel unreachable false positives for private repository deployments by prioritizing public Cloudflare Pages CDN manifests over GitHub API calls, adding a secondary in-browser HTTPS fetch fallback, integrating strict SemVer comparison, and providing direct 1-click access to the verified downloads page.",
    highlights: [
      {
        type: "fix",
        description:
          "Native Rust updater command fetch_latest_github_release now queries Cloudflare CDN manifests (latest.json and manifest.json) first, eliminating 404 failures on private GitHub repositories.",
      },
      {
        type: "fix",
        description:
          "Added secondary in-browser HTTPS fetch fallback in UpdateModal.tsx so clients in restricted or sandboxed environments still discover updates reliably.",
      },
      {
        type: "fix",
        description:
          "Replaced raw string inequality with mathematical SemVer parser (semverGt) in update check to prevent false positives and version mismatch errors.",
      },
      {
        type: "ui",
        description:
          "Added direct 'Open Downloads Page' action button in the update modal so users can immediately grab fresh installers even when offline.",
      },
      {
        type: "fix",
        description:
          "Hardened isPackaged() runtime detection in useUpdater.ts to prevent Windows WebView2 packaged apps from falsely entering development mode.",
      },
    ],
  },
  {
    version: "1.7.0",
    title: "LARP — Custom Rich Presence Studio & Cross-Platform Windows Named Pipes",
    date: "November 19, 2026",
    releaseType: "minor",
    isLatest: false,
    summary:
      "Introducing LARP (Custom Rich Presence Studio): broadcast any game from our 25,296 catalog or custom activities with external image/GIF URLs, backdated time-machine offsets, party size badges, and clickable profile buttons. Powered by an upgraded cross-platform Rust IPC engine with native Windows Named Pipe support and pixel-accurate live Discord preview.",
    highlights: [
      {
        type: "feat",
        description:
          "Added LARP Studio workspace under the Discord navigation with shortcut Cmd+Shift+L / Ctrl+Shift+L, command palette integration, and curated high-craft presets (GTA VI, Valorant Radiant, Unreal Engine 6, CS2 Major Final).",
      },
      {
        type: "arch",
        description:
          "Upgraded Rust Discord IPC engine with native Windows Named Pipe support (\\\\.\\pipe\\discord-ipc-0..9) via tokio::net::windows::named_pipe alongside Unix domain sockets, enabling full compatibility across macOS, Windows, Linux, and Vesktop/arRPC.",
      },
      {
        type: "feat",
        description:
          "Full Discord SET_ACTIVITY payload support: custom Activity Type (Playing, Listening, Watching, Competing), Details (Line 1), State (Line 2), party size indicators, and up to 2 clickable profile action buttons with strict URL validation.",
      },
      {
        type: "feat",
        description:
          "Time Machine Timestamp Controller: choose between Live ticking counter, Backdated elapsed time offset (e.g. show 'for 48 hours' immediately), Countdown timer, or Hidden.",
      },
      {
        type: "feat",
        description:
          "External artwork & animated GIF URLs supported directly via Discord's native media proxy, plus small status badges with hover tooltips.",
      },
      {
        type: "ui",
        description:
          "Pixel-accurate real-time Discord Profile Card preview: renders activity cards matching Discord's exact dark aesthetic with live ticking timer, artwork, badges, and button pills.",
      },
      {
        type: "ui",
        description:
          "LARP Preset Vault: save, rename, duplicate, export/import JSON loadouts with localStorage persistence and an optional auto-resume on app launch setting.",
      },
      {
        type: "ext",
        description:
          "Companion Extension v1.7.0: swallows window/document blur to prevent 'We paused the video while you are away' interruptions, auto-clicks resume overlays, and enforces zero synthetic clicks on claim buttons to protect against hCaptcha.",
      },
    ],
  },
  {
    version: "1.6.2",
    title: "Card Selector Clipping Fix & Extension Video Auto-Advance",
    date: "November 18, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Fixed exec-picker dropdowns being clipped on quest cards, added collision-flip for bottom-row cards, hardened the Chrome extension against hCaptcha by disabling auto-claim, and upgraded video auto-advance with reliable modal dismissal and Watch 30s+ button support.",
    highlights: [
      {
        type: "fix",
        description:
          "Removed overflow:hidden from [data-spotlight] rule that was clipping exec-picker dropdowns on quest cards. Decorative glow layers now live in pointer-events-none ::after pseudo-elements. Cards with an open picker elevate via :has([aria-expanded='true']) z-index.",
      },
      {
        type: "fix",
        description:
          "Exec-picker dropdown now collision-detects on click: opens upward when less than 260 px of viewport space remains below the trigger button, preventing clipping at the scroll-viewport bottom edge.",
      },
      {
        type: "fix",
        description:
          "Added padding-bottom / margin-bottom breathing room on the quest catalog grid so bottom-row cards can open their dropdowns without the popover being hidden beneath the scroll container.",
      },
      {
        type: "security",
        description:
          "Extension autoClaim now defaults to false. Never auto-clicking Claim Reward eliminates Discord hCaptcha triggers caused by synthetic clicks (isTrusted === false).",
      },
      {
        type: "ext",
        description:
          "Extension dismissAndVerify() tries labelled close button, then dispatches Escape on the active dialog, then schedules an 800 ms re-check and fires Escape on document if the modal is still present.",
      },
      {
        type: "ext",
        description:
          "Extension tick() now checks isCaptchaOrRewardBlocking() at the top of every heartbeat: pauses silently when iframe[src*='hcaptcha'], 'Are you human?', or 'Congratulations!' dialog is detected.",
      },
      {
        type: "ext",
        description:
          "findNextWatchButton() matches /\\bwatch\\b/i case-insensitively, catching Watch 30s+, Watch Video, Resume Video, and hybrid Play Now buttons. Explicitly skips View Reward, Claim Reward, and already-claimed cards.",
      },
    ],
  },
  {
    version: "1.6.1",
    title: "Auto-Updater CDN Resiliency & Quest Title Localization",
    date: "November 18, 2026",
    releaseType: "patch",
    summary:
      "Hardened in-app auto-updater endpoints against private repository 404s with zero-auth Cloudflare Pages CDN distribution, resolved regional CJK title leakage in live Discord feeds, and added duplicate quest differentiation.",
    highlights: [
      {
        type: "fix",
        description:
          "Fixed Software Update modal falsely showing 'Offline / Self-Contained Mode' by routing checks directly to Cloudflare Pages CDN /releases/latest.json with automatic manifest synthesis from verified binaries.",
      },
      {
        type: "security",
        description:
          "Configured full Tauri v2 updater capabilities (updater:allow-check, updater:allow-download-and-install, process:allow-restart) and createUpdaterArtifacts bundle pipeline.",
      },
      {
        type: "feat",
        description:
          "Enforced English (en-US) locale and Accept-Language on live Discord quest ingestion; added dual-layer Rust and client-side title normalization to sanitize regional CJK strings into clean catalog titles with [JP / Regional] badges.",
      },
      {
        type: "ui",
        description:
          "Deduplicated and distinguished simultaneous quests for the same game with [ GAMEPLAY ] and [ VIDEO QUEST ] task-type pills and prominent reward subtitles; deduplicated top Hero Banner headlines.",
      },
      {
        type: "fix",
        description:
          "Resolved missing quest artwork from Discord campaign assets (game_tile, hero, logotype) with clean monochrome SVG initials fallback, completely eliminating generic blue Discord placeholders.",
      },
      {
        type: "web",
        description:
          "Updated Cloudflare Pages landing showcase with crisp cropped v1.6.0 desktop window views across Live Quests, Video Shield, Process Topology, and Native Runners.",
      },
    ],
  },
  {
    version: "1.6.0",
    title: "Production Auto-Updater & Signed Distribution",
    date: "November 18, 2026",
    releaseType: "major",
    isLatest: false,
    summary:
      "Integrated the official Tauri v2 auto-updater engine with background startup checks, 4-hour periodic intervals, cryptographic Minisign signature verification, and a custom monochrome notification toast and Settings panel.",
    highlights: [
      {
        type: "feat",
        description:
          "Official Tauri v2 plugin-updater pipeline with non-intrusive floating toast notifications and live progress metrics.",
      },
      {
        type: "security",
        description:
          "All update packages are cryptographically signed using Minisign keypairs and verified before application restart.",
      },
      {
        type: "ui",
        description:
          "Monochrome software update panel in Settings > About with manual triggers and developer preview states.",
      },
      {
        type: "web",
        description:
          "Cloudflare Pages update gateway at /api/update dynamically serving signature-paired release manifests from GitHub.",
      },
    ],
  },
  {
    version: "1.5.9",
    title: "Release Integrity, Live Downloads & Cold-Start Catalog",
    date: "November 18, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Fixed the corrupted 3 KB installer downloads by moving release artifacts to a guarded /releases/ path, making the tagged CI pipeline the only main-site deployer, and refusing to publish any installer below 2 MB or without valid MZ, DMG, !<arch>, OLE, RPM, or ELF magic bytes. Quests now reports the real 10,468+ indexed total, auto-loads the full catalog in the background, and opens on Active Quests unless a pinned queue already exists. The website interactive preview now matches the desktop toolbar, tabs, card badges, shortcuts, and status bar.",
    highlights: [
      {
        type: "security",
        description:
          "Added real Pages Functions that convert any HTML SPA-fallback response for /releases/* and legacy binary /downloads/* URLs into a hard 404, so a missing installer can never masquerade as a 3 KB index.html with HTTP 200.",
      },
      {
        type: "arch",
        description:
          "The tag-triggered release workflow is now the only main-site deployer: it downloads all native artifacts, verifies every installer is above 2 MB with valid magic bytes, stages them under sites/main/releases, rebuilds the site, verifies again, and deploys with wrangler. The main branch workflow no longer deploys a binary-less main site.",
      },
      {
        type: "fix",
        description:
          "Downloads now use /releases/ consistently across the downloads page, landing buttons, install.sh, and install.ps1. Stale hardcoded sizes, checksums, and runner links were removed, and the previous 1.5.5 binaries were deleted from the source tree.",
      },
      {
        type: "fix",
        description:
          "Quests reports the real 10,468+ indexed total from count_detectable_games separately from the loaded page slice, silently loads the full detectable catalog after first paint, and opens on Active Quests whenever the pinned queue is empty.",
      },
      {
        type: "ui",
        description:
          "The website interactive preview now mirrors the desktop app: Active Quests / Queue / All / Popular / macOS / Windows / Linux tabs, Sync library / Missing game / + Custom game / Start queue actions, .app / .exe / IPC FALLBACK card badges, ⌘ 1 / Ctrl + 1 shortcuts, and the Ready / IPC ready / Discord detected status bar.",
      },
    ],
  },
  {
    version: "1.5.8",
    title: "Safe Pace Mode & Natural Footprint Hygiene",
    date: "November 18, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Sessions now behave like ordinary desktop gameplay: one active game at a time by default, a natural randomized completion tail, and a human transition pause between queued games. Launch paths and process command lines are clean and neutral, runners read their metadata from the environment, and a new Settings → General indicator explains the recommended posture.",
    highlights: [
      {
        type: "security",
        description:
          "Materialises launchers in a neutral user-local GameLaunchers folder and spawns them with an empty command line (title and duration via environment), so a local process scan sees a normal game launch.",
      },
      {
        type: "security",
        description:
          "Windows runners register a standard engine window class (UnrealWindow / UnityWndClass / GodotWindowClass) and keep DLL loads restricted to System32.",
      },
      {
        type: "fix",
        description:
          "Safe Pace Mode (default on) enforces a single active session, adds a +15s to +75s natural completion tail, and inserts a 45s to 95s transition cooldown with a visible Skip wait control.",
      },
      {
        type: "ui",
        description:
          "Added a Safe Pace Mode toggle and a DevTools-console warning in Settings → General; the extension and bookmarklet remain strictly passive at genuine 1.0× playback with zero network calls.",
      },
    ],
  },
  {
    version: "1.5.7",
    title: "First-Class Custom Client Support, arRPC Bridge & Client Advisor",
    date: "November 18, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "LunarQuest now speaks to every popular custom Discord client — Vesktop, BetterDiscord, Vencord, Equibop/Equicord, Legcord, Dorion, ArmCord, WebCord, and GoofCord — through read-only process detection and the standard discord-ipc-0..9 / arRPC transport. The status bar and Diagnostics show the exact running client, arRPC bridge state, and a choosable socket slot, while a smart advisor explains how to get 100% quest credit on web wrappers.",
    highlights: [
      {
        type: "feat",
        description:
          "Added a Rust multi-client detector for stock Discord, Discord PTB, Discord Canary, and Discord Development plus Vesktop, Equibop/Equicord, Legcord, Dorion, ArmCord, WebCord, and GoofCord across .app bundles, Windows .exe paths, Flatpak, Snap, and AppImage launches.",
      },
      {
        type: "arch",
        description:
          "Expanded IPC discovery to every official Discord and arRPC socket location (TMPDIR, /tmp, XDG_RUNTIME_DIR, /run/user, Flatpak app IDs, Snap, Windows named pipes) and added explicit discord-ipc-0..9 slot targeting from Diagnostics.",
      },
      {
        type: "feat",
        description:
          "Diagnostics now lists every detected client with a Native process scanner or arRPC bridge badge, probes 127.0.0.1:1337 and :6463 to show whether the arRPC Rich Presence server is on, and renders the exact client in the topology and status bar.",
      },
      {
        type: "ui",
        description:
          "Added a non-intrusive compatibility advisor when only a web-wrapper client is running: it explains how to enable arRPC when the socket is closed and why stock Discord must stay open for native quest verification.",
      },
      {
        type: "ui",
        description:
          "Added an Auto-playable only pill to the Quests toolbar so in-app Discord Activity mini-games can be hidden in one click, with the choice persisted locally.",
      },
      {
        type: "security",
        description:
          "Detection remains strictly read-only: no plugin, script, or memory injection into BetterDiscord, Vesktop, or any Discord install, no token or config reads, and plugin badges use path-existence checks only.",
      },
    ],
  },
  {
    version: "1.5.6",
    title: "Active Quests Feed, Zero-Token Discovery & Smart Task Routing",
    date: "November 18, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Quests now opens on a live Active Quests tab backed by a resilient zero-token discovery cascade. LunarQuest fetches the public quest feed, falls back to opt-in community completions, then to a bundled verified lineup, matches every campaign to the exact detectable executable, and routes video quests straight to Video Shield. Expired campaigns disappear automatically.",
    highlights: [
      {
        type: "feat",
        description:
          "Active Quests is now the #1 default Quests tab with live counts for Active Quests, Queue, and All, plus a one-click Queue all active action and a Refresh active control beside Sync library.",
      },
      {
        type: "arch",
        description:
          "Added a three-tier Rust discovery service: the public read-only quest feed (5s timeout, tolerant serde_json::Value parsing), opt-in community completions from the last 7 days, and a bundled verified lineup that works fully offline. Results are cached locally for 30 minutes.",
      },
      {
        type: "feat",
        description:
          "Every active quest is matched by application ID or normalized title/alias against the synced detectable registry, so LunarQuest fills the exact verified .exe/.app executable automatically. The built-in lineup covers World of Warcraft, Asphalt Legends, MapleStory Classic World, Delta Force, Where Winds Meet, Arknights: Endfield, and Roblox.",
      },
      {
        type: "ui",
        description:
          "Active cards show the exact reward, a clean expiry badge, and a Live / Community verified / Built-in source tag. Video quests route to Video Shield, desktop quests show the executable dropdown with Start quest and + Queue, and a two-step Discord reminder stays visible.",
      },
      {
        type: "fix",
        description:
          "Expired quests are filtered from live results, the 30-minute cache, and the offline lineup, so a stale cache can never resurrect an old campaign. No Discord user token is ever requested, read, or transmitted.",
      },
      {
        type: "fix",
        description:
          "Windows native Quests stay pure process detection: LunarQuest no longer opens an IPC SET_ACTIVITY connection for native win32 launches, so it can never override Discord's process-table quest heartbeat. IPC-only remains an explicit per-game choice.",
      },
      {
        type: "fix",
        description:
          "Discord manifests with nested executable paths (for example world of warcraft/_forever_/wow.exe) materialise every parent folder inside the per-app sandbox with native Windows backslashes and exact filename casing.",
      },
      {
        type: "ui",
        description:
          "The sandbox runner is now a compact 380x175 monochrome Mini-HUD: obsidian background, dark immersive titlebar, bottom-right unfocused placement, live title/binary/PID readout, and a 1s progress bar and timer.",
      },
      {
        type: "fix",
        description:
          "Quest targets default to 17:30 (15m + 2m30s heartbeat buffer) with a one-click +2m extend, and running session cards are pinned above every Quests filter so an active quest can never vanish into an empty Queue (0) view.",
      },
    ],
  },
  {
    version: "1.5.5",
    title: "Mission Control Command Suite, Anti-Abuse Engine & Legal Parity",
    date: "November 18, 2026",
    releaseType: "patch",
    summary:
      "Mission Control becomes a full admin command and moderation suite: a searchable member directory with a deep telemetry inspector, a four-mode edge-backed ban engine with automated velocity and integrity scoring, an immutable audit log, emergency kill-switches, panic session revocation, and hardened __Host- sessions. Every new moderation and anti-abuse mechanism is disclosed in the Terms, Privacy Policy, and Data Charter.",
    highlights: [
      {
        type: "security",
        description:
          "Hardened the admin gate with cryptographic verification, __Host- HttpOnly session cookies bound to a User-Agent hash and session epoch, a 30-minute idle timeout, edge-backed 30-minute brute-force lockout, panic revoke-all, and strict CSRF plus exact-origin checks.",
      },
      {
        type: "feat",
        description:
          "Added a searchable Members & Telemetry directory with status/OS filters, six sort modes, and a slide-over inspector showing device/network integrity hashes, quest timeline, event revocation, handle sanitization, score reset/recalculation, member JSON export, and permanent GDPR purge.",
      },
      {
        type: "feat",
        description:
          "Shipped a server-enforced anti-abuse engine with permanent, timed, and silent shadow bans, editable handle/profanity/impersonation filters, orb-bound and velocity heuristics, duplicate/replay detection, bulk ban-and-wipe actions, and a full ban registry.",
      },
      {
        type: "arch",
        description:
          "Added an append-only admin audit log, live kill-switches for ingestion/support/auto-shadowban/visibility, a full ledger snapshot export, dynamic version surfaces that eliminate app/installer drift, and a working catalog-and-artifact verification check.",
      },
      {
        type: "security",
        description:
          "Enforced a strict exact-origin CORS allowlist, 100% parameterized queries, escaped text rendering, and a maximal admin Content-Security-Policy with HSTS preload, frame denial, no-store caching, and noindex.",
      },
      {
        type: "legal",
        description:
          "Updated the Terms, Privacy Policy, and Data Collection Charter to disclose salted device/network integrity hashes, automated velocity and integrity checks, temporary/permanent/shadow enforcement, handle filtering, event rollbacks, audit logging, and the sealed ban-hash erasure carve-out under GDPR Article 17(3).",
      },
      {
        type: "fix",
        description:
          "Unified the desktop app and leaderboard site onto the canonical https://lunarquest.pages.dev API and fixed the overview version drift by rendering every build version from live edge config.",
      },
    ],
  },
  {
    version: "1.5.4",
    title: "Zero Loose Ends & Verification Sweep",
    date: "November 18, 2026",
    releaseType: "patch",
    summary:
      "Closed the remaining verification gaps. The downloads page and both CLI installers now resolve only artifacts that actually exist in the published SHA-256 manifest, the current source version shows an honest in-build state, social preview metadata is consistent across all three sites, and the Rust and TypeScript suites pass with zero warnings.",
    highlights: [
      {
        type: "fix",
        description:
          "Downloads and the CLI installers resolve the highest published, SHA-256-verified build from SHA256SUMS.txt; unavailable current-version packages show an explicit in-build state instead of 404 links.",
      },
      {
        type: "security",
        description:
          "In-app support tickets now display the edge-issued id so they match Mission Control, and Windows runners are assigned a kill-on-close job object to prevent orphaned processes.",
      },
      {
        type: "web",
        description:
          "Every surface now ships complete OpenGraph/Twitter preview metadata with a shared social image, and all local links/assets across the three sites resolve.",
      },
      {
        type: "fix",
        description:
          "Cleared all clippy warnings across the desktop app and all three runners, removed leftover debug logging, and eliminated unused imports.",
      },
    ],
  },
  {
    version: "1.5.3",
    title: "Legal Suite Correction & Enforced Data Boundaries",
    date: "November 18, 2026",
    releaseType: "patch",
    isLatest: false,
    summary:
      "Every legal surface now matches the shipped code and our closed-source distribution model. Consent is an explicit checkbox, erasure and access are authenticated by a client-generated token, the edge rejects credential-shaped payloads, and the seventh legal document — the Accessibility Statement — is published as LEGAL / 07.",
    highlights: [
      {
        type: "legal",
        description:
          "Privacy Policy §7.1 now states telemetry is strictly disabled by default with zero data transmitted until explicit opt-in, matching the Terms and Data Charter.",
      },
      {
        type: "legal",
        description:
          "Removed the leaked internal Discord channel ID, all raw worker-domain placeholders, source-availability claims, and dead issue-tracker links; added GNU/Linux and Video Shield coverage.",
      },
      {
        type: "legal",
        description:
          "Published LEGAL / 07 Accessibility Statement (WCAG 2.2 AA, EN 301 549, ADA, RPwD/IS 17802) across the website Legal Center, footer, and the desktop legal modal.",
      },
      {
        type: "security",
        description:
          "The worker now rejects Discord-token, Bearer, password, and authorization patterns with 400, hashes client addresses with a daily-rotating salt instead of storing plaintext IPs, and never accepts snowflake identifiers.",
      },
      {
        type: "security",
        description:
          "Grief-safe GDPR Art. 15/17: erasure and access require a client-generated erasure token whose salted hash is stored at the edge; added GET /api/user/logs and the token field to the web erase drawer.",
      },
      {
        type: "legal",
        description:
          "Opt-in now requires ticking the exact Charter §4 consent statement before the Opt in control becomes available.",
      },
      {
        type: "legal",
        description:
          "Unified all seven legal documents on the November 18, 2026 revision date and added consumer statutory-rights savings clauses (DPDP Act 2023, GDPR, UK GDPR, CCPA/CPRA).",
      },
    ],
  },
  {
    version: "1.5.2",
    title: "Accessible by Structure, Honest by Policy",
    date: "November 17, 2026",
    releaseType: "patch",
    summary:
      "A structural accessibility pass across every surface: skip links and landmarks, real focus traps and restoration, live status announcements, keyboard-only setup paths, and working reduced-motion, high-contrast, and text-scaling overrides. The legal set now matches the code, with a published accessibility statement and self-serve erasure in Settings.",
    highlights: [
      {
        type: "a11y",
        description:
          "Every surface now opens with a skip link and semantic landmarks, and every modal enforces role=dialog, aria-modal, Escape dismissal, focus trapping, and focus restoration to the exact trigger.",
      },
      {
        type: "a11y",
        description:
          "Settings → Appearance → Accessibility now truly overrides the OS with Auto/On/Off reduced motion and high contrast, plus 100/115/130% text scaling that reflows instead of clipping.",
      },
      {
        type: "a11y",
        description:
          "The Video Shield bookmarklet ships a keyboard-only path — copy the URL and add a bookmark — so dragging is never required (WCAG 2.2 2.5.7).",
      },
      {
        type: "a11y",
        description:
          "Live regions announce search counts, clipboard copies, IPC state, and quest readiness; the claim chime is paired with a visible Ready-to-claim badge and window title badge.",
      },
      {
        type: "legal",
        description:
          "Reconciled the Privacy Policy and Data Charter with the shipped client: opt-in telemetry is off with zero packets until consent, the erasure endpoint uses the device identifier, and the payload categories match what is actually sent.",
      },
      {
        type: "legal",
        description:
          "Added an Accessibility Statement covering the WCAG 2.2 AA target, keyboard shortcuts, motion and contrast controls, and feedback channels, published in the desktop legal modal and the website legal center.",
      },
      {
        type: "a11y",
        description:
          "Self-serve erasure is now available in Settings → Privacy (with the erasure identifier) and from the leaderboard footer, with focus-visible rings, 24px minimum targets, and keyboard-operable tabs throughout.",
      },
    ],
  },
  {
    version: "1.5.1",
    title: "Edge Authentication Hardening",
    date: "November 18, 2026",
    releaseType: "patch",
    summary:
      "A security-only edge update hardening administrator authentication and session isolation without changing the public leaderboard data model.",
    highlights: [
      {
        type: "security",
        description:
          "SEC: Hardened server-side PBKDF2 admin session authentication and strict HttpOnly cookie isolation.",
      },
      {
        type: "security",
        description:
          "Administrator mutations now require strict origin validation and CSRF tokens before any state change.",
      },
    ],
  },
  {
    version: "1.5.0",
    title: "Evergreen Autonomy & Self-Healing Architecture",
    date: "November 18, 2026",
    releaseType: "major",
    summary:
      "A zero-maintenance release: LunarQuest now discovers games through a resilient multi-endpoint registry cascade with a compressed baseline compiled into the binary, lets you pin and queue anything with per-game timers and offline JSON catalogs, keeps a personal achievements vault when the cloud is gone, and repairs its own corrupted state without crashing.",
    highlights: [
      {
        type: "arch",
        description:
          "Registry sync now cascades through an optional user-hosted HTTPS endpoint, Discord's v10, v9, and unversioned APIs, a mirror, the last-known-good cache, and a gzip baseline embedded in the binary — so game discovery survives every API bump or shutdown.",
      },
      {
        type: "arch",
        description:
          "Replaced the hardcoded campaign hero with a user-pinned Active Quest Queue stored in user_state.json; any of the 10,000+ catalog entries or a custom game can be queued and persists across restarts.",
      },
      {
        type: "feat",
        description:
          "Added per-game quest timers (10/15/30/60 minutes, custom, or continuous) in Settings → General and inside the custom game importer, so future Discord threshold changes need two clicks, not an app update.",
      },
      {
        type: "feat",
        description:
          "Expanded the custom game escape hatch: title, executable path, optional Discord application ID, app/process scanning, and JSON catalog import/export from disk — no server or release required.",
      },
      {
        type: "arch",
        description:
          "Direct IPC socket discovery now wraps Flatpak, Snap, XDG, TMPDIR, /run/user, and Windows named pipes 0–9, with tolerant serde defaults that ignore unknown fields from future Discord builds.",
      },
      {
        type: "feat",
        description:
          "Update checks now fail in four seconds and show a calm standalone local build notice; the leaderboard switches to a Local Ledger vault with lifetime quests, time, and orbs when the edge API is unreachable.",
      },
      {
        type: "feat",
        description:
          "Support reports that cannot reach the desk are saved locally and fall back to in-modal self-service: add the game directly or export a sanitized diagnostics JSON.",
      },
      {
        type: "security",
        description:
          "Added automatic corruption recovery: user_state.json, settings.json, and the detectable cache are backed up to a timestamped .bak and re-initialised instead of crashing on launch.",
      },
      {
        type: "ext",
        description:
          "Removed every obfuscated React class selector from the MV3 extension and bookmarklet; video quest handling now relies only on the quest route, semantic dialog roles, and standard media APIs.",
      },
      {
        type: "security",
        description:
          "Production CSP no longer permits localhost dev URLs, browser sourcemaps stay disabled outside debug builds, and the bundled extension exports its full MV3 folder from inside the installer.",
      },
    ],
  },
  {
    version: "1.4.1",
    title: "macOS Signature Fix & Clean-Download Hardening",
    date: "November 18, 2026",
    releaseType: "patch",
    summary:
      "A packaging and trust release: the macOS bundle is ad-hoc signed end to end (with a nested-runner signature baked in before hashing) to eliminate the \"is damaged and can't be opened\" error, Windows binaries carry complete publisher VERSIONINFO, download responses use clean binary headers, and a zero-quarantine terminal installer ships alongside the app.",
    highlights: [
      {
        type: "fix",
        description:
          "The macOS app and its embedded runner are now ad-hoc signed before bundling, and CI verifies the seal with codesign --verify --deep --strict, ending the \"damaged\" launch error on Apple Silicon.",
      },
      {
        type: "security",
        description:
          "Windows app and runner embed complete VERSIONINFO (CompanyName, FileDescription, ProductName, OriginalFilename, LegalCopyright) to avoid unsigned-binary heuristics.",
      },
      {
        type: "security",
        description:
          "Every release artifact is served with explicit content-type, attachment disposition, nosniff, and immutable caching, alongside a transparent SHA256SUMS manifest.",
      },
      {
        type: "feat",
        description:
          "Added zero-quarantine CLI installers (install.sh / install.ps1) that verify SHA-256 before installing, plus a copyable quick-install panel on the website.",
      },
      {
        type: "arch",
        description:
          "Standardized release profiles to opt-level 3 with no packers, and added a strict version governor (release:patch / release:major) that keeps every surface in lock-step.",
      },
    ],
  },
  {
    version: "1.4.0",
    title: "Zero-Trust Hardening & Unified Web Suite",
    date: "November 18, 2026",
    releaseType: "minor",
    summary:
      "A security-first release: locked-down Tauri capabilities and CSP, compile-time runner integrity, a symlink-safe sandbox jail, a hardened MV3 extension, and a server-gated Admin console, alongside accurate macOS detection, a sequential quest queue, and a rebuilt Swiss-monochrome web suite.",
    highlights: [
      {
        type: "security",
        description:
          "Scoped Tauri v2 capabilities to the exact commands, paths, and asset protocols the app uses, with a strict CSP and hardened response headers.",
      },
      {
        type: "security",
        description:
          "Verified the bundled runner binaries against a compile-time SHA-256 manifest and enforced a symlink-safe sandbox jail before any emulated process spawns.",
      },
      {
        type: "security",
        description:
          "Added Unix socket and Windows named-pipe UID/impersonation checks before writing presence, and gated the Admin console behind server-side authentication.",
      },
      {
        type: "ext",
        description:
          "Hardened the MV3 extension with MAIN-world isolation, a zero-fingerprinting surface, and a Discord-scoped bookmarklet for video quests.",
      },
      {
        type: "arch",
        description:
          "Fixed macOS Discord detection through $TMPDIR socket discovery, removed false-positive cross-OS .exe conflict warnings, and corrected darwin-versus-IPC fallback for Windows-only titles.",
      },
      {
        type: "arch",
        description:
          "Added a smart sequential quest queue that runs one 15:30 session at a time to avoid Discord ignoring concurrent sessions.",
      },
      {
        type: "ui",
        description:
          "Overhauled desktop hierarchy and obsidian surface luminance, aligned the global search input, and mapped sequential ⌘1–⌘6 navigation across every view.",
      },
      {
        type: "ui",
        description:
          "Added a live Rich Presence game-title preview, modal scroll-fade masks, and non-truncated runner command previews.",
      },
      {
        type: "web",
        description:
          "Rebuilt the landing site, public leaderboard, and Admin Mission Control in high-contrast Swiss monochrome with 3D scroll choreography, fixed sticky-navbar masking and Diagnostics SVG connections, and removed private-repo links from public UI.",
      },
      {
        type: "fix",
        description:
          "Corrected search-field icon gutters, sidebar shortcut order, and modal exit motion across every surface.",
      },
    ],
  },
  {
    version: "1.3.2",
    title: "Search, Shortcut & Surface Precision Pass",
    date: "November 18, 2026",
    releaseType: "patch",
    summary:
      "A zero-regression interaction pass across every view: shared search inputs with real icon gutters, sequential shortcut order, live Discord presence titles, consolidated conflict alerts, richer quest cards, host-aware runner controls, automatic IPC socket discovery, and masked modal scrolling.",
    highlights: [
      {
        type: "fix",
        description:
          "Replaced every search field with a shared flex-based input so the 14px magnifier and placeholder can never overlap, with a clear action whenever text is present.",
      },
      {
        type: "fix",
        description:
          "Renumbered sidebar shortcuts to match visual order: Quests 1, Video 2, Direct IPC 3, Leaderboard 4, Runners 5, Diagnostics 6.",
      },
      {
        type: "fix",
        description:
          "macOS conflict detection now rejects every .exe/.dll/.bat manifest target and requires real game install paths, eliminating the false-positive warning stack.",
      },
      {
        type: "fix",
        description:
          "Discord is detected via a live discord-ipc socket connect or the running Discord.app process, so macOS no longer shows 'Discord offline'.",
      },
      {
        type: "feat",
        description:
          "Win32-only quests use Direct Discord IPC instead of spawning placeholder .app stubs on macOS/Linux.",
      },
      {
        type: "ui",
        description:
          "The Discord presence preview now follows the selected game or custom tooltip, with a monogram artwork tile and a live elapsed timer.",
      },
      {
        type: "ui",
        description:
          "Quest cards gained ambient icon washes, geometric orb badges, semantic execution pills, an executable/Direct IPC mode popover, and live 15:00 progress rings.",
      },
      {
        type: "ui",
        description:
          "Runner cards now mark the host build, dim incompatible targets, disable cross-OS sandbox spawns, and scroll full command previews with a fade mask.",
      },
      {
        type: "feat",
        description:
          "Diagnostics scans discord-ipc-0 through discord-ipc-9 on mount across TMPDIR and /tmp, lighting every live socket in the topology and matrix.",
      },
      {
        type: "ui",
        description:
          "Settings replaces the stray accent swatch with a labeled token chip; inputs use a crisp 1px luminance focus ring instead of thick blue outlines.",
      },
      {
        type: "ui",
        description:
          "Legal, version history, settings, and setup surfaces now share 24px outer rhythm, masked scroll edges, and a 150ms scale/fade dialog transition with Back navigation in the setup guide.",
      },
      {
        type: "feat",
        description:
          "Start Queue runs one quest at a time (15:30 each) to avoid Discord ignoring concurrent sessions.",
      },
    ],
  },
  {
    version: "1.3.1",
    title: "Game Conflict Detection & Session Lifecycle Hardening",
    date: "November 17, 2026",
    releaseType: "patch",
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
    title: "25,000+ Game Library Integration",
    date: "November 15, 2026",
    releaseType: "minor",
    summary:
      "Integrated the complete 25,296-title detectable games directory using the official Discord detectable-applications API plus a bundled offline snapshot.",
    highlights: [
      {
        type: "feat",
        description:
          "Bundled the detectable games directory (detectable.json) and the official Discord API fallback.",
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
