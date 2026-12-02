# Contributing & Forking Guide

LunarQuest is **retired** by The Lunar Org, but the codebase is open-source (MIT) so anyone can fork it, add features, and ship their own updates.

## How to Fork & Build Your Own Updates

1. **Fork this repository** on GitHub.
2. **Install prerequisites:**
   - Node.js 22+ and `pnpm` 10+
   - Rust (`stable` toolchain via `rustup`)
   - Tauri 2 OS prerequisites (Xcode Command Line Tools on macOS, WebView2/MSVC on Windows, `libwebkit2gtk-4.1-dev` on Linux)
3. **Install dependencies & run locally:**
   ```bash
   pnpm install
   pnpm tauri dev
   ```
4. **Build installers:**
   ```bash
   pnpm tauri build
   ```
5. **Shipping updates in your fork:**
   - Update `version` in `package.json`, `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json`.
   - To enable auto-updates for your fork's users, generate a new minisign keypair (`pnpm tauri signer generate`) and update `plugins.updater` in `src-tauri/tauri.conf.json`.
   - Enable GitHub Actions in your fork to run `.github/workflows/ci.yml` and `.github/workflows/release.yml` automatically.
