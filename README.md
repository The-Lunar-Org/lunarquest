# 🌙 LunarQuest

<div align="center">

<img src="https://img.shields.io/badge/LunarQuest-v1.0.0-6366f1?style=for-the-badge&logo=data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHBhdGggZmlsbD0id2hpdGUiIGQ9Ik0yMSAxMi4yOUE5IDkgMCAxIDEgMTEuNzEgM2E3IDcgMCAxIDAgOS4yOSA5LjI5eiIvPjwvc3ZnPg==" alt="LunarQuest v1.0.0"/>

**Cross-Platform Discord Quest Companion**  
*Native Tauri 2 · Rust · React 19 · macOS · Windows · Linux*

[![Platform](https://img.shields.io/badge/Platform-macOS%20%7C%20Windows%20%7C%20Linux-6366f1?style=flat-square)](https://github.com/topics/cross-platform)
[![Stack](https://img.shields.io/badge/Stack-Tauri%202%20%2B%20Rust%20%2B%20React%2019-06b6d4?style=flat-square)](https://tauri.app)
[![Privacy](https://img.shields.io/badge/Privacy-Zero%20Telemetry-10b981?style=flat-square)](#privacy)
[![License](https://img.shields.io/badge/License-Proprietary-ef4444?style=flat-square)](LICENSE)
[![Status](https://img.shields.io/badge/Status-Active-22c55e?style=flat-square)](#)

</div>

---

> **LunarQuest** is a premium closed-source desktop companion that lets you emulate game presence and complete Discord Quest campaigns on **any platform** — no gaming rig required. Built with a 100% original native Rust backend and a cyber-lunar glassmorphism UI.

---

## ✨ Features

| | Feature | Description |
|---|---|---|
| 🎮 | **Dual-Engine Emulation** | OS process emulation *and* direct Discord IPC socket — two independent paths to Quest detection |
| ⏱️ | **Quest Timer** | Live 15-minute progress bar with milestone celebration when the threshold is met |
| 🗂️ | **Verified Quest Catalog** | 14+ pre-configured popular Quest games, synced live from Discord's detectable-apps API |
| ➕ | **Custom Game Support** | Add any Discord Application ID with one click |
| 🔒 | **Zero Credentials** | Never asks for tokens, passwords, or any Discord account access |
| 📡 | **Zero Telemetry** | Fully local — no analytics, no crash reporting, no external calls except the Discord IPC socket |
| 🌐 | **Cross-Platform** | Native `.app` bundle construction on macOS, Win32 GUI on Windows, static ELF on Linux |

---

## 🎯 Supported Quest Games

LunarQuest ships with verified executables for all current Discord Quest titles:

| Game | Win32 Executable | macOS Bundle |
|---|---|---|
| Warhammer 40,000: Space Marine 2 | `Warhammer 40000 Space Marine 2.exe` | ✅ |
| Genshin Impact | `GenshinImpact.exe` | ✅ |
| Honkai: Star Rail | `StarRail.exe` | ✅ |
| Zenless Zone Zero | `ZenlessZoneZero.exe` | ✅ |
| THE FINALS | `Discovery.exe` | ✅ |
| Lethal Company | `Lethal Company.exe` | ✅ |
| Fortnite | `FortniteClient-Win64-Shipping.exe` | ✅ |
| VALORANT | `VALORANT-Win64-Shipping.exe` | ✅ |
| Apex Legends | `r5apex.exe` | ✅ |
| Overwatch 2 | `Overwatch.exe` | ✅ |
| League of Legends | `League of Legends.exe` | ✅ |
| Dead by Daylight | `DeadByDaylight-Win64-Shipping.exe` | ✅ |
| HELLDIVERS 2 | `helldivers2.exe` | ✅ |
| Minecraft | `Minecraft.exe` | ✅ |

---

## 📥 Download

> **Source code is not publicly available.** Pre-compiled release binaries are distributed via [Releases](../../releases).

| Platform | File | Notes |
|---|---|---|
| **macOS** (Apple Silicon) | `LunarQuest_1.0.0_aarch64.dmg` | Drag-and-drop installer, macOS 11.0+ |
| **macOS** (Intel) | `LunarQuest_1.0.0_x86_64.dmg` | macOS 10.15+ |
| **Windows** | `LunarQuest_1.0.0_x64-setup.exe` | Windows 10 / 11 |
| **Linux** | `lunarquest_1.0.0_amd64.AppImage` | Ubuntu, Debian, Arch, Fedora |
| **Runner (macOS)** | `lunarquest-runner-darwin` | Standalone CLI runner binary |
| **Runner (Windows)** | `lunarquest-runner.exe` | Standalone CLI runner binary |
| **Runner (Linux)** | `lunarquest-runner-linux` | Static Musl, no deps |

---

## 🏗️ Architecture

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
└── Cross-Platform Runners (Rust)
    ├── runner-macos        ← Cocoa / Winit macOS bundle runner
    ├── runner-windows      ← Win32 GUI runner (.exe)
    └── runner-linux        ← Static Musl ELF runner
```

---

## 🔒 Privacy

LunarQuest is built with a **zero-surveillance guarantee**:

- ❌ No Discord tokens or credentials ever read or stored
- ❌ No analytics, crash collectors, or telemetry
- ❌ No background services or auto-updates phoning home
- ✅ All IPC activity stays on your local machine
- ✅ Runs entirely offline except for the local Discord desktop socket

Full policy: [PRIVACY_POLICY.md](PRIVACY_POLICY.md)

---

## ⚖️ Legal

- [Terms of Service](TERMS_OF_SERVICE.md)
- [Privacy Policy](PRIVACY_POLICY.md)
- [End-User License Agreement](EULA.md)
- [Disclaimer & Non-Affiliation Notice](DISCLAIMER.md)

> LunarQuest is an **independent tool** and is in no way affiliated with, sponsored by, or endorsed by Discord Inc., Microsoft Corporation, Valve Corporation, or any game developer or publisher. All trademarks belong to their respective owners.

---

<div align="center">

**© 2026 Project Lunar Contributors — All Rights Reserved**  
*Proprietary software. Redistribution or modification without explicit written permission is prohibited.*

</div>
