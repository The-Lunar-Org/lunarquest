#  LUNARQUEST: SAFE DATA COLLECTION & LEGAL TRANSPARENCY CHARTER

**Published and Owned by The Lunar Org (https://github.com/The-Lunar-Org)**  
**Last Revised:** November 23, 2026  
**Effective Date:** November 23, 2026  
**Applicable Version: LunarQuest v2.0.0 and later**  
**Infrastructure Host:** Cloudflare Global Edge Network  

---

## 1. PURPOSE OF THIS CHARTER
This Charter establishes the strict legal, architectural, and data privacy boundaries governing the **LunarQuest Public Community Leaderboard & Quest Analytics Platform**. It serves as an unambiguous guarantee to our users regarding what data is safe to collect, why it is safe, and how user privacy is safeguarded against surveillance and credential theft.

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
| **WebAuthn / Passkey Public Key & Credential ID** | Asymmetric Recovery Credential | **SAFE** | Voluntary passwordless recovery credential. Only raw public key and credential ID are stored at edge; zero biometric data ever leaves local device. |
| **Hashed Steam Identity** (`steam:<pepper-hash>`) | Salted Recovery Identifier | **SAFE** | Voluntary cross-device account recovery. Stored only as non-reversible HMAC hash; zero Steam passwords, session tokens, or profiles stored. |
| **Hashed Google Identity** (`google:<pepper-hash>`) | Salted Recovery Identifier | **SAFE** | Voluntary cross-device account recovery. Stored only as non-reversible HMAC hash of subject identifier; zero Google passwords, tokens, or emails stored. |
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

## 4. LEGAL BASIS FOR PROCESSING (GDPR ARTICLE 6(1)(a))
Participation in the Community Leaderboard is strictly **opt-in**:
- **Default State:** 100% Offline & Zero Telemetry. If you do not opt in, nothing is ever transmitted.
- **Opt-In Requirement:** The user must explicitly tick the consent checkbox and then enable the **Community leaderboard** control in Settings → Privacy. The checkbox carries the exact consent text:  
  *"I agree to share my public alias, platform, and completed quest statistics on the public LunarQuest leaderboard."*
- **Revocability:** Consent may be withdrawn at any time by disabling the toggle in LunarQuest settings, or by using **Erase my leaderboard data** in Settings → Privacy.

---

## 5. STATUTORY RIGHTS (GDPR & CCPA/CPRA & DPDP ACT)

### 5.1 Right to Erasure ("Right to be Forgotten" - GDPR Article 17)
Any user who has submitted data to the leaderboard can permanently erase their profile and all associated quest history at any time without providing a reason:
- **Desktop App:** Settings → Privacy → **Erase my leaderboard data** (withdraws consent and deletes locally and at the edge).
- **Web Interface:** Open **Erase my handle** on the leaderboard website (header, privacy section, or footer) and submit your device identifier together with the erasure token shown in the app's Privacy section.
- **Automated API:** Dispatch a `POST` request to `https://lunarquest.pages.dev/api/user/delete` with `{"deviceId": "<your-device-identifier>", "erasureToken": "<your-erasure-token>"}`. Only the salted hash of each value is stored, so possessing the token is what authorises deletion — third parties cannot grief-erase your record.
- All records in the edge database across all five tables (profile, quest statistics, telemetry records, linked authentication identities, and active WebAuthn challenges) are permanently removed within sixty (60) seconds. No email or support ticket is required.
- **Erasure timing and sealed ban-hash carve-out:** Your public handle, profile, cumulative counters, and quest history are permanently purged within sixty (60) seconds. If a device or network hash was previously sanctioned for platform abuse, only the non-reversible, anonymous salted ban hash — containing zero PII, no handle, and no raw identifier — may be retained strictly to prevent ban-evasion re-registration, as expressly permitted by GDPR Article 6(1)(f) (legitimate security interest) and Article 17(3)(b)/(e).

### 5.2 Right to Access & Transparency (GDPR Article 15 / DPDP §11)
You can retrieve the full published history bound to your device at:
`GET https://lunarquest.pages.dev/api/user/logs?deviceId=<your-device-identifier>&token=<your-erasure-token>`

The request is authenticated by the erasure token and returns only your own profile and quest events. Public pseudonym lookups are intentionally not offered, because they would let third parties enumerate another person's activity history.

### 5.3 CCPA/CPRA "Do Not Sell or Share My Data"
Project Lunar does not sell, broker, or monetize user data. All telemetry is used exclusively for community leaderboard gamification.

### 5.4 Optional Identity Linking, Account Recovery & Handle Protection
Users wishing to preserve their public pseudonym and stats across workstation re-installations may voluntarily bind an identity via `/recover.html`:
- **Passkeys (FIDO2/WebAuthn):** Stores only asymmetric public key and credential ID. Biometric scans never leave user hardware.
- **Steam OpenID 2.0:** Verified assertion converted to non-reversible peppered HMAC hash (`steam:<hash>`). Zero Steam credentials stored.
- **Google OAuth (PKCE):** Minimal `openid` scope. Subject ID hashed with cryptographic pepper (`google:<hash>`). Zero Google tokens or profile emails stored.
- **Device Handoff Code:** 5-minute single-use pairing code for secure workstation-to-workstation handoff via `lunarquest://claim` deep links.
- **60-Day Handle Protection:** Handles with any linked recovery identity or activity within 60 days are permanently immune to release. Inactive unlinked handles older than 60 days may be recycled for community availability.

---

## 6. CLOUDFLARE EDGE SECURITY ARCHITECTURE
Our web platform is hosted on the Cloudflare global network, providing:
1. **DDoS Protection & Web Application Firewall (WAF):** Mitigates abusive automated queries.
2. **Payload Sanitization & Security Shield:** The Cloudflare Worker inspects every telemetry, erasure, and support-report payload before it reaches the database. Requests matching Discord user-token shapes, `Bearer` credentials, `password`, or `authorization` patterns are rejected with **400 Bad Request** and are never written to the server database or cache.
3. **No Plaintext Network Addresses:** Rate-limit keys use an ephemeral, non-reversible salted SHA-256 hash of the client network address that rotates every UTC day (`hashClientIp`), while persistent ban enforcement uses an isolated, non-rotating salted hash (`net:<ip>:<pepper>`). Plaintext IP addresses are never written to any database table or log, and no IP address is ever exposed via public endpoints.
4. **Automated Velocity & Integrity Checks:** Every opted-in leaderboard submission undergoes automated plausibility checks before it reaches the leaderboard: per-quest Orb bounds (a single event may not claim more than 2,500 Orbs), realistic quest-duration thresholds, duplicate/replay detection, and timestamp velocity (for example, more than one completion within fourteen minutes, or more than 10,000 Orbs within one hour, per device or network integrity hash). High-risk submissions are flagged, and when **Strict Auto-Shield** is enabled they are silently discarded server-side.
5. **Hash-Based Enforcement, Never Plaintext Surveillance:** Administrative bans are keyed only to non-reversible salted device and network integrity hashes. Permanent bans, automatically expiring temporary bans, and silent shadow-restrictions never require or retain a plaintext IP address.
6. **Transport Layer Security (TLS 1.3):** All traffic is encrypted in transit using industry-standard TLS.

---

## 7. CLIENT-SIDE TRANSPARENCY & INTEGRITY VERIFICATION

LunarQuest is proprietary, closed-source software distributed through **https://lunarquest.pages.dev**. You do not need source-code access to verify the claims in this Charter; every guarantee below can be confirmed locally.

### 7.1 Verify the offline default (zero packets)
1. Install the app and **do not** opt in.
2. Open your operating system's network monitor (Activity Monitor → Network on macOS, Windows Resource Monitor, or `nethogs`/`ss` on GNU/Linux) or a local proxy such as mitmproxy.
3. Launch quest sessions or LARP Studio broadcasts and observe the process. With **Community leaderboard** disabled in Settings → Privacy, no connection is opened to `lunarquest-leaderboard.pages.dev` and no telemetry payload is produced. Only user-initiated, public catalog/download requests appear.

### 7.2 Verify binary integrity & cryptographic updates
- Every release publishes a `SHA256SUMS.txt` manifest alongside the installers at **https://lunarquest.pages.dev/downloads/**.
- Auto-updates are cryptographically signed using **Minisign** public keys, and are verified by the desktop app before installation.
- Compute the hash of your downloaded artifact (`shasum -a 256` on macOS/Linux, `Get-FileHash` on Windows) and compare it with the published manifest before installing.
