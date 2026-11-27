<div align="center">

<img src="public/logo.png" width="120" height="120" alt="LunarQuest Emblem" style="border-radius: 26px; box-shadow: 0 10px 30px rgba(0,0,0,0.6);" />

# LunarQuest

**Cross-Platform Discord Quest Companion**  
*Native Tauri 2 · Rust · React 19 · macOS · Windows · Linux*

[![Platform](https://img.shields.io/badge/Platform-macOS%20%7C%20Windows%20%7C%20Linux-white?style=flat-square)](https://github.com/topics/cross-platform)
[![Organization](https://img.shields.io/badge/Organization-The%20Lunar%20Org-white?style=flat-square)](https://github.com/The-Lunar-Org)
[![Stack](https://img.shields.io/badge/Stack-Tauri%202%20%2B%20Rust%20%2B%20React%2019-white?style=flat-square)](https://tauri.app)
[![Privacy](https://img.shields.io/badge/Privacy-Zero%20Telemetry-white?style=flat-square)](#privacy)
[![License](https://img.shields.io/badge/License-Proprietary-white?style=flat-square)](LICENSE)
[![Status](https://img.shields.io/badge/Release-v2.0.14-white?style=flat-square)](#)
[![Runners](https://img.shields.io/badge/Runners-Active-white?style=flat-square)](#)

</div>

---

## Release paths

- **Small patch, no desktop rebuild:** catalog metadata, new campaigns, notices, feature visibility, and support links use `node scripts/small-patch.mjs --file=patch.json`. It validates the same strict schema and writes D1 only. See [docs/RELEASE_POLICY.md](docs/RELEASE_POLICY.md).
- **Major desktop update:** native code, dependencies, security, executable detection, installers, or new client behavior require the version bump plus `node scripts/release-pipeline.mjs build`, `test`, `publish-beta`, and `promote-stable` across macOS, Windows, and Linux.

## Downloads (v2.0.14 Release)

Download verified production binaries from the [LunarQuest downloads page](https://lunarquest.pages.dev/downloads/). The page always lists the latest published (SHA-256 verified) installers and shows an honest in-build state when a newer source version is still being packaged.

| Platform | Download Link | Description |
|:---|:---|:---|
| **macOS (Installer)** | [**Open downloads**](https://lunarquest.pages.dev/downloads/) | Full GUI Desktop App (`Apple Silicon arm64`) |
| **Windows (Installer)** | [**Open downloads**](https://lunarquest.pages.dev/downloads/) | Full desktop installer (`x64`, MSI also available) |
| **Linux (Package)** | [**Open downloads**](https://lunarquest.pages.dev/downloads/) | Full desktop package (`x64`, RPM also available) |

---

## Version History & Non-Skipping SemVer Policy

LunarQuest strictly adheres to **Semantic Versioning (`MAJOR.MINOR.PATCH`) without skipping version increments**:

* **v1.0.0 → v1.0.9**: Core foundation, dual-engine process & IPC emulation, stability, and diagnostics.
* **v1.1.0 → v1.1.9**: 25,296-title detectable games library integration, multi-binary selector, CDN assets, and cloud feeds.
* **v1.2.0 → v1.2.1**: Cyber-Lunar monochrome overhaul, mandatory EULA onboarding, community hub, and interactive in-app changelog.
* **v1.3.0**: Platform-native desktop shell, adaptive macOS/Windows/Linux window chrome, command palette, settings inspector, premium motion, and accessibility pass.
* **v1.3.1**: Game conflict detection, session lifecycle hardening, per-game executable selector, and premium UI polish.
* **v1.3.2**: Search-field icon fix, strict macOS conflict detection, live IPC socket detection, IPC-mode Win32 quests, a 2-column Direct IPC layout, and a sequential Start Queue.
* **v1.4.0**: Zero-trust security hardening, compile-time runner integrity, symlink-safe sandbox, hardened MV3 extension, server-gated Admin, accurate macOS detection, sequential quest queue, and a rebuilt Swiss-monochrome web suite.
* **v1.4.1**: macOS ad-hoc bundle/runner signing (no "damaged" error), complete Windows VERSIONINFO metadata, clean download headers, and zero-quarantine CLI installers.

View the full timeline from origin to current release in [CHANGELOG.md](CHANGELOG.md) or open the **Changelog** modal directly inside the app.

---

> **LunarQuest** is a closed-source desktop companion for emulating game presence and completing Discord Quest campaigns on any platform. The backend is native Rust; the UI is React.

---

## Features

| Feature | Description |
|---|---|
| **Dual-Engine Emulation** | OS process emulation *and* direct Discord IPC socket — two independent paths to Quest detection |
| **Quest Timer** | Live 15-minute progress bar with milestone celebration when the threshold is met |
| **25,000+ Game Library** | Powered by the official Discord detectable-applications API and a bundled offline snapshot, with instant search and disk caching |
| **Multi-Executable Engine** | Inspect & select any platform binary or launcher target with cross-platform fallback |
| **Custom Game Support** | Add any Discord Application ID and executable with one click |
| **Zero Credentials** | Never asks for tokens, passwords, or any Discord account access |
| **Zero Analytics** | No analytics or crash reporting. Optional leaderboard is opt-in; a minimal identifier-free compliance check keeps rights-holder removals current. |
| **Cross-Platform** | Native `.app` bundle construction on macOS, Win32 GUI on Windows, static ELF on Linux |

---

## Supported Quest Games

LunarQuest ships with 46+ verified Quest games out of the box, with instant search across all 25,296 detectable games from the official Discord detectable-applications API and bundled snapshot:

| Game | Win32 Executable | macOS Bundle | Linux ELF |
|---|---|---|---|
| Warhammer 40,000: Space Marine 2 | `Warhammer 40000 Space Marine 2.exe` | Yes | Yes |
| Genshin Impact | `genshinimpact.exe` | Yes | Yes |
| Honkai: Star Rail | `StarRail.exe` | Yes | Yes |
| Zenless Zone Zero | `ZenlessZoneZero.exe` | Yes | Yes |
| THE FINALS | `Discovery.exe` | Yes | Yes |
| Lethal Company | `Lethal Company.exe` | Yes | Yes |
| Fortnite | `FortniteClient-Win64-Shipping.exe` | Yes | Yes |
| VALORANT | `VALORANT-Win64-Shipping.exe` | Yes | Yes |
| Apex Legends | `r5apex.exe` | Yes | Yes |
| Overwatch 2 | `Overwatch.exe` | Yes | Yes |
| League of Legends | `League of Legends.exe` | Yes | Yes |
| Dead by Daylight | `DeadByDaylight-Win64-Shipping.exe` | Yes | Yes |
| HELLDIVERS 2 | `helldivers2.exe` | Yes | Yes |
| Minecraft | `Minecraft.exe` | Yes | Yes |
| Grand Theft Auto V / GTA Online | `GTA5.exe` | Yes | Yes |
| The Sims 4 | `TS4_x64.exe` | Yes | Yes |
| Destiny 2 | `destiny2.exe` | Yes | Yes |
| World of Warcraft | `_retail_/wow.exe` | Yes | Yes |
| Marvel Rivals | `Marvel-Win64-Shipping.exe` | Yes | Yes |
| Wuthering Waves | `Client-Win64-Shipping.exe` | Yes | Yes |
| Once Human | `ONCE_HUMAN.exe` | Yes | Yes |
| Monster Hunter: World | `MonsterHunterWorld.exe` | Yes | Yes |
| Call of Duty: Warzone | `cod.exe` | Yes | Yes |
| Counter-Strike 2 | `cs2.exe` | Yes | Yes |
| Rainbow Six Siege | `RainbowSix.exe` | Yes | Yes |
| Rocket League | `RocketLeague.exe` | Yes | Yes |
| Cyberpunk 2077 | `Cyberpunk2077.exe` | Yes | Yes |
| Baldur's Gate 3 | `bg3.exe` | Yes | Yes |
| Diablo IV | `Diablo IV.exe` | Yes | Yes |
| Path of Exile | `PathOfExile_x64.exe` | Yes | Yes |
| Roblox | `RobloxPlayerBeta.exe` | Yes | Yes |
| Palworld | `Palworld-Win64-Shipping.exe` | Yes | Yes |
| Black Myth: Wukong | `b1-Win64-Shipping.exe` | Yes | Yes |
| Warframe | `Warframe.x64.exe` | Yes | Yes |
| THRONE AND LIBERTY | `TL.exe` | Yes | Yes |
| PUBG: BATTLEGROUNDS | `TslGame.exe` | Yes | Yes |
| Teamfight Tactics | `League of Legends.exe` | Yes | Yes |
| Escape from Tarkov | `EscapeFromTarkov.exe` | Yes | Yes |
| ELDEN RING | `eldenring.exe` | Yes | Yes |
| EA SPORTS FC 24 / 25 | `FC24.exe` / `FC25.exe` | Yes | Yes |
| *+ 25,250 more detectable games* | *Auto-configured* | Yes | Yes |

---

## Download

> **Source code is not publicly available.** Pre-compiled binaries and SHA-256 checksums are distributed through the [verified downloads page](https://lunarquest.pages.dev/downloads/). Tagged builds also publish full platform installers through GitHub Releases.

| Platform | File | Notes |
|---|---|---|
| **macOS** (Apple Silicon) | `LunarQuest_2.0.14_aarch64.dmg` | Drag-and-drop installer, macOS 11.0+ |
| **Windows** (x64) | `LunarQuest_2.0.14_x64-setup.exe` | NSIS desktop installer |
| **Windows** (x64 MSI) | `LunarQuest_2.0.14_x64_en-US.msi` | Managed deployment package |
| **Linux** (x64 DEB) | `LunarQuest_2.0.14_amd64.deb` | Debian / Ubuntu desktop package |
| **Linux** (x64 RPM) | `LunarQuest-2.0.14-1.x86_64.rpm` | Fedora / RPM desktop package |
| **Runner (macOS)** | `lunarquest-runner-darwin` | Standalone CLI runner binary |
| **Runner (Windows)** | `lunarquest-runner.exe` | Standalone CLI runner binary |
| **Runner (Linux)** | `lunarquest-runner-linux` | Static Musl, no deps |

---

## Compliance & Release Hygiene

- **Signed kill-switch** — Admin-controlled `blocked_app_ids` and `disabled_features` are published as a signed ECDSA P-256 manifest at `/api/v2/compliance`; desktop clients apply it within minutes without a rebuild. Configure the secret with `wrangler pages secret put COMPLIANCE_PRIVATE_KEY`; the pinned public key lives in `src/lib/compliance.ts`. Rotate both halves with `node scripts/generate-compliance-key.mjs`.
- **Licence audit** — `pnpm licenses:audit` regenerates `THIRD_PARTY_NOTICES.txt` and fails on GPL/AGPL/LGPL/SSPL contamination.
- **Binary path scrub** — `.cargo/config.toml` and the release scripts apply `--remap-path-prefix`, so personal build paths never reach release binaries or panic strings.
- **Privacy controls** — Settings → Privacy & Data exposes JSON export and authenticated cloud + local erasure.

---

## Architecture

```
LunarQuest
├── Tauri 2 host (Rust)
│   ├── discord_ipc.rs      ← Direct Unix socket / Named Pipe IPC client
│   ├── process_manager.rs  ← Sandboxed game-named process spawner
│   └── lib.rs              ← Tauri command dispatcher
│
├── React 19 + TypeScript UI
│   ├── QuestCatalog        ← Game picker + search + filter
│   ├── ActiveQuestBar      ← Live 15-min countdown + progress
│   ├── DirectIpcController ← Manual IPC connection panel
│   └── SystemDiagnostics   ← Discord & process health view
│
└── Cross-Platform Runners (Rust) — runners/
    ├── macos              ← Cocoa / Winit macOS bundle runner
    ├── windows            ← Win32 GUI runner (.exe)
    └── linux              ← Static Musl ELF runner
```

---

## Privacy

LunarQuest is built with a **zero-surveillance guarantee**:

- No Discord tokens or credentials ever read, captured, or stored
- No tracking cookies, analytics SDKs, advertising identifiers, or background telemetry
- No Discord tokens, cookies, messages, or account storage are read
- All IPC activity stays on your local machine
- Leaderboard participation is strictly opt-in and off on a fresh install (GDPR Art. 6(1)(a))
- Update checks and the signed rights-holder compliance manifest send no personal identifiers
- Settings → Privacy & Data provides one-click JSON export and authenticated cloud + local erasure

Full policy: [PRIVACY_POLICY.md](docs/legal/PRIVACY_POLICY.md) | [Data Collection Charter](docs/legal/LEGAL_DATA_COLLECTION_CHARTER.md)

---

## Legal & Artwork Attribution

- [Terms of Service](docs/legal/TERMS_OF_SERVICE.md)
- [Privacy Policy](docs/legal/PRIVACY_POLICY.md)
- [End-User License Agreement](docs/legal/EULA.md)
- [Disclaimer & Non-Affiliation Notice](docs/legal/DISCLAIMER.md)
- [DMCA & IP Takedown Policy](docs/legal/DMCA_POLICY.md)
- [Open-Source Licences](docs/legal/OPEN_SOURCE_NOTICES.md)
- [Third-Party Notices](THIRD_PARTY_NOTICES.txt)

> **Non-Affiliation Notice:** LunarQuest is an independent, unofficial utility and is not affiliated with, endorsed by, sponsored by, or connected to Discord Inc., Valve Corporation, Riot Games, Sony Interactive Entertainment, Rockstar Games, or any listed game publisher. All trademarks, service marks, and game titles belong to their respective owners.
>
> **Brand & Artwork Notice:** The LunarQuest geometric mark and user-interface styling are original creations of The Lunar Org (https://github.com/The-Lunar-Org). The repository bundles no third-party logos, console badges, game cover art, or publisher artwork. Game titles and application IDs appear only for nominative technical identification. Rights-holder requests are handled through the [DMCA & IP Takedown Policy](docs/legal/DMCA_POLICY.md) and the signed remote compliance kill-switch.

---

## Contact & Support

For licensing inquiries, bug reports, and support:  
- **Email:** [contact.theraj01@gmail.com](mailto:contact.theraj01@gmail.com)  
- **Organization:** [The Lunar Org on GitHub](https://github.com/The-Lunar-Org)

---

<div align="center">

**© 2026 The Lunar Org (https://github.com/The-Lunar-Org) — All Rights Reserved**  
*Proprietary software. Published and maintained by The Lunar Org.*

</div>
