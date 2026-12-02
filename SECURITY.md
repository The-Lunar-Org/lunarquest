# Security Policy (End-of-Life)

## Supported Versions
| Version | Status |
| :--- | :--- |
| `v2.1.4` & earlier | **End of Life (Unsupported)** |

LunarQuest is **retired**. The Lunar Org no longer issues official security patches or binary updates.

## For Fork Maintainers
If you fork LunarQuest to ship your own updates:
1. **Replace Updater Keys & Endpoints** in `src-tauri/tauri.conf.json` (`plugins.updater.pubkey` and `plugins.updater.endpoints`) with your own Tauri minisign keypair and release endpoint.
2. **Audit Dependencies** regularly with `pnpm audit` and `cargo audit` (automated in `.github/workflows/ci.yml`).
3. **Never commit secrets** (`.env`, signing keys, or API tokens) to your fork.
