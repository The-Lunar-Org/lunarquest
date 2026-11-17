# 🌙 LunarQuest Cloudflare Web Platform & Leaderboard

A high-performance, edge-hosted community dashboard and verified quest analytics platform built for **Cloudflare Pages**, **Workers Functions**, and **Cloudflare D1**.

---

## 🌟 Key Features

- **Edge-Fast Community Leaderboard:** Real-time rankings of active LunarQuest runners with rank badges, public handles, OS platforms, and completed quest counts.
- **Quest History Inspector:** Deep-dive modal inspecting individual quest logs, durations, and Discord Orbs claimed.
- **Global Network Counters:** Aggregates total community quests, emulated hours, active runners, and top quest games.
- **Live Search & Filter:** Instant filtering by OS platform (macOS, Windows, Linux) and sorting by quests or hours.
- **Strict Data Minimization & Privacy Shield:** Automatically blocks sensitive keywords (e.g. `token`, `password`, `cookie`) and adheres to **GDPR Article 6(1)(a)** and **CCPA**.
- **GDPR Article 17 Erasure:** Built-in self-service erasure button ("Right to be Forgotten") allowing any user to permanently expunge their data at any time.

---

## 🚀 Quick Deployment to Cloudflare

### Method 1: Cloudflare Pages Direct Deploy (Fastest)

```bash
cd cloudflare-web

# 1. Login to Cloudflare
npx wrangler login

# 2. Deploy directly to Cloudflare Pages
npx wrangler pages deploy ./public --project-name=lunarquest-network
```

### Method 2: Cloudflare D1 Database Provisioning (Optional Persistent Edge DB)

```bash
# 1. Create a Cloudflare D1 database
npx wrangler d1 create lunarquest-db

# 2. Apply the schema
npx wrangler d1 execute lunarquest-db --file=./schema.sql

# 3. Seed initial community stats
npx wrangler d1 execute lunarquest-db --file=./seed.sql

# 4. Bind the database in wrangler.toml
```

### Method 3: Local Development Server

Run the built-in local development server simulating Cloudflare Pages Functions:

```bash
cd cloudflare-web
npm run dev
# Server will start at http://localhost:8787
```

---

## 🔒 Data Safety & Legal Charter Summary

| What is Collected (Safe Data) | What is NEVER Collected (Forbidden) |
|---|---|
| User-chosen public handle (e.g. `AstroRunner#4021`) | 🛑 Zero Discord tokens, sessions, or cookies |
| Operating System category (`macOS`, `Windows`, `Linux`) | 🛑 Zero passwords, email addresses, or phone numbers |
| Completed quest title & game name | 🛑 Zero private messages, chat logs, or friends lists |
| Emulated duration (minutes) & estimated Orbs | 🛑 Zero persistent IP address logs (scrubbed at edge) |
| Client application version (e.g. `1.1.0`) | 🛑 Zero local computer files or directory scanning |

For complete legal disclosures, inspect [LEGAL_DATA_COLLECTION_CHARTER.md](file:///Users/raj/Documents/Project/Project%20Lunar/LEGAL_DATA_COLLECTION_CHARTER.md) and [PRIVACY_POLICY.md](file:///Users/raj/Documents/Project/Project%20Lunar/PRIVACY_POLICY.md).
