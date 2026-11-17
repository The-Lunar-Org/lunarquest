# LUNARQUEST COMPREHENSIVE PRIVACY POLICY

**Last Revised: November 18, 2026**  
**Effective Date: November 18, 2026**

---

### PREAMBLE: ZERO-SURVEILLANCE ARCHITECTURAL COMMITMENT
Project Lunar and its contributors ("Project Lunar", "we", "us", or "our") hold the fundamental privacy rights and digital autonomy of software users in the highest regard. LunarQuest ("LunarQuest", the "Application", or the "Software") is fundamentally conceived, engineered, and maintained pursuant to an uncompromising **Privacy-by-Design** and **Local-Execution-First** paradigm.

This Privacy Policy ("Policy") provides exhaustive legal disclosure detailing how information is handled, processed, safeguarded, and isolated during the operation of LunarQuest across host operating systems including **Apple macOS, Microsoft Windows, and GNU/Linux**, together with the bundled **LunarQuest Video Shield** browser extension and bookmarklet.

**Scope of the Video Shield.** The Video Shield runs only inside `discord.com` pages that you open. It performs local DOM visibility observation and audio muting so a quest video keeps playing at 1.0× while its tab is unfocused. It makes **zero network requests**, performs **no remote logging**, reads **no Discord storage, cookies, or account data**, and never touches authentication tokens or credentials. Its full source is visible in the unpacked extension folder for local inspection.

---

### 1. SUMMARY OF PRIVACY COMMITMENTS
- **Zero Account Credentials Ingested:** We do NOT ask for, read, inspect, store, or transmit your Discord credentials, user authentication tokens, email addresses, passwords, or Multi-Factor Authentication (MFA) secrets.
- **Zero Remote Telemetry & Tracking:** We do NOT incorporate tracking cookies, remote analytics beacons, telemetry daemons, crash collectors, or fingerprinting scripts.
- **No Centralized Account Database:** Project Lunar operates no account system and no data brokering network. The only remote surface is the optional, opt-in community leaderboard described in Section 7, which is off until you enable it.
- **100% Local Processing:** Window generation, process orchestration, and IPC socket communications occur strictly on your physical machine.
- **Auditable & Transparent Architecture:** All process managers and network interfaces are fully documented for user transparency and verification.

---

### 2. CATEGORIES OF DATA PROCESSED & SYSTEM ISOLATION
LunarQuest performs operations strictly within the perimeter of your local operating system environment. The specific categories of technical variables utilized are detailed below:

#### 2.1 Local Process & Window Title Variables
- **Nature of Variable:** Game executable identifiers, process names, and window title strings (e.g., `"Warhammer 40,000: Space Marine 2"` or `"Lethal Company"`).
- **Purpose & Scope:** Necessary to create lightweight local dummy windows and background processes that trigger the host operating system's process table and window server.
- **Storage & Transmission:** These strings reside transiently in system volatile random-access memory (RAM) and temporary user-space directories. They are never transmitted to any server operated by Project Lunar.

#### 2.2 Local Inter-Process Communication (IPC) Socket Payloads
- **Nature of Variable:** Discord Application Identifiers (`client_id` / `app_id`), activity presence state descriptions, elapsed Unix epoch timestamps, and asset keys.
- **Purpose & Scope:** Formatted JSON payloads dispatched to the official local Discord desktop client through the standard local operating system IPC interface (Unix Domain Sockets on macOS/Linux at `/var/folders/.../discord-ipc-0` or Named Pipes on Windows at `\\.\pipe\discord-ipc-0`).
- **Storage & Transmission:** Data exchange is strictly intra-device (host machine loopback). No external network hop or proxy routing is executed.

#### 2.3 Public API Directory Queries (Direct Client-Side)
- **Nature of Variable:** HTTP GET requests initiated to publicly accessible catalog endpoints (e.g., Discord's public detectable applications directory at `https://discord.com/api/applications/detectable` or static mirror endpoints).
- **Purpose & Scope:** To retrieve public lists of recognizable game titles, application IDs, and asset strings for user selection within the catalog user interface.
- **Storage & Transmission:** Standard client-side HTTPS queries dispatched directly from the user's network stack to the target CDN/server. No intermediary server owned or operated by Project Lunar captures or logs this transaction.

---

### 3. EXCLUSION OF THIRD-PARTY TRACKING AND TELEMETRY LIBRARIES
The Software does NOT integrate, bundle, or invoke any commercial software development kits (SDKs), advertising libraries, or telemetry instrumentation tools, including but not limited to:
- Google Analytics / Firebase Analytics;
- Sentry / Datadog / Bugsnag crash monitoring;
- Segment / Mixpanel user event telemetry;
- Advertising identifier attribution networks.

The compiled executable artifacts are strictly limited to the necessary Tauri / Rust backend dependencies, native operating system bindings, and bundled frontend user interface assets.

---

### 4. LOCAL PERSISTENCE AND ARTIFACT LIFECYCLE
**4.1 Local User Preferences:** Any configuration settings (such as UI theme selections, recently activated quest profiles, or favorite game templates) are stored exclusively in local user application storage (e.g., `localStorage` or local JSON configuration files within the operating system's designated app support directory).

**4.2 Ephemeral Dummy Executable Storage:** When the application generates dummy runner binaries or dummy application bundles to simulate games, these files are written into a dedicated local sandboxed workspace directory. Users maintain absolute control over these files and may delete them manually or utilize the in-app cleanup controls at any time.

**4.3 Total Deletion & Removal:** Complete erasure of the Application and its generated local files can be accomplished at any moment simply by removing the application bundle (`LunarQuest.app`) from `/Applications` or deleting the application directory and associated local app data folders. This removes all local state, including your stored leaderboard opt-in. It does **not** remove a public leaderboard record you previously chose to publish; that record is erased through the self-serve controls described in Section 7.5.

---

### 5. CHILDREN’S PRIVACY AND STATUTORY COMPLIANCE
**5.1 COPPA Compliance:** LunarQuest does not knowingly collect, harvest, solicit, or store personal information from children under the age of thirteen (13), or under the applicable age of digital consent specified by local jurisdiction (such as sixteen (16) under the European Union General Data Protection Regulation - GDPR).

**5.2 Parental Inquiries:** Because the Software operates purely as a local utility without unauthorized data retention capabilities, Project Lunar holds zero identifiable child data. Parents or legal guardians may inspect documentation or supervise the local computer environment directly.

---

### 6. INTERNATIONAL COMPLIANCE DISCLOSURES (GDPR, CCPA/CPRA)
**6.1 General Data Protection Regulation (GDPR - EU/EEA):**
- Under default operation, Project Lunar acts neither as a "Data Controller" nor as a "Data Processor" regarding end-user operational data, because no personal data is collected, stored, processed, or transmitted to any server controlled by Project Lunar.
- All operational data remains in the continuous custody and sovereign control of the user on their personal hardware.
- Where a user voluntarily chooses to participate in the public Community Leaderboard (Section 7), Project Lunar processes strictly non-sensitive telemetry pursuant to explicit opt-in consent under GDPR Article 6(1)(a).

**6.2 California Consumer Privacy Act (CCPA) / California Privacy Rights Act (CPRA):**
- Project Lunar does NOT "sell", "share", or "monetize" consumer personal information as defined under the CCPA/CPRA.
- Project Lunar does not maintain behavioral advertising profiles or cross-context tracking databases.

**6.3 India Digital Personal Data Protection Act, 2023 (DPDP Act) & Global Statutory Rights:**
- Where the DPDP Act 2023 applies, Project Lunar acts as a Data Fiduciary only for the optional leaderboard data you explicitly consent to publish, and processes it solely for the purpose described in Section 7. Consent is free, specific, informed, unconditional, and revocable at any time under Section 6 of the DPDP Act 2023.
- You may exercise rights of access, correction, erasure, grievance redressal, and nomination through the self-serve controls in Section 7.5 or by contacting `contact.theraj01@gmail.com`.
- **Consumer Statutory Rights Savings Clause:** Nothing in this Policy limits any non-waivable right you hold under applicable consumer-protection, accessibility, or data-protection law in your country of residence, including the DPDP Act 2023 (India), GDPR (EU/EEA), UK GDPR, CCPA/CPRA (California), and the Australian Privacy Principles.

---

### 7. PUBLIC GAMEPLAY TELEMETRY & COMMUNITY LEADERBOARD (CLOUDFLARE EDGE SERVICE)
**7.1 Default State — Strictly Disabled (100% Offline):**
Community Leaderboard telemetry is **STRICTLY DISABLED BY DEFAULT**. On a fresh installation LunarQuest operates in a **100% offline, zero-telemetry state** and transmits **ZERO data** — no request is ever sent to the leaderboard endpoint — unless and until you explicitly opt in from **Settings → Privacy** (or the Leaderboard screen).

Opt-in requires an affirmative, informed act: enabling the **Community leaderboard** control after confirming the consent statement *"I agree to share my public alias, platform, and completed quest statistics on the public LunarQuest leaderboard."* This matches the lawful basis in the Terms of Service (§5.2 and §5.4(a)) and the Data Collection Charter (§4) under **GDPR Article 6(1)(a)**.

Consent is revocable at any time: disabling the toggle stops all future transmission immediately, and the self-serve erasure controls in Section 7.5 remove any record already published. **No sensitive credentials, passwords, tokens, or personal communications are ever transmitted.**

If you never opt in, no leaderboard record is ever created and the Software never contacts the community ledger.

**7.2 Permitted Telemetry Categories (Strictly Public & Non-Sensitive):**
Pursuant to the principle of **Data Minimization (GDPR Article 5(1)(c))**, only the following non-sensitive attributes are collected:
1. **Public Pseudonym / Handle:** The display alias you choose (e.g., `AstroRunner#4021`). This is the only identity field shown publicly.
2. **Operating System Platform:** High-level platform classification (`macOS`, `Windows`, `Linux`).
3. **Quest Completion Statistics:** The Discord Application ID, game title (e.g., `Delta Force`), quest campaign name, emulated duration in minutes, and estimated Orbs earned.
4. **Cumulative Counters:** Total count of completed quests, total minutes emulated, and ISO 8601 timestamps of quest completions.
5. **Client Version:** Semantic application version string (e.g., `1.5.3`).
6. **Device Identifier:** A random UUID generated on your device. It is stored only as a server-side one-way salted hash and exists solely so you can erase your own record without an account. It is never displayed and never used for advertising or cross-site tracking.
7. **Network Integrity Hash:** A non-reversible, daily-salted SHA-256 hash computed at the Cloudflare edge solely for rate-limiting, DDoS/abuse mitigation, and ban enforcement. It cannot be reversed to a plaintext IP address, and no plaintext IP address is ever stored.

**Not collected:** Discord snowflake IDs, avatar glyphs, email addresses, IP addresses in plaintext, chat or direct messages, and any local file paths.

**7.3 Strictly Prohibited & Protected Secrets (NEVER COLLECTED / ZERO SURVEILLANCE):**
Under NO circumstance does Project Lunar, LunarQuest, or the Cloudflare API request, intercept, inspect, ingest, or store:
- **Zero Discord Authentication Credentials:** No user tokens, bot tokens, session cookies, OAuth tokens, or passwords. Attempting to harvest Discord tokens is strictly prohibited by our architecture.
- **Zero Discord Account Messages or Private Graphs:** No direct messages (DMs), guild/server memberships, chat histories, friend lists, or email addresses.
- **Zero Personally Identifiable Information (PII):** No real legal names, physical addresses, telephone numbers, or financial details.
- **Zero Local Filesystem Probing:** No directory listings, username paths, or hardware serial numbers are collected.

**7.4 Administrative Moderation, Anti-Abuse & Enforcement Actions:**
Opted-in leaderboard and support submissions are protected by automated anti-abuse and integrity controls. Project Lunar administrators may take any of the following actions against abusive, fraudulent, or impersonating activity:
- **Automated anomaly flagging & velocity risk scoring:** submissions are scored for implausible telemetry (per-quest Orb bounds above 2,500, unrealistic quest duration, duplicate or replayed payloads, more than one completion within fourteen minutes, or more than 10,000 Orbs in one hour per device or network integrity hash).
- **Temporary suspensions and permanent cryptographic hash bans:** a ban may be applied to non-reversible, salted device and/or network integrity hashes, with a mandatory reason, UTC expiry for timed bans, and an audit record. Timed bans lift automatically at expiry.
- **Silent shadow-restrictions:** abusive automated submissions may be discarded server-side while the client receives a normal success response, so bot scripts cannot detect enforcement or rotate identifiers. Shadow-restricted records are excluded from public standings.
- **Handle sanitization, profanity, impersonation, and spam filtering:** slurs, hate speech, impersonation of Project Lunar, Discord, or a publisher, and spam strings may be rejected or sanitized at opt-in.
- **Fraudulent quest-event rollbacks and score recalculation:** individual events may be revoked, and cumulative totals recomputed from the verified event ledger.
- **Immutable administrative audit log:** every login, failed-login lockout, ban or unban, score reset, ticket triage, and configuration toggle is recorded in an append-only D1 audit log.
- **Zero plaintext IP logging:** Project Lunar never stores persistent plaintext IP addresses. Network integrity hashes are non-reversible, daily-salted SHA-256 values used only for rate-limiting, DDoS mitigation, and ban enforcement; they are never returned by the public API.

**7.5 Data Retention and Right to be Forgotten (GDPR Article 17 / CCPA):**
Any user may exercise their **Right to Erasure** at any time:
- **Desktop app:** Settings → Privacy → **Erase my leaderboard data**. This withdraws consent, deletes the local handle and device identifier, and requests edge deletion in one action.
- **Leaderboard website:** **Erase my handle** in the header, privacy section, or footer opens the same self-serve form.
- **Automated API:** `POST https://lunarquest.pages.dev/api/user/delete` with `{"deviceId": "<your-device-identifier>", "erasureToken": "<your-erasure-token>"}`. Both values are displayed in the app's Settings → Privacy erasure panel (masked until you press Show).
- **Right of Access (GDPR Article 15 / DPDP §11):** `GET https://lunarquest.pages.dev/api/user/logs?deviceId=<identifier>&token=<erasure-token>` returns your published profile and quest events. The request is authenticated by the erasure token, so only you can read the record bound to your device.
- Upon receipt of the request, the public profile, handle, cumulative counters, and associated quest events are permanently and irreversibly expunged from the database, normally within sixty (60) seconds. No email, support ticket, or account is required.
- **Sealed ban-hash carve-out:** If a device or network hash was previously sanctioned for platform abuse, only the non-reversible, anonymous salted ban hash — containing zero PII, no handle, and no raw identifier — may be retained strictly to prevent ban-evasion re-registration, as permitted by GDPR Article 6(1)(f) and Article 17(3). It cannot be used to reconstruct your profile, activity, or network address.

---

### 8. SECURITY ARCHITECTURE & LOCAL INTEGRITY
While LunarQuest transmits no data to Project Lunar, the security of the local machine remains of paramount importance:
- **Zero Privilege Escalation:** LunarQuest executes entirely within standard user-space privileges and does not require administrative (`sudo` / root) elevation for normal operation.
- **Input Sanitization:** Process arguments and window titles are sanitized prior to dispatching to operating system process management routines to prevent command injection vulnerabilities.
- **Secure Native IPC:** Communications with the local Discord desktop client utilize standard operating system IPC socket access controls, preventing unauthorized cross-user interference on multi-user systems.

---

### 9. AMENDMENTS AND MODIFICATIONS TO THIS POLICY
Project Lunar reserves the prerogative to amend, revise, or refine this Privacy Policy at intervals to reflect architectural updates, regulatory requirements, or platform modifications. When changes are made, the revised Policy will be published at **https://lunarquest.pages.dev/legal/privacy/** and packaged with subsequent releases of the Software, bearing an updated "Last Revised" date. Users are encouraged to inspect this document periodically.

---

### 10. CONTACT INFORMATION
For formal legal, security, privacy, or data-handling inquiries regarding this Policy or the architectural safeguards of LunarQuest, contact the compliance team through any of these channels:
- **Email:** `contact.theraj01@gmail.com`
- **In-app:** **Settings → Support and report desk** (routes through the in-app Support & Report Desk).
- **Website:** **https://lunarquest.pages.dev** (Legal Center and self-serve erasure controls).

We acknowledge privacy and data-subject requests within forty-eight (48) hours.
