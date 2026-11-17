# 🌙 LunarQuest Cloudflare Web Edge & Telemetry Gateway

High-performance, minimal monochrome web platform deployed on **Cloudflare Pages & Workers Edge Functions** with Supabase storage integration.

---

## ⚡ Quick Deployment with Cloudflare Wrangler

### 1. Prerequisites
- Node.js 18+
- Cloudflare Account with Pages / Workers access

### 2. Local Development (Instant Simulation)
Runs a zero-dependency lightweight local server simulating Cloudflare Pages Functions:
```bash
npm run cf:dev
# Access at http://localhost:8787
```

Alternatively, run with Wrangler Pages Dev:
```bash
npm run cf:pages
# or: npx wrangler pages dev cloudflare-web/public
```

---

## 🚀 Production Deployment to Cloudflare Pages (`.pages.dev`)

### Step 1: Login to Cloudflare Wrangler
```bash
npx wrangler login
```

### Step 2: Deploy Pages Project
```bash
npm run cf:deploy
# Or directly:
npx wrangler pages deploy cloudflare-web/public --project-name=lunarquest-leaderboard
```

Your web dashboard will be live at:
`https://lunarquest-leaderboard.pages.dev` (or your customized `.pages.dev` domain).

---

## 🗄️ Database & Storage Bindings (Cloudflare D1 & Supabase)

### Cloudflare D1 Database (Edge SQL)
To initialize a distributed edge SQL database:
```bash
# 1. Create the D1 database
npx wrangler d1 create lunarquest-db

# 2. Paste the generated database_id into cloudflare-web/wrangler.toml:
# [[d1_databases]]
# binding = "DB"
# database_name = "lunarquest-db"
# database_id = "<your-id-here>"

# 3. Apply schema
npx wrangler d1 execute lunarquest-db --file=./cloudflare-web/schema.sql
```

### Supabase Storage & Remote Vault
Configure your Supabase credentials in `cloudflare-web/wrangler.toml` or via the Cloudflare Pages Dashboard (**Settings > Environment Variables**):
- `SUPABASE_URL`: `https://<project-ref>.supabase.co`
- `SUPABASE_ANON_KEY`: `<anon-key>`
- `ADMIN_PASSWORD`: `Him@2009@Lunar`
- `LUNAR_SECURITY_TARGET`: `1572149879281688636`
- `DISCORD_SECURITY_WEBHOOK_URL`: Discord webhook targeting channel `1572149879281688636`

---

## 🧩 Companion Chrome Extension Ingestion

The Chrome companion extension (`lunarquest-extension/`) transmits completed video campaign telemetry directly to the edge gateway:

```javascript
// Payload schema for /api/telemetry/quest-complete
{
  "user_id": "usr_lunar_ext_01",
  "username": "ChromeVanguard#771",
  "discord_id": "1199345678901234567",
  "game_name": "Genshin Impact",
  "quest_title": "GENSHIN 5.2 VIDEO WATCH CAMPAIGN",
  "duration_minutes": 15,
  "orbs_earned": 700,
  "platform": "Chrome Extension v1.2.0",
  "client_version": "1.2.0-ext"
}
```

The gateway automatically registers and aggregates extension users alongside desktop runners in both the public telemetry counters and the admin dashboard.

---

## 🛡️ Security Architecture & Breach Dispatch

1. **Public Protection Tier (Zero-Trust Cover):**
   - General visitors see aggregate community metrics, Cloudflare DDoS mitigation status, and GDPR compliance docs.
   - Individual usernames, Discord IDs, and runner IPs remain masked behind the Anti-Scraping vault cover.
2. **Admin Moderation Tier (`Him@2009@Lunar`):**
   - Unmasks individual profiles, exact quest tallies, Discord snowflake IDs, and runner IPs.
   - Enables one-click Discord Profile cards (`https://discord.com/users/<discord_id>`), IP Bans, and quest resets.
3. **Automated Incident Dispatch (`1572149879281688636`):**
   - Any incorrect security key attempt immediately generates a tamper-evident incident log and dispatches a high-priority alert to Discord target channel `1572149879281688636`.

---

## 🔄 Live GitHub Repository Stats Sync

Synchronize live Cloudflare community metrics directly into the GitHub repository `README.md` shield badges:
```bash
npm run sync:stats
```
Updated Shields:
- `[![Runners](https://img.shields.io/badge/Runners-15-black?style=flat-square&logo=cloudflare&logoColor=white)](#)`
- `[![Quests](https://img.shields.io/badge/Quests%20Done-396-black?style=flat-square)](#)`
- `[![Orbs](https://img.shields.io/badge/Orbs%20Claimed-277.2K-black?style=flat-square)](#)`
