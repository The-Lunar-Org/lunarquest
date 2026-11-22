# LUNARQUEST COMPREHENSIVE PRIVACY POLICY

**Last Revised: November 23, 2026**  
**Effective Date: November 23, 2026**  
**Applicable Version: LunarQuest v2.0.0 and later**

---

### PREAMBLE: ZERO-SURVEILLANCE ARCHITECTURAL COMMITMENT
The Lunar Org and its contributors ("The Lunar Org", "Project Lunar", "we", "us", or "our", https://github.com/The-Lunar-Org) hold the fundamental privacy rights and digital autonomy of software users in the highest regard. LunarQuest ("LunarQuest", the "Application", or the "Software") is fundamentally conceived, engineered, and maintained pursuant to an uncompromising **Privacy-by-Design** and **Local-Execution-First** paradigm.

This Privacy Policy ("Policy") provides exhaustive legal disclosure detailing how information is handled, processed, safeguarded, and isolated during the operation of LunarQuest across host operating systems including **Apple macOS, Microsoft Windows, and GNU/Linux**, together with the bundled **LunarQuest Video Shield** browser extension.

**Scope of the Video Shield.** The Video Shield runs only inside `discord.com` pages that you open. It performs local DOM visibility observation and audio muting so a quest video keeps playing at 1.0× while its tab is unfocused. It makes **no external network requests** — the only outbound call is a loopback (`127.0.0.1`) report to the LunarQuest desktop app when a video quest completes, guarded by a per-install secret. It performs **no remote logging**, reads **no Discord storage, cookies, or account data**, and never touches authentication tokens or credentials. Its full source is visible in the unpacked extension folder for local inspection.

---

### 1. SUMMARY OF PRIVACY COMMITMENTS
- **Zero Account Credentials Ingested:** We do NOT ask for, read, inspect, store, or transmit your Discord credentials, user authentication tokens, email addresses, passwords, or Multi-Factor Authentication (MFA) secrets.
- **Zero Remote Telemetry & Tracking by Default:** We do NOT incorporate tracking cookies, advertising beacons, third-party analytics, crash collectors, or fingerprinting scripts. The only network calls are the optional leaderboard you explicitly enable and a minimal, identifier-free compliance-manifest check described in Section 2.8.
- **No Centralized Account Database:** Project Lunar operates no account system and no data brokering network. The only remote surface is the optional, opt-in community leaderboard described in Section 7, which is strictly disabled until you explicitly enable it.
- **100% Local Processing:** Window generation, process orchestration, LARP Studio match simulation, and IPC socket communications occur strictly on your physical machine.
- **Auditable & Transparent Architecture:** All process managers, lockfile readers, and network interfaces are fully documented for user transparency and verification.

---

### 2. CATEGORIES OF DATA PROCESSED & SYSTEM ISOLATION
LunarQuest performs operations strictly within the perimeter of your local operating system environment. The specific categories of technical variables utilized are detailed below:

#### 2.1 Local Process & Window Title Variables
- **Nature of Variable:** Game executable identifiers, process names, and window title strings (e.g., `"Warhammer 40,000: Space Marine 2"` or `"Lethal Company"`).
- **Purpose & Scope:** Necessary to create lightweight local dummy windows and background processes that trigger the host operating system's process table and window server.
- **Storage & Transmission:** These strings reside transiently in system volatile random-access memory (RAM) and temporary user-space directories. They are never transmitted to any server operated by Project Lunar.

#### 2.2 Local Inter-Process Communication (IPC) Socket Payloads
- **Nature of Variable:** Discord Application Identifiers (`client_id` / `app_id`), activity presence state descriptions, elapsed Unix epoch timestamps, and asset keys.
- **Purpose & Scope:** Formatted JSON payloads dispatched to the official local Discord desktop client through the standard local operating system IPC interface (Unix Domain Sockets on macOS/Linux at `/var/folders/.../discord-ipc-0` through `discord-ipc-9` or Named Pipes on Windows at `\\.\pipe\discord-ipc-0`).
- **Storage & Transmission:** Data exchange is strictly intra-device (host machine loopback). No external network hop or proxy routing is executed.

#### 2.3 Public API Directory Queries (Direct Client-Side)
- **Nature of Variable:** HTTP GET requests initiated to publicly accessible catalog endpoints (e.g., Discord's public detectable applications directory at `https://discord.com/api/applications/detectable` or static mirror endpoints).
- **Purpose & Scope:** To retrieve public lists of recognizable game titles, application IDs, and asset strings for user selection within the catalog user interface.
- **Storage & Transmission:** Standard client-side HTTPS queries dispatched directly from the user's network stack to the target CDN/server. No intermediary server owned or operated by Project Lunar captures or logs this transaction.

#### 2.4 Local Loopback Game State Inspection (Riot Client Lockfile)
- **Nature of Variable:** Local port and local authorization password read from the user's local Riot Client lockfile on disk (`%LOCALAPPDATA%\Riot Games\Riot Client\Config\lockfile`), and local player presence JSON queried via `https://127.0.0.1:<port>/chat/v4/presences`.
- **Purpose & Scope:** Exclusively to auto-populate the local active match map name, score line, and rank badge inside LARP Studio when the user explicitly clicks the "Sync Live Client" button.
- **Storage & Transmission:** Data exchange occurs **strictly on localhost (127.0.0.1)**. Zero data is transmitted across the internet, zero credentials leave your device, and zero code is injected into Riot Vanguard or game files.

#### 2.5 Software Update Verification Queries
- **Nature of Variable:** Anonymous client-side HTTPS GET requests dispatched to the official release manifest (hosted on GitHub / Cloudflare Pages).
- **Purpose & Scope:** To check whether a newer version of LunarQuest is available and verify the update's **Minisign** cryptographic signature.
- **Storage & Transmission:** Standard anonymous static file fetch. Zero machine identifiers, tokens, personal data, or telemetry variables are appended or transmitted.

#### 2.6 Local Settings, Ledger, and Vault
- **Nature of Variable:** Theme and density preferences, quest duration, safe-pace choice, sound setting, pinned games, custom game entries, local completion ledger, and LARP profiles.
- **Purpose & Scope:** To remember your configuration and show your local achievements without an account.
- **Storage & Transmission:** Stored only in your operating system application-support directory and browser local storage. Never transmitted to Project Lunar.

#### 2.7 Local Privacy Controls
- **Nature of Variable:** Leaderboard opt-in flag, machine handle, random installation identifier (`deviceId`), and random erasure token.
- **Purpose & Scope:** To keep leaderboard participation strictly opt-in and to let you access or erase your public record without an account.
- **Storage & Transmission:** The identifiers and token are stored locally. If, and only if, you enable the leaderboard, the edge stores only salted one-way hashes of the identifier and token. Neither value is stored in plaintext.

#### 2.8 Signed Compliance Manifest (Rights-Holder Kill-Switch)
- **Nature of Variable:** The installed client version. No device identifier, handle, erasure token, account data, or network address hash is sent.
- **Purpose & Scope:** To fetch a signed list of blocked application IDs and disabled features so a rights-holder removal request can be applied to every client within minutes without a binary rebuild. This is a legal-compliance and anti-abuse safeguard under GDPR Article 6(1)(f) and equivalent legitimate-interest rules.
- **Storage & Transmission:** A cacheable HTTPS `GET` on launch and before a quest session starts. The response contains only public configuration and a cryptographic signature. The last verified copy is cached locally so the client can keep enforcing a known block while offline. You can inspect the request in the app's diagnostics log.

#### 2.9 Background System Tray Daemon
- **Nature of Variable:** Local window visibility and process execution state.
- **Purpose & Scope:** When minimized to the system tray, the application sustains local IPC presence without keeping an active foreground window open.
- **Storage & Transmission:** Governed entirely by local operating system APIs. Zero network telemetry is generated.

#### 2.10 Local Operating System Credential Vault (Secure Enclave / Keyring)
- **Nature of Variable:** A high-entropy Ed25519 cryptographic keypair generated locally on your workstation.
- **Purpose & Scope:** Used exclusively to cryptographically sign telemetry assertions, authenticate self-service erasure operations, and establish client authenticity without static passwords.
- **Storage & Transmission:** The private key is persisted securely in your operating system's native hardware-backed credential vault (macOS Keychain, Windows Credential Manager, Linux Secret Service). **The private key NEVER leaves your physical workstation and is NEVER transmitted over any network.** Only the corresponding public key is registered with the edge database if, and only if, you opt into leaderboard participation or account recovery.

#### 2.11 Optional Account Recovery & Identity Linking Credentials
- **Nature of Variable:** Optional cryptographic assertions and non-reversible hashed identifiers used exclusively to recover a user handle across reinstalls or link multiple personal devices:
  1. *FIDO2 / WebAuthn Passkeys:* Public credential ID, raw public key bytes, and signature counter.
  2. *Steam OpenID 2.0:* Non-reversible HMAC-SHA256 hash of the authenticated SteamID64 (`steam:<pepper-hash>`).
  3. *Google Identity OAuth (PKCE):* Non-reversible HMAC-SHA256 hash of the OpenID subject identifier (`google:<pepper-hash>`).
  4. *Device Handoff Codes:* Ephemeral 6-digit numeric pairing code with a 5-minute time-to-live.
- **Purpose & Scope:** Provided solely at the user's voluntary option to protect user handles, Orbs, and rank achievements against machine loss without requiring traditional passwords or email tracking.
- **Storage & Transmission:** Transmitted strictly over encrypted TLS 1.3 to the Cloudflare edge. Stored in encrypted D1 tables. **Zero biometric information (Touch ID, Face ID, Windows Hello) ever leaves your device hardware. Zero Steam passwords or sessions are accessed. Zero Google tokens, profiles, or emails are retained.**

#### 2.12 Data Inventory, Lawful Basis, and Retention

| Data point | Where it lives | Purpose | Lawful basis | Retention |
|---|---|---|---|---|
| Theme, density, duration, safe-pace, sound, pinned games | Local device only | Remember your settings | Not applicable (local processing) | Until you change or delete it |
| Custom games, LARP profiles, local ledger | Local device only | Local library and achievements | Not applicable (local processing) | Until you delete it or wipe local data |
| Device Ed25519 private key | Local OS Keyring (Keychain / Credential Manager) | Cryptographic request signing | Not applicable (local processing) | Until you wipe local data or reset keys |
| Machine handle, `deviceId`, erasure token | Local device; salted hash at the edge only if opted in | Pseudonymous leaderboard identity and self-serve erasure | Consent (GDPR Art. 6(1)(a)) | Until you erase the record or withdraw consent |
| Handle, platform category, client version, quest counts, minutes, orbs, completion timestamps | Encrypted Edge Database (opt-in only) | Public leaderboard and aggregate totals | Consent | Until you erase the record; aggregate counters contain no identifier |
| WebAuthn / Passkey public key & credential ID | Encrypted Edge Database (opt-in only) | Passwordless account recovery | Consent | Until you unlink the passkey or erase your record; zero biometrics stored |
| Hashed Steam/Google identifier (`steam:`, `google:`) | Encrypted Edge Database (opt-in only) | Cross-device account recovery | Consent | Until you unlink the provider or erase your record; zero passwords or profiles stored |
| Ephemeral device handoff pairing code | Encrypted Edge Database (opt-in only) | Secure cross-device account transfer | Consent | Maximum 5 minutes; expunged immediately upon claim |
| Daily-rotating rate-limit IP hash | Encrypted Edge Database | Throttle abuse and flooding | Legitimate interests (security) | Two days, then deleted by the rate-limit sweeper |
| Persistent network-ban hash (`net:`) | Encrypted Edge Database | Keep a network-level abuse ban effective | Legitimate interests (security) | While the ban is active and for a short review period afterward; no plaintext IP is stored |
| On-demand hardware hash (`hwid_hash`) | Encrypted Edge Database | Enforce a hardware ban after severe abuse | Legitimate interests (security) | While the ban is active; never collected during normal use |
| Moderation, abuse, and admin audit records | Encrypted Edge Database | Investigate abuse and defend legal claims | Legitimate interests / legal obligation | Up to 24 months unless a legal hold applies |
| Support request content you submit | Encrypted Edge Database | Respond to your report | Consent / legitimate interests | Up to 12 months after the ticket closes |
| Signed compliance manifest | Cloudflare Pages / local cache | Apply rights-holder removals | Legitimate interests / legal compliance | Response cached for minutes; no personal data |

We do not sell personal information, do not use it for cross-context behavioural advertising, and do not build advertising profiles.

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
**4.1 Local User Preferences:** Any configuration settings (such as UI theme selections, LARP vault loadouts, recently activated quest profiles, or favorite game templates) are stored exclusively in local user application storage (e.g., `localStorage` or local JSON configuration files within the operating system's designated app support directory).

**4.2 Ephemeral Dummy Executable Storage:** When the application generates dummy runner binaries or dummy application bundles to simulate games, these files are written into a dedicated local sandboxed workspace directory. Users maintain absolute control over these files and may delete them manually or utilize the in-app cleanup controls at any time.

**4.3 Total Deletion & Removal:** Complete erasure of the Application and its generated local files can be accomplished at any moment simply by quitting the system tray daemon, removing the application bundle (`LunarQuest.app`) from `/Applications` or deleting the application directory and associated local app data folders. This removes all local state, including your stored leaderboard opt-in. It does **not** remove a public leaderboard record you previously chose to publish; that record is erased through the self-serve controls described in Section 7.5.

---

### 5. CHILDREN’S PRIVACY AND STATUTORY COMPLIANCE
**5.1 Age Eligibility (13+):** LunarQuest is not directed to children under thirteen (13). We do not knowingly collect, harvest, solicit, or store personal information from children under thirteen (13), or under the applicable age of digital consent in the user's jurisdiction if that age is higher (for example, sixteen (16) in some EU member states). Where local law requires parental consent for a minor, the minor may use the Software only with that consent.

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
- You may exercise rights of access, correction, erasure, grievance redressal, and nomination through the self-serve controls in Section 7.8 or by contacting `contact.theraj01@gmail.com`.
- **How to exercise access, correction, and erasure:** Open **Settings → Privacy & Data** and choose **Export My Data (JSON)** for a portable copy of your local settings, ledger, and any opted-in cloud record, or **Delete All Cloud & Local Data** to erase the public record and local identifiers. You may also email `contact.theraj01@gmail.com`; we will verify the request using the device identifier and erasure token so a third party cannot erase or enumerate your record.
- **Consumer Statutory Rights Savings Clause:** Nothing in this Policy limits any non-waivable right you hold under applicable consumer-protection, accessibility, or data-protection law in your country of residence, including the DPDP Act 2023 (India), GDPR (EU/EEA), UK GDPR, CCPA/CPRA (California), and the Australian Privacy Principles.

---

### 7. PUBLIC GAMEPLAY TELEMETRY & COMMUNITY LEADERBOARD (CLOUDFLARE EDGE SERVICE)
**7.1 Default State — Strictly Disabled (100% Offline):**
Community Leaderboard telemetry is **STRICTLY DISABLED BY DEFAULT**. On a fresh installation LunarQuest operates in a **100% offline, zero-telemetry state** and transmits **ZERO data** — no request is ever sent to the leaderboard endpoint — unless and until you explicitly opt in from **Settings → Privacy** (or the Leaderboard screen).

Opt-in requires an affirmative, informed act: enabling the **Community leaderboard** control after confirming the consent statement *"I agree to share my public alias, platform, and completed quest statistics on the public LunarQuest leaderboard."* This matches the lawful basis in the Terms of Service (§5.2 and §5.4(a)) and the Data Collection Charter (§4) under **GDPR Article 6(1)(a)**.

Consent is revocable at any time: disabling the toggle stops all future transmission immediately, and the self-serve erasure controls in Section 7.8 remove any record already published. **No sensitive credentials, passwords, tokens, or personal communications are ever transmitted.**

If you never opt in, no leaderboard record is ever created and the Software never contacts the community ledger.

**7.2 Permitted Telemetry Categories (Strictly Public & Non-Sensitive):**
Pursuant to the principle of **Data Minimization (GDPR Article 5(1)(c))**, only the following non-sensitive attributes are collected when the user voluntarily submits quest activity:
1. **Unique Machine Username / Handle:** A unique lowercase alphanumeric pseudonym (e.g., `lunar-a4f2`) generated per installation and registered with a unique constraint in our edge infrastructure to prevent collisions. Users may customize their handle from Settings subject to real-time availability validation.
2. **Operating System Platform:** High-level platform architecture classification (e.g., `macOS arm64`, `Windows x64`, `Linux ELF`) for compatibility analytics.
3. **Quest Completion Statistics:** The Discord Application ID, game title (e.g., `Delta Force`), quest campaign name, emulated duration in minutes, and estimated Orbs earned.
4. **Cumulative Counters:** Total count of completed quests, total minutes emulated, and ISO 8601 timestamps of quest completions.
5. **Client Version:** Semantic application version string (e.g., `1.8.5`).
6. **One-Way Salted Device Identifier Hash:** A client-generated random UUID v4 stored only as a one-way salted hash so you can access and erase your record without an account.
7. **Client Erasure Token:** A client-generated random secret stored only as a one-way salted hash to authenticate erasure requests.

**7.3 Strictly Prohibited & Protected Secrets (NEVER COLLECTED / ZERO SURVEILLANCE):**
Under NO circumstance does Project Lunar, LunarQuest, or the Cloudflare API request, intercept, inspect, ingest, or store:
- **Zero Discord Authentication Credentials:** No user tokens, bot tokens, session cookies, OAuth tokens, or passwords.
- **Zero Discord Account Messages or Private Graphs:** No direct messages (DMs), guild/server memberships, chat histories, friend lists, or email addresses.
- **Zero Discord Snowflake Identifiers:** Account snowflakes are never requested or stored.
- **Zero Personally Identifiable Information (PII):** No real legal names, physical addresses, telephone numbers, or financial details.
- **Zero Persistent Plaintext IP Addresses:** Cloudflare edge nodes hash client network addresses using one-way SHA-256 algorithms. Plaintext IP addresses are never written to any database table. Two distinct hashed representations are used: (1) a daily-rotating rate-limit hash (`hashClientIp`) that rotates at midnight UTC and cannot be linked across days, and (2) a persistent network ban hash (`net:<ip>:<pepper>`) used exclusively to enforce network-level bans without ever storing or revealing your raw IP address.
- **Zero LARP Studio Presence or Riot Match Records:** Simulated ranks, custom status text, round progression, and local Riot match readings stay 100% on your local machine and are never transmitted to the leaderboard.

**7.4 On-Demand Hardware Identifier Challenges (Anti-Abuse Enforcement):**
During normal application usage and standard telemetry heartbeats, hardware identifiers (such as Motherboard serial numbers, CPU identifiers, disk volume serials, or OS machine GUIDs) are **NEVER scanned, collected, hashed, or transmitted**.
Only in the event of severe platform abuse, rate flooding, or administrative sanctions does the edge server issue a signed cryptographic hardware challenge (`hwid_challenge`). Upon receiving this challenge, the local Rust engine computes a one-way salted SHA-256 hardware hash (`hwid_hash`) strictly to enforce machine-level suspension and immediately lock client execution.

**7.5 Admin-Only Telemetry Profiles (Zero Public Leakage):**
Diagnostic telemetry records (such as client IP network hash, OS platform/version, linked Discord account counts, and total playtime) are strictly segregated behind authenticated administrator credentials (`/api/admin/*`). The public leaderboard API (`/api/leaderboard`) strictly exposes only public handles, rank numbers, quest counts, and total orbs.

**7.6 Low-Resource Feature-Flagged In-App Sponsorships:**
The application may display feature-flagged, non-intrusive, strictly muted sponsorship cards during active quest emulation. Such containers are lazy-loaded exclusively while a quest is running, contain zero unmuted audio, spawn zero background WebViews, and unmount immediately when the quest stops.

**7.7 Administrative Moderation & Network Abuse Mitigation:**
To safeguard the community network against DDoS attacks, automated scraping, bot spamming, and fraudulent quest submissions, Cloudflare edge nodes enforce velocity checks. Two distinct hashed identifiers are derived from client network addresses at the Cloudflare edge: (1) an ephemeral daily-rotating rate-limit hash that expires at midnight UTC and cannot be linked across days, used exclusively for request throttling; and (2) an isolated persistent network ban hash (prefixed `net:`) that does not rotate, used exclusively when a network-level ban must remain enforced across days. Both are one-way SHA-256 hashes; your plaintext IP address is never stored or exposed. Project Lunar administrators reserve the right to enforce administrative actions against abusive traffic, including:
- Immediate disqualification and removal from the public community leaderboard;
- Non-reversible, anonymous salted ban hashes (prefixed `net:`) to prevent ban-evasion re-registration without retaining plaintext IP addresses;
- Discarding synthetic or fraudulent quest submissions.

**7.8 Data Retention and Right to be Forgotten (GDPR Article 17 / CCPA / DPDP §12):**
Any user may exercise their **Right to Erasure** at any time:
- Users may submit a self-service purge request via **Settings → Privacy & Data → Delete All Cloud & Local Data** or the automated endpoint `POST /api/user/delete`.
- Upon receipt of the request authenticated by the device erasure token, every per-user row across all five database tables is permanently expunged from the edge database: user profile (`users`), statistics (`user_stats`), telemetry records (`user_telemetry`), linked authentication identities (`user_identities`), and active WebAuthn challenges (`webauthn_challenges`). The operation completes within sixty (60) seconds. Network-level ban hashes are not linked to your public record and are retained only while an abuse ban remains necessary.
- **Export before erasure:** use **Export My Data (JSON)** to download your local settings, ledger, and any opted-in cloud record. The export is generated locally and is not uploaded to Project Lunar.

**7.9 Optional Account Recovery & Cross-Device Identity Linking:**
To allow users to preserve their pseudonym, Orbs, and achievements across desktop re-installations or multiple devices without adopting invasive email databases or passwords, LunarQuest provides an optional self-service Account Recovery portal (`/recover.html`):
1. **FIDO2 / WebAuthn Passkeys:** Modern asymmetric public-key authentication. The user's device generates a dedicated keypair inside the hardware security module (Touch ID, Face ID, Windows Hello, or physical security key). Only the public credential ID, raw public key bytes, and signature counter are registered on the edge database. **Zero biometric information ever leaves the device.**
2. **Steam OpenID 2.0:** Secure cryptographic assertion proving ownership of a Steam community account. The authenticated 64-bit Steam ID is salted and hashed with a secret cryptographic pepper into a non-reversible HMAC string (`steam:<hash>`). **Zero Steam passwords, session tokens, or profile data are accessed or stored.**
3. **Google Identity OAuth (PKCE):** Standardized OpenID Connect with Proof Key for Code Exchange (PKCE) requesting strictly minimal identity scope (`openid`). The Google subject identifier (`sub`) is hashed with a secret cryptographic pepper (`google:<hash>`). **Zero Google passwords, OAuth access tokens, refresh tokens, profiles, or emails are stored.**
4. **Device Handoff Codes:** An ephemeral 6-digit numeric pairing code with a strict five-minute time-to-live. Users on an existing authenticated machine can generate a handoff code to bind a secondary installation via deep link (`lunarquest://claim?code=...`) without typing credentials. The pairing code is consumed and immediately expunged upon claim.

**7.10 60-Day Dormant Account Reclamation Policy:**
To prevent malicious handle squatting and preserve available pseudonyms for active community members:
- Any account that has bound at least one recovery identity (Passkey, Steam, or Google) is **permanently protected** against handle reclamation.
- Any unlinked account that has recorded active quest activity within the preceding sixty (60) days is **fully protected** against handle reclamation.
- Unlinked accounts with zero quest activity for more than sixty (60) consecutive days may have their public handle released back to the community pool. No personal data or private records are disclosed during handle reclamation.

---

### 8. SECURITY ARCHITECTURE & LOCAL INTEGRITY
While LunarQuest transmits no operational data by default, the security of the local machine remains of paramount importance:
- **Zero Privilege Escalation:** LunarQuest executes entirely within standard user-space privileges and does not require administrative (`sudo` / root / UAC) elevation for normal operation.
- **Input Sanitization:** Process arguments and window titles are sanitized prior to dispatching to operating system process management routines to prevent command injection vulnerabilities.
- **Cryptographic Minisign Verification:** All update bundles are cryptographically verified with Minisign public keys before being executed by the auto-updater.
- **Secure Native IPC:** Communications with the local Discord desktop client utilize standard operating system IPC socket access controls, preventing unauthorized cross-user interference on multi-user systems.

---

### 9. AMENDMENTS AND MODIFICATIONS TO THIS POLICY
Project Lunar reserves the prerogative to amend, revise, or refine this Privacy Policy at intervals to reflect architectural updates, regulatory requirements, or platform modifications. When changes are made, the revised Policy will be published within the repository and packaged with subsequent releases of the Software, bearing an updated "Last Revised" date. Users are encouraged to inspect this document periodically.

---

### 10. CONTACT INFORMATION
For privacy questions, data protection inquiries, or statutory rights requests regarding this Privacy Policy:  
**Email:** `contact.theraj01@gmail.com`
