# 🌙 LunarQuest Companion

<div align="center">

![LunarQuest Banner](public/app-icon.svg)

**Cross-Platform Game Presence Bridge & Activity Simulator**  
*Developed under Project Lunar &bull; 100% Original Architecture & Clean-Room Implementation*

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-macOS%20%7C%20Windows%20%7C%20Linux-indigo.svg)](#platform-support)
[![Architecture](https://img.shields.io/badge/Stack-Tauri%202%20%2B%20Rust%20%2B%20React%2019-cyan.svg)](#technical-architecture)
[![Privacy](https://img.shields.io/badge/Privacy-Zero%20Telemetry%20%7C%20Local%20Only-emerald.svg)](PRIVACY_POLICY.md)

</div>

---

## 🌟 Overview

**LunarQuest** is a developer companion and game presence emulation system engineered for cross-platform environments. It enables users on **macOS**, **Windows**, and **Linux** to simulate running games, manage rich presence states, and participate in Discord desktop quest campaigns without needing high-end gaming hardware on their primary workstation.

Unlike fragile scripts or copied projects, LunarQuest is built from scratch with an original Tauri 2 + Rust native backend, a cyber-lunar dark glassmorphism interface, and full lawyer-drafted legal documentation.

---

## 🚀 Key Features

### 1. 🎮 Dual-Engine Game Spoofing & Presence Emulation
- **OS Process / Window Title Emulation:**
  - **macOS:** Dynamically constructs sandboxed `.app` bundles with matching `CFBundleName` and `Info.plist` metadata, launching native runner windows with exact game titles that Discord's process scanner detects.
  - **Windows:** Dispatches native Win32 GUI windows with taskbar/system tray integration.
  - **Linux:** Manages lightweight runner processes recognized in `/proc/<pid>/cmdline` and X11 window properties.
- **Direct Local Discord IPC Socket Client:**
  - Native Rust implementation of the Discord local IPC protocol (Unix Domain Sockets on macOS/Linux at `$TMPDIR/discord-ipc-0` / `/run/user/<uid>/discord-ipc-0` and Named Pipes on Windows at `\\.\pipe\discord-ipc-0`).
  - Supports opcode 0 (Handshake) and opcode 1 (`SET_ACTIVITY`) frames with custom details, state, timestamps, and image assets with zero third-party cloud intermediaries.

### 2. ⏱️ Active Quest Progress Tracker
- Built-in 15-minute quest requirement countdown timer.
- Real-time progress bar with automatic celebratory visual milestone when the quest threshold is met.
- Single-click process termination that cleanly terminates simulated runners and purges temporary files.

### 3. 🎯 Preloaded Verified Quest Catalog + Remote Sync
- Pre-configured with popular verified Discord quest games: *Warhammer 40,000: Space Marine 2*, *Genshin Impact*, *Honkai: Star Rail*, *Zenless Zone Zero*, *The Finals*, *Lethal Company*, *Fortnite*, *VALORANT*, *Apex Legends*, *Overwatch 2*, *League of Legends*, *Helldivers 2*, *Minecraft*, and *Dead by Daylight*.
- Direct dynamic sync with Discord's public detectable applications directory (`/api/applications/detectable`).
- Support for custom games: input any Discord Application ID and title.

### 4. 🛡️ Privacy-First & Zero-Surveillance Architecture
- **Zero Credentials:** Never asks for or reads Discord tokens, passwords, or authentication secrets.
- **Zero Remote Telemetry:** No tracking beacons, analytics scripts, crash collectors, or external telemetry daemons.
- **Local Isolation:** All socket handshakes and process controls execute exclusively on the host workstation.

---

## 📦 Ready-to-Use Artifacts & Releases

Pre-compiled, production-ready release artifacts are staged in the `dist-release/` directory:

| Platform | File | Type | Description |
| :--- | :--- | :--- | :--- |
| **macOS** | `dist-release/LunarQuest_1.0.0_aarch64.dmg` | DMG Disk Image | Official Drag-and-Drop installer for Apple Silicon macOS (11.0+) |
| **macOS** | `dist-release/LunarQuest.app` | macOS App Bundle | Full standalone desktop application |
| **macOS** | `dist-release/lunarquest-runner-darwin` | Mach-O ARM64 | Lightweight standalone macOS runner binary |
| **Windows** | `dist-release/lunarquest-runner.exe` | PE32+ GUI Executable | Standalone Windows x86_64 runner (Windows 10/11, Wine, CrossOver) |
| **Linux** | `dist-release/lunarquest-runner-linux` | Static Musl ELF | Standalone Linux x86_64 static runner binary |

---

## 🛠️ CLI Runner Usage

The standalone runners can also be invoked directly from the command line:

```bash
# macOS Standalone Runner
./dist-release/lunarquest-runner-darwin --title "Warhammer 40,000: Space Marine 2"

# Windows Standalone Runner (cmd / PowerShell / Wine)
lunarquest-runner.exe --title "Warhammer 40,000: Space Marine 2"

# Linux Standalone Runner
./dist-release/lunarquest-runner-linux --title "Warhammer 40,000: Space Marine 2"
```

---

## ⚖️ Legal & Regulatory Documentation

Project Lunar provides thorough legal documentation written in formal legal terminology:

- 📜 [**Terms of Service**](TERMS_OF_SERVICE.md): License scope, user warranties, acceptable use policy, and dispute resolution.
- 🔒 [**Privacy Policy**](PRIVACY_POLICY.md): Comprehensive disclosure of local-only processing, zero remote telemetry, and COPPA/GDPR/CCPA compliance.
- 📑 [**End-User License Agreement (EULA)**](EULA.md): Grant of license, intellectual property covenants, and limitation of liability.
- ⚠️ [**Legal Disclaimer & Non-Affiliation Notice**](DISCLAIMER.md): Explicit notice of absolute non-affiliation with Discord Inc. and nominative trademark notices.
- 📄 [**License**](LICENSE): Standard open-source MIT License.

---

## 🏗️ Technical Architecture

```
Project Lunar/
├── dist-release/               # Compiled release bundles (.dmg, .app, .exe, runners)
├── runner-macos/               # Native macOS runner crate (Winit / Cocoa)
├── runner-windows/             # Cross-compiled Win32 GUI runner crate
├── runner-linux/               # Statically linked Linux runner crate
├── scripts/
│   ├── build-runners.mjs       # Cross-compiles & stages all 3 platform runners
├── src/                        # React 19 + TypeScript + Tailwind CSS Frontend
│   ├── components/             # Navbar, Catalog, IPC Bridge, Runners, Diagnostics, Legal
│   ├── data/                   # Verified Discord quest games database
│   └── types.ts                # TypeScript interfaces
├── src-tauri/                  # Tauri 2 Rust Backend
│   ├── src/
│   │   ├── discord_ipc.rs      # Direct Unix Domain Socket & Named Pipe IPC client
│   │   ├── process_manager.rs  # Sandboxed macOS bundle & process manager
│   │   ├── lib.rs              # Tauri command dispatchers
│   │   └── main.rs             # Application entrypoint
│   └── tauri.conf.json         # Tauri configuration
├── TERMS_OF_SERVICE.md         # Comprehensive Terms of Use
├── PRIVACY_POLICY.md           # Zero-telemetry Privacy Policy
├── EULA.md                     # End-User License Agreement
├── DISCLAIMER.md               # Third-party Non-Affiliation Notice
├── LICENSE                     # MIT License
└── package.json
```

---

## 💻 Building from Source

### Prerequisites
- Node.js (v20+ or v22+) & pnpm (`npm install -g pnpm`)
- Rust toolchain (Rust 1.80+ or latest stable)
- (Optional for Windows cross-compilation) `mingw-w64` (`brew install mingw-w64`) and target `x86_64-pc-windows-gnu`
- (Optional for Linux cross-compilation) target `x86_64-unknown-linux-musl`

### Build Steps

```bash
# 1. Clone repository and install dependencies
pnpm install

# 2. Compile all cross-platform runner binaries (macOS, Windows .exe, Linux)
node scripts/build-runners.mjs

# 3. Launch in development mode
pnpm tauri dev

# 4. Build production macOS .dmg installer and .app bundle
pnpm tauri build
```

---

## 📜 Disclaimer
*LunarQuest is an independent open-source developer tool and is NOT affiliated with, sponsored by, or endorsed by Discord Inc., Microsoft Corporation, Valve Corporation, or any game developer or publisher. All trademarks belong to their respective owners.*
