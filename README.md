<div align="center">

<img src="public/logo.png" width="120" height="120" alt="LunarQuest Emblem" style="border-radius: 26px; box-shadow: 0 10px 30px rgba(0,0,0,0.6);" />

# LunarQuest (Retired / Open Source)

> **END OF LIFE NOTICE:** Official development and updates for LunarQuest by **The Lunar Org** have been **retired**.  
> The source code is now **open-source under the MIT License** so anyone can fork it, add features, and ship their own updates.

[![Status](https://img.shields.io/badge/Status-Retired%20%2F%20EOL-red?style=flat-square)](#)
[![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)](LICENSE)
[![Forks Welcome](https://img.shields.io/badge/Forks-Welcome-blue?style=flat-square)](CONTRIBUTING.md)
[![Patreon](https://img.shields.io/badge/Patreon-Lunar%20Buz-FF424D?style=flat-square&logo=patreon&logoColor=white)](https://www.patreon.com/1tsLunar)
[![Stack](https://img.shields.io/badge/Stack-Tauri%202%20%2B%20Rust%20%2B%20React%2019-white?style=flat-square)](https://tauri.app)

</div>

---

## Fork & Build Your Own Updates

Since upstream no longer ships updates, you are encouraged to fork this repository and build your own releases:

```bash
# 1. Fork on GitHub, then clone your fork
git clone https://github.com/<your-username>/lunarquest.git
cd lunarquest

# 2. Install dependencies
pnpm install

# 3. Run in development
pnpm tauri dev

# 4. Build desktop installers (macOS / Windows / Linux)
pnpm tauri build
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to configure your own updater keys and GitHub Actions CI in a fork.

---

## Legal & Documentation

- [LICENSE](LICENSE) — MIT Open-Source License
- [TERMS.md](TERMS.md) — End-of-Life & As-Is Terms of Use
- [PRIVACY.md](PRIVACY.md) — Zero-Telemetry Privacy Policy
- [SECURITY.md](SECURITY.md) — End-of-Life Security Policy
- [CONTRIBUTING.md](CONTRIBUTING.md) — Forking & Build Guide
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) — Community Code of Conduct
