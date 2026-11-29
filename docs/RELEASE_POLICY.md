# Release policy: small patches vs major updates

Use the lightest path that can safely deliver the change.

## Small patch — no desktop rebuild

Use `release:small` for changes that are data or configuration only:

- Catalog metadata: quest title, category, reward, end date, live/popular flags
- New catalog campaigns that use an existing detection shape (`arkheron.exe`, etc.)
- Runtime feature visibility (`videoQuests`, `larpStudio`, `runners`, `diagnostics`, `setupGuide`)
- Announcements, maintenance notices, support/legal links
- Small copy changes inside those fields

```sh
node scripts/small-patch.mjs --file=patch.json --dry-run
node scripts/small-patch.mjs --file=patch.json
```

The script validates the same strict schema as the edge, writes only D1 (`system_state.runtime_config`
and `catalog_campaigns`), and performs **no build, signing, or deploy**. Clients pick the change up
on their next refresh (runtime config every 10 minutes; catalog on sync).

The admin console exposes the same runtime-config editor under **Release Config → Runtime Config**.

### Small-patch example

```json
{
  "runtimeConfig": {
    "schemaVersion": 1,
    "updatedAt": "",
    "announcement": {
      "active": true,
      "id": "arkheron-15m",
      "tone": "info",
      "title": "ARKHERON: let the 15 minutes finish",
      "body": "Discord credits the quest after the full session.",
      "href": ""
    },
    "features": {
      "videoQuests": true,
      "larpStudio": true,
      "runners": true,
      "diagnostics": true,
      "setupGuide": true
    },
    "catalogOverrides": [],
    "maintenance": { "active": false, "message": "" }
  },
  "catalogCampaigns": [
    {
      "id": "1428186199440228452",
      "name": "Arkheron",
      "category": "Action / Fantasy · Early Access",
      "questTitle": "ARKHERON Early Access Quest",
      "questDurationMinutes": 15,
      "questReward": "700 Orbs",
      "executables": [{ "name": "arkheron.exe", "os": "win32", "is_launcher": false }],
      "iconUrl": "https://cdn.discordapp.com/app-icons/1428186199440228452/59527077456c488199fddc75294895d5.webp?size=128",
      "iconHash": "59527077456c488199fddc75294895d5",
      "isPopular": true,
      "isLive": true,
      "taskType": "desktop",
      "endsAt": "2026-11-30T07:59:00Z"
    }
  ]
}
```

## Major update — full desktop build

Use the release pipeline for anything that changes the binary or the trust boundary:

- Rust/Tauri code, frontend code, dependencies, or build configuration
- New process-detection logic or executable formats
- Security fixes, permission/capability changes, updater changes
- Anything that needs a new installer, native signature, or platform runner
- A user-visible feature that the current client cannot render or execute

```sh
node scripts/bump-version.mjs patch
# update changelog
node scripts/release-pipeline.mjs build
node scripts/release-pipeline.mjs test
node scripts/release-pipeline.mjs publish-beta --version=X.Y.Z --rollout=10
node scripts/release-pipeline.mjs promote-stable --version=X.Y.Z --rollout=100
```

The pipeline builds all three platforms, signs the updater assets, stages the feeds, runs the
fail-closed gate, and deploys the public site. Windows/Linux are built on the remote WSL host;
macOS is built and ad-hoc signed locally.

### Linux build base

Build Linux bundles on the oldest base you support (Ubuntu 22.04). A binary built on
Ubuntu 24.04 links against glibc 2.39 and will not start on Ubuntu 22.04, Debian 12, or
RHEL 9. The release gate enforces this with:

```sh
node scripts/check-linux-glibc.mjs            # fails above GLIBC_2.35
node scripts/check-linux-glibc.mjs --verbose  # per-binary floor
```

### Channel promotion

A version is not live until `promote-stable` moves the gated manifest into
`/releases/latest.json` (the stable feed) and mirrors it to `/releases/stable/latest.json`.
Publishing a beta, bumping `package.json`, and updating the downloads page do not update
existing stable clients. After promotion, confirm the live feed reports the new version:

```sh
curl -fsSL https://lunarquest.pages.dev/releases/latest.json | jq -r .version
```

## Decision table

| Change | Small patch | Major update |
|---|---|---|
| Change a quest reward/date | Yes | No |
| Add a catalog campaign with an existing executable shape | Yes | No |
| Show a banner or maintenance notice | Yes | No |
| Hide a tab temporarily | Yes | No |
| Change executable names or detection behavior | No | Yes |
| Change Rust/Tauri/frontend code | No | Yes |
| Security/permission/updater changes | No | Yes |
| New installer or platform support | No | Yes |
