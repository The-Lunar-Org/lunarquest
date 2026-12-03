# Security Policy (End-of-Life)

## Supported Versions
| Version | Status |
| :--- | :--- |
| `v3.0.0` (Final Official Release) & earlier | **End of Life (Retired — Unsupported)** |

LunarQuest is **officially retired** at `v3.0.0`. The Lunar Org no longer issues official security patches, vulnerability fixes, or binary updates for any platform.

## Caution Regarding Community Updates
Any updates or builds released after `v3.0.0` come from **independent community forks**, not The Lunar Org. Before running any third-party build:
- Inspect the fork's source repository and commit history.
- Verify the build's SHA-256 checksums and Minisign/code signatures.
- Never run unverified binaries from untrusted sources.

## For Fork Maintainers
If you fork LunarQuest to ship your own updates:
1. **Replace Updater Keys & Endpoints** in `src-tauri/tauri.conf.json` (`plugins.updater.pubkey` and `plugins.updater.endpoints`) with your own Tauri minisign keypair and release endpoint.
2. **Audit Dependencies** regularly with `pnpm audit` and `cargo audit` (automated in `.github/workflows/ci.yml`).
3. **Never commit secrets** (`.env`, signing keys, or API tokens) to your fork.
