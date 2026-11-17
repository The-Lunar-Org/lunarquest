# 🛡️ LUNARQUEST: SAFE DATA COLLECTION & LEGAL TRANSPARENCY CHARTER

**Published by Project Lunar**  
**Effective Date:** November 16, 2026  
**Infrastructure Host:** Cloudflare Global Edge Network  

---

## 1. PURPOSE OF THIS CHARTER
This Charter establishes the strict legal, architectural, and data privacy boundaries governing the **LunarQuest Public Community Leaderboard & Quest Analytics Platform**. It serves as an unambiguous guarantee to our users regarding what data is safe to collect, why it is safe, and how user privacy is safeguarded against surveillance and credential theft.

---

## 2. THE FUNDAMENTAL ARCHITECTURAL RULE: ZERO CREDENTIALS
> **CRITICAL LEGAL NOTICE:**  
> Under NO circumstance does LunarQuest, Project Lunar, or our Cloudflare API ever capture, ask for, store, transmit, or inspect your **Discord authentication token**, passwords, Multi-Factor Authentication (MFA) codes, email addresses, or direct messages.
> 
> Harvesting account tokens is a violation of federal computer crime laws (e.g. the US Computer Fraud and Abuse Act - CFAA), international privacy statutes (GDPR / CCPA), and Discord's Terms of Service. LunarQuest is strictly engineered to ensure **zero credential extraction**.

---

## 3. DATA TAXONOMY: WHAT IS SAFE TO TAKE VS WHAT IS FORBIDDEN

| Data Category | Classification | Safe to Collect? | Explanation & Safeguard |
|:---|:---|:---:|:---|
| **Public Pseudonym** (e.g. `AstroRunner#4021`) | Voluntary Identifier | ✅ **SAFE** | User-chosen alias. No real names. Does not reveal real-world identity. |
| **Operating System** (e.g. `macOS arm64`, `Windows x64`) | Aggregate Metadata | ✅ **SAFE** | Standard high-level OS identifier to verify cross-platform runner stability. |
| **Quest Name & Game Title** (e.g. `Delta Force`) | Gameplay Activity | ✅ **SAFE** | Public Discord promotional campaign name. Contains zero private data. |
| **Emulated Duration** (e.g. `15 min`) | Performance Metric | ✅ **SAFE** | Standard timer elapsed to prove quest milestone completion. |
| **Estimated Rewards** (e.g. `700 Orbs`) | Public Game Metric | ✅ **SAFE** | Publicly known reward value set by Discord. |
| **Client Version** (e.g. `1.5.1`) | Build Metadata | ✅ **SAFE** | Used only to verify runner compatibility; contains no personal data. |
| **Device Identifier** (random UUID) | Erasure Key | ✅ **SAFE** | Stored only as a one-way hash so you can erase your own record without an account. |
| **Discord Auth Token / Session Cookies** | Account Credential | 🛑 **STRICTLY FORBIDDEN** | **NEVER COLLECTED.** Immediate violation of privacy laws. |
| **Passwords, Emails, Phone Numbers** | Sensitive PII | 🛑 **STRICTLY FORBIDDEN** | **NEVER COLLECTED.** Zero personal identification requested. |
| **Direct Messages & Chat Histories** | Private Communications | 🛑 **STRICTLY FORBIDDEN** | **NEVER COLLECTED.** Intra-device socket never reads messages. |
| **Local File Paths & Disk Contents** | Private Filesystem | 🛑 **STRICTLY FORBIDDEN** | **NEVER COLLECTED.** LunarQuest stays within sandboxed workspace. |
| **Persistent Plaintext IP Addresses** | Network Identifier | 🛑 **STRICTLY FORBIDDEN** | Cloudflare Edge strips/anonymizes IP before writing to database. |

---

## 4. LEGAL BASIS FOR PROCESSING (GDPR ARTICLE 6(1)(a))
Participation in the Community Leaderboard is strictly **opt-in**:
- **Default State:** 100% Offline & Zero Telemetry. If you do not opt in, nothing is ever transmitted.
- **Opt-In Requirement:** The user must explicitly enable the **Community leaderboard** toggle in Settings → Privacy, which carries the consent text:  
  *"I agree to share my public alias, platform, and completed quest statistics on the public LunarQuest leaderboard."*
- **Revocability:** Consent may be withdrawn at any time by disabling the toggle in LunarQuest settings, or by using **Erase my leaderboard data** in Settings → Privacy.

---

## 5. STATUTORY RIGHTS (GDPR & CCPA/CPRA)

### 5.1 Right to Erasure ("Right to be Forgotten" - GDPR Article 17)
Any user who has submitted data to the leaderboard can permanently erase their profile and all associated quest history at any time without providing a reason:
- **Desktop App:** Settings → Privacy → **Erase my leaderboard data** (withdraws consent and deletes locally and at the edge).
- **Web Interface:** Open **Erase my handle** on the leaderboard website and submit your device identifier.
- **Automated API:** Dispatch a `POST` request to `https://<your-worker-domain>/api/user/delete` with `{"deviceId": "<your-device-identifier>"}`. The identifier is shown in the app's privacy section while telemetry is enabled.
- All records in Cloudflare D1 are permanently removed. No email or support ticket is required.

### 5.2 Right to Access & Transparency (GDPR Article 15)
Anyone can query the full public quest history associated with their pseudonym at `https://<your-worker-domain>/api/user/logs?userId=<id>`.

### 5.3 CCPA/CPRA "Do Not Sell or Share My Data"
Project Lunar does not sell, broker, or monetize user data. All telemetry is used exclusively for community leaderboard gamification.

---

## 6. CLOUDFLARE EDGE SECURITY ARCHITECTURE
Our web platform is hosted on the Cloudflare global network, providing:
1. **DDoS Protection & Web Application Firewall (WAF):** Mitigates abusive automated queries.
2. **Payload Sanitization & Security Shield:** The Cloudflare Worker automatically inspects incoming payloads and rejects any requests containing sensitive credential patterns (e.g. `token`, `password`, `bearer`).
3. **Transport Layer Security (TLS 1.3):** All traffic is encrypted in transit using industry-standard TLS.

---

## 7. DEVELOPER & AUDIT VERIFICATION
All code for the desktop application, the Cloudflare worker API, and the web frontend is open-source and auditable within this repository:
- Worker Endpoint: `cloudflare-web/functions/api/[[route]].js`
- Web Frontend: `cloudflare-web/public/index.html`
- Database Schema: `cloudflare-web/schema.sql`
- Privacy Policy: `PRIVACY_POLICY.md` (Section 7)
