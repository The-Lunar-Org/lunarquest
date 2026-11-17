# LunarQuest Cloudflare Edge

Three isolated surfaces share one Cloudflare D1 ledger:

- Main: `https://lunarquest.pages.dev`
- Leaderboard: `https://lunarquest-leaderboard.pages.dev`
- Admin: `https://lunarquest-admin.pages.dev` (noindex, host-isolated)

## Build And Deploy

```bash
cd ..
pnpm cf:build
pnpm cf:deploy:main
pnpm cf:deploy:leaderboard
pnpm cf:deploy:admin
```

The main deployment is the Vite landing page. The leaderboard and admin sites are static source in `sites/`.

## Database

```bash
npx wrangler d1 execute lunarquest-ledger --remote --file=schema.sql
npx wrangler d1 execute lunarquest-ledger --remote --file=migrations/0002_admin_ops.sql
npx wrangler d1 execute lunarquest-ledger --remote --file=migrations/0003_erasure_hash.sql
```

All three Pages projects must use the same `DB` binding from the shared `wrangler.toml`
(`lunarquest-ledger`). The desktop app and leaderboard site call the canonical API at
`https://lunarquest.pages.dev/api/*`; the admin console stays same-origin on its own hostname
because its session cookies are host-bound, but it reads and writes the same D1 ledger.

The only initial state is:

```text
leaderboard_status = in_build
```

No users, orbs, quests, IP addresses, or Discord IDs are seeded.

Publish standings after verification:

```bash
npx wrangler d1 execute lunarquest-ledger --remote \
  --command="UPDATE system_state SET value = 'live' WHERE key = 'leaderboard_status';"
```

## Admin Secrets

Set these as encrypted Cloudflare secrets on the admin and main Pages projects:

- `ADMIN_PASSWORD_HASH` — 32-byte PBKDF2-SHA256 digest, hex encoded
- `ADMIN_PASSWORD_SALT` — 32 random bytes, hex encoded
- `ADMIN_SESSION_SIGNING_KEY` — 32 random bytes, hex encoded
- `HASH_PEPPER` — shared server-side pepper for rate-limit hashes

Set the same `HASH_PEPPER` on the leaderboard project. Never store plaintext credentials in source control, build output, or client bundles. Local-only values belong in the gitignored `.dev.vars`.

## Security Boundary

- Admin API is only available on the admin hostname.
- Admin sessions are HMAC-signed, HttpOnly, Secure, SameSite=Strict cookies bound to the auth version with a twelve-hour expiry.
- Every admin mutation requires a matching CSRF cookie/header pair; missing or mismatched tokens are rejected.
- Admin controls are not rendered as interactive until the server verifies the session.
- Support reports are stored in D1 for triage; the Discord webhook is an optional forward, not the system of record.
- Moderation can ban, reset, or erase a record; public queries exclude banned users.
- Password verification uses PBKDF2-SHA256 with 100,000 iterations, a per-deployment salt, and a constant-time digest comparison.
- Login failures are rate-limited by hashed IP: five failures per fifteen minutes, with a 400ms artificial delay. Successful authentication clears the failure bucket.
- Admin mutations require a strict matching Origin, same-origin fetch metadata, and the CSRF header/cookie pair.
- Public leaderboard fields exclude IPs, Discord IDs, tokens, emails, and private account data.
- Device-bound erasure uses the original anonymous device identifier.
- Payload limits, strict JSON checks, numeric clamping, CORS allowlisting, CSP, HSTS, frame denial, COOP/CORP, and permissions policy are enforced.
- Optional `DISCORD_REPORTS_WEBHOOK` is a rotated Discord webhook stored as a Pages secret. Reports are always stored in D1; webhook forwarding is best-effort and never blocks triage when absent.
