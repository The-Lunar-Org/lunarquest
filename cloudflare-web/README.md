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
```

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

Set these only on the `lunarquest-admin` Pages project:

- `ADMIN_PASSWORD_HASH` — `hmac_sha256$<salt-hex>$<hash-hex>`
- `ADMIN_SESSION_SECRET` — 32 random bytes encoded as hex
- `HASH_PEPPER` — shared server-side pepper for rate-limit hashes

Set the same `HASH_PEPPER` on the main and leaderboard projects.

Never commit these values. The local one-time admin password is stored outside source control in `.commandcode/lunar-admin-credentials.txt`.

## Security Boundary

- Admin API is only available on the admin hostname.
- Admin sessions are HMAC-signed, HttpOnly, Secure, SameSite=Strict cookies with one-hour expiry.
- Password verification uses salted HMAC-SHA256 with a high-entropy generated password.
- Login is rate-limited by hashed IP: five attempts per fifteen minutes.
- Admin actions require same-origin browser requests.
- Public leaderboard fields exclude IPs, Discord IDs, tokens, emails, and private account data.
- Device-bound erasure uses the original anonymous device identifier.
- Payload limits, strict JSON checks, numeric clamping, CORS allowlisting, CSP, HSTS, frame denial, COOP/CORP, and permissions policy are enforced.
- Optional `DISCORD_REPORTS_WEBHOOK` must be a rotated Discord webhook stored as a Pages secret. Reports fail closed when it is absent.
