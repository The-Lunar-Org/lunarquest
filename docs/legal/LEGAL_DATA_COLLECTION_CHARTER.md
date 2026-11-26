#  LUNARQUEST: SAFE DATA COLLECTION & LEGAL TRANSPARENCY CHARTER

**Published and Owned by The Lunar Org (https://github.com/The-Lunar-Org)**  
**Last Revised:** November 23, 2026  
**Effective Date:** November 23, 2026  
**Applicable Version: LunarQuest v2.0.0 and later**  
**Infrastructure Host:** Cloudflare Global Edge Network  

---

## 1. PURPOSE OF THIS CHARTER
This Charter establishes the strict legal, architectural, and data privacy boundaries governing **LunarQuest anonymous device telemetry**. LunarQuest does not operate a public leaderboard, username registry, machine-handle store, or external sign-in. It serves as an unambiguous guarantee to our users regarding what data is safe to collect, why it is safe, and how user privacy is safeguarded against surveillance and credential theft.

---

## 2. THE FUNDAMENTAL ARCHITECTURAL RULE: ZERO CREDENTIALS
> **CRITICAL LEGAL NOTICE:**  
> Under NO circumstance does LunarQuest, Project Lunar, or our Cloudflare API ever capture, ask for, store, transmit, or inspect your **Discord authentication token**, passwords, Multi-Factor Authentication (MFA) codes, email addresses, or direct messages.
> 
> Harvesting account tokens is a violation of federal computer crime laws (e.g. the US Computer Fraud and Abuse Act - CFAA), international privacy statutes (GDPR / CCPA / DPDP Act), and Discord's Terms of Service. LunarQuest is strictly engineered to ensure **zero credential extraction**.

---

## 3. DATA TAXONOMY: WHAT IS SAFE TO TAKE VS WHAT IS FORBIDDEN

| Data Category | Classification | Safe to Collect? | Explanation & Safeguard |
|:---|:---|:---:|:---|
| **Public Pseudonym** (e.g. `AstroRunner#4021`) | Voluntary Identifier | **SAFE** | User-chosen alias. No real names. Does not reveal real-world identity. |
| **Operating System** (e.g. `macOS arm64`, `Windows x64`) | Aggregate Metadata | **SAFE** | Standard high-level OS identifier to verify cross-platform runner stability. |
| **Quest Name & Game Title** (e.g. `Delta Force`) | Gameplay Activity | **SAFE** | Public Discord promotional campaign name. Contains zero private data. |
| **Emulated Duration** (e.g. `15 min`) | Performance Metric | **SAFE** | Standard timer elapsed to prove quest milestone completion. |
| **Estimated Rewards** (e.g. `700 Orbs`) | Public Game Metric | **SAFE** | Publicly known reward value set by Discord. |
| **Client Version** (e.g. `2.0.0`) | Build Metadata | **SAFE** | Used only to verify runner compatibility; contains no personal data. |
| **Device Identifier** (random UUID) | Erasure Key | **SAFE** | Stored only as a one-way salted hash so you can erase your own record without an account. |
| **Erasure Token** (random UUID) | Erasure Proof | **SAFE** | Client-generated. Stored only as a one-way salted hash and never displayed publicly; proves ownership for erasure and access requests. |
| **Salted Device Integrity Hash** (SHA-256) | Anti-Abuse Identifier | **SAFE** | Non-reversible salted hash of the random device identifier. Used only for erasure authentication, rate-limiting, and ban enforcement; it cannot be reversed to the raw device identifier. |
| **Salted Rate-Limit Hash** (SHA-256, daily-rotating salt) | Ephemeral Anti-Abuse Identifier | **SAFE** | Non-reversible, daily-rotating hash of the network address derived at the Cloudflare edge. Used exclusively for rate-limiting and DDoS mitigation. Rotates every UTC day — cannot be linked across days or reversed to a plaintext IP. Never written to the database or cache as plaintext. |
| **Persistent Network Ban Hash** (SHA-256, `net:<ip>:<pepper>`) | Permanent Anti-Abuse Identifier | **SAFE** | Non-reversible, pepper-only hash using the prefix `net:` to namespace it from rate-limit keys. Used exclusively for persistent network-level ban enforcement so bans survive midnight UTC rotation. The pepper (`HASH_PEPPER` Cloudflare secret) is never exposed. Plaintext IP addresses are never written to the database or cache. |
| **Automated Risk Score** (0–100) | Moderation Metric | **SAFE** | Derived from plausibility checks (orb bounds, quest duration, timestamp velocity, duplicates). Used to detect synthetic score inflation; contains no content, handle, or identity. |
| **Ephemeral Handoff Pairing Code** | Single-Use Pairing Key | **SAFE** | Temporary 6-digit code for device-to-device claim handoff. Expiration: 5 minutes TTL; burned immediately upon claim. |
| **Device Ed25519 Private Key** | Local Signing Secret | **SAFE (LOCAL ONLY)** | Stored in operating system secure credential vault (macOS Keychain, Windows Credential Manager). Never leaves device hardware. |
| **Discord Auth Token / Session Cookies** | Account Credential |  **STRICTLY FORBIDDEN** | **NEVER COLLECTED.** Immediate violation of privacy laws. |
| **Passwords, Emails, Phone Numbers** | Sensitive PII |  **STRICTLY FORBIDDEN** | **NEVER COLLECTED.** Zero personal identification requested. |
| **Biometric Scans (Touch ID / Face ID / Windows Hello)** | Biometric Data |  **STRICTLY FORBIDDEN** | **NEVER COLLECTED.** Handled entirely by local hardware enclave; never transmitted. |
| **Direct Messages & Chat Histories** | Private Communications |  **STRICTLY FORBIDDEN** | **NEVER COLLECTED.** Intra-device socket never reads messages. |
| **Local File Paths & Disk Contents** | Private Filesystem |  **STRICTLY FORBIDDEN** | **NEVER COLLECTED.** LunarQuest stays within sandboxed workspace. |
| **Persistent Plaintext IP Addresses** | Network Identifier |  **STRICTLY FORBIDDEN** | Never written to the database. Rate-limit keys use a salted SHA-256 hash that rotates daily (`anonymizeIp`). |
| **Discord Snowflake IDs** | Account Identifier |  **STRICTLY FORBIDDEN** | **NEVER COLLECTED.** Not accepted in any leaderboard payload and not stored. |
| **LARP Studio Presets & Simulated Ranks** | Local Roleplay Data |  **STRICTLY FORBIDDEN** | **NEVER COLLECTED.** Custom status, match progression, and simulated rank badges stay 100% on your local machine. |
| **Riot Client Lockfile / Local Match Data** | Local IPC Data |  **STRICTLY FORBIDDEN** | **NEVER COLLECTED.** Queried only via localhost (`127.0.0.1`) loopback; never sent to the leaderboard or any external server. |

---

## 4. LEGAL BASIS FOR PROCESSING

LunarQuest processes anonymized device telemetry under the legitimate interest of operating a stable, abuse-resistant service (GDPR Article 6(1)(f)). There is no leaderboard opt-in, no username, no machine handle, and no account identity. Legacy clients that send `username`, `leaderboardOptIn`, or `orbsEarned` are accepted for compatibility, and those values are ignored. You may erase your anonymous telemetry row at any time with the self-serve erasure control described in Section 5.1.

---

## 5. STATUTORY RIGHTS (GDPR & CCPA/CPRA & DPDP ACT)

### 5.1 Right to Erasure ("Right to be Forgotten" - GDPR Article 17)
Any user can permanently erase their anonymous telemetry row and quest history at any time:
- **Desktop App:** Settings → Privacy & Data → **Reset / Clear Local Data** (deletes local state and requests edge erasure).
- **Automated API:** Dispatch a `POST` request to `https://lunarquest.pages.dev/api/v2/erase` with the locally generated `deviceId` and `erasureToken`. Only salted hashes of each value are stored, so possessing the token authorises deletion.
- The per-device telemetry row, quest events, and statistics are permanently removed. Non-reversible salted ban hashes may be retained only while an abuse ban remains necessary.
- There is no public profile, handle, rank, or leaderboard row to remove.

### 5.2 Right to Access & Transparency (GDPR Article 15 / DPDP §11)
You can retrieve the full published history bound to your device at:
`GET https://lunarquest.pages.dev/api/user/logs?deviceId=<your-device-identifier>&token=<your-erasure-token>`

The request is authenticated by the erasure token and returns only your own profile and quest events. Public pseudonym lookups are intentionally not offered, because they would let third parties enumerate another person's activity history.

### 5.3 CCPA/CPRA "Do Not Sell or Share My Data"
Project Lunar does not sell, broker, or monetize user data. Anonymous telemetry is used exclusively for operational health and abuse prevention.

### 5.4 Retired Identity Features
The leaderboard, usernames/machine handles, WebAuthn passkeys, Steam OpenID, Google Sign-In, `/recover` portal, and `lunarquest://auth/claim` handoff are permanently retired. LunarQuest no longer requests, stores, or transmits those credentials. D1 tables and columns remain in place only so older installed clients cannot trigger SQL errors; their retired fields are ignored and are not reachable through public APIs.

---

## 6. CLOUDFLARE EDGE SECURITY ARCHITECTURE
Our web platform is hosted on the Cloudflare global network, providing:
1. **DDoS Protection & Web Application Firewall (WAF):** Mitigates abusive automated queries.
2. **Payload Sanitization & Security Shield:** The Cloudflare Worker inspects every telemetry, erasure, and support-report payload before it reaches the database. Requests matching Discord user-token shapes, `Bearer` credentials, `password`, or `authorization` patterns are rejected with **400 Bad Request** and are never written to the server database or cache.
3. **No Plaintext Network Addresses:** Rate-limit keys use an ephemeral, non-reversible salted SHA-256 hash of the client network address that rotates every UTC day (`hashClientIp`), while persistent ban enforcement uses an isolated, non-rotating salted hash (`net:<ip>:<pepper>`). Plaintext IP addresses are never written to any database table or log, and no IP address is ever exposed via public endpoints.
4. **Automated Velocity & Integrity Checks:** Every telemetry submission undergoes automated plausibility checks before it is stored: per-quest Orb bounds (a single event may not claim more than 2,500 Orbs), realistic quest-duration thresholds, duplicate/replay detection, and timestamp velocity (for example, more than one completion within fourteen minutes, or more than 10,000 Orbs within one hour, per device or network integrity hash). High-risk submissions are flagged, and when **Strict Auto-Shield** is enabled they are silently discarded server-side.
5. **Hash-Based Enforcement, Never Plaintext Surveillance:** Administrative bans are keyed only to non-reversible salted device and network integrity hashes. Permanent bans, automatically expiring temporary bans, and silent shadow-restrictions never require or retain a plaintext IP address.
6. **Transport Layer Security (TLS 1.3):** All traffic is encrypted in transit using industry-standard TLS.

---

## 7. CLIENT-SIDE TRANSPARENCY & INTEGRITY VERIFICATION

LunarQuest is proprietary, closed-source software distributed through **https://lunarquest.pages.dev**. You do not need source-code access to verify the claims in this Charter; every guarantee below can be confirmed locally.

### 7.1 Verify the anonymous telemetry boundary
1. Install the app and open your operating system's network monitor or a local proxy such as mitmproxy.
2. Launch quest sessions or LARP Studio broadcasts and observe the process.
3. No username, handle, external sign-in, or leaderboard request is produced. Only anonymous device metrics (salted device hash, platform, version, quest name, duration, timestamp) and user-initiated catalog/download requests appear.

### 7.2 Verify binary integrity & cryptographic updates
- Every release publishes a `SHA256SUMS.txt` manifest alongside the installers at **https://lunarquest.pages.dev/downloads/**.
- Auto-updates are cryptographically signed using **Minisign** public keys, and are verified by the desktop app before installation.
- Compute the hash of your downloaded artifact (`shasum -a 256` on macOS/Linux, `Get-FileHash` on Windows) and compare it with the published manifest before installing.
