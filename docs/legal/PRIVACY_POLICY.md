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
- **Zero Account Identity by Default:** We do NOT incorporate tracking cookies, advertising beacons, third-party analytics, crash collectors, or fingerprinting scripts. There is no leaderboard, no username or machine handle, and no external sign-in. The only network calls are anonymous device telemetry (a salted device hash and quest health fields) and a minimal, identifier-free compliance-manifest check described in Section 2.8.
- **No Centralized Account Database:** Project Lunar operates no account system, no username registry, and no data brokering network. There is no community leaderboard, no handle store, and no Google, Steam, or passkey sign-in. Anonymous device telemetry is described in Section 7.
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
- **Nature of Variable:** Random installation identifier (`deviceId`) and random erasure token.
- **Purpose & Scope:** To keep anonymous device metrics distinct and to let you access or erase your own telemetry without an account.
- **Storage & Transmission:** The identifiers and token are stored locally. The edge stores only salted one-way hashes of the identifier and token. Neither value is stored in plaintext.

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
- **Storage & Transmission:** The private key is persisted securely in your operating system's native hardware-backed credential vault (macOS Keychain, Windows Credential Manager, Linux Secret Service). **The private key NEVER leaves your physical workstation and is NEVER transmitted over any network.** Only the corresponding public key is registered with the edge database to authenticate telemetry requests. It is never used for a username, handle, or external sign-in.

#### 2.11 Retired Identity Features (Not Present)
The community leaderboard, usernames/machine handles, WebAuthn passkeys, Steam OpenID, Google Sign-In, the `/recover` portal, and the `lunarquest://auth/claim` desktop handoff have been permanently retired. The application no longer requests, stores, or transmits any of those credentials. Any legacy rows that still exist in the database are unreachable from the public API and are ignored by the current client.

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

**4.3 Total Deletion & Removal:** Complete erasure of the Application and its generated local files can be accomplished at any moment simply by quitting the system tray daemon, removing the application bundle (`LunarQuest.app`) from `/Applications` or deleting the application directory and associated local app data folders. This removes all local state. It does **not** remove the anonymous edge telemetry row; that record is erased through the self-serve control described in Section 7.4.

---

### 5. CHILDREN’S PRIVACY AND STATUTORY COMPLIANCE
**5.1 Age Eligibility (13+):** LunarQuest is not directed to children under thirteen (13). We do not knowingly collect, harvest, solicit, or store personal information from children under thirteen (13), or under the applicable age of digital consent in the user's jurisdiction if that age is higher (for example, sixteen (16) in some EU member states). Where local law requires parental consent for a minor, the minor may use the Software only with that consent.

**5.2 Parental Inquiries:** Because the Software operates purely as a local utility without unauthorized data retention capabilities, Project Lunar holds zero identifiable child data. Parents or legal guardians may inspect documentation or supervise the local computer environment directly.

---

### 6. INTERNATIONAL COMPLIANCE DISCLOSURES (GDPR, CCPA/CPRA)
**6.1 General Data Protection Regulation (GDPR - EU/EEA):**
- Under default operation, Project Lunar acts neither as a "Data Controller" nor as a "Data Processor" regarding end-user operational data, because no personal data is collected, stored, processed, or transmitted to any server controlled by Project Lunar.
- All operational data remains in the continuous custody and sovereign control of the user on their personal hardware.
- Anonymous device telemetry (Section 7) is processed under the legitimate interest of keeping the service operational and abuse-resistant. It contains no username, handle, email, or account identity.

**6.2 California Consumer Privacy Act (CCPA) / California Privacy Rights Act (CPRA):**
- Project Lunar does NOT "sell", "share", or "monetize" consumer personal information as defined under the CCPA/CPRA.
- Project Lunar does not maintain behavioral advertising profiles or cross-context tracking databases.

**6.3 India Digital Personal Data Protection Act, 2023 (DPDP Act) & Global Statutory Rights:**
- Where the DPDP Act 2023 applies, Project Lunar processes anonymous device telemetry solely for the operational purposes described in Section 7. No account identity is collected.
- You may exercise rights of access, correction, erasure, grievance redressal, and nomination through the self-serve controls in Section 7.8 or by contacting `contact.theraj01@gmail.com`.
- **How to exercise access, correction, and erasure:** Open **Settings → Privacy & Data** and choose **Export My Data (JSON)** for a portable copy of your local settings, ledger, and any opted-in cloud record, or **Delete All Cloud & Local Data** to erase the public record and local identifiers. You may also email `contact.theraj01@gmail.com`; we will verify the request using the device identifier and erasure token so a third party cannot erase or enumerate your record.
- **Consumer Statutory Rights Savings Clause:** Nothing in this Policy limits any non-waivable right you hold under applicable consumer-protection, accessibility, or data-protection law in your country of residence, including the DPDP Act 2023 (India), GDPR (EU/EEA), UK GDPR, CCPA/CPRA (California), and the Australian Privacy Principles.

---

### 7. ANONYMOUS DEVICE TELEMETRY (CLOUDFLARE EDGE SERVICE)
**7.1 No Account, No Leaderboard:** There is no community leaderboard, public profile, username, machine handle, rank, or standings page. LunarQuest does not operate Google, Steam, or passkey sign-in and does not expose a recovery portal.

**7.2 Permitted Telemetry Categories (Strictly Anonymous):**
Pursuant to **Data Minimization (GDPR Article 5(1)(c))**, the edge receives only:
1. A one-way salted hash of the locally generated installation identifier (`deviceId`). The raw identifier never leaves the device.
2. High-level operating-system category and client version.
3. Quest names, durations, and timestamps needed for anonymous device and quest health metrics.
4. A one-way salted hash of the erasure token, so you can access or erase your own row without an account.
No username, handle, display name, email, Discord account, or external identity is accepted. Legacy clients that still send `username`, `leaderboardOptIn`, or `orbsEarned` are accepted for compatibility, and those fields are silently ignored.

**7.3 Strictly Prohibited & Protected Secrets (NEVER COLLECTED):**
- Zero Discord tokens, session cookies, OAuth tokens, or passwords.
- Zero Discord messages, guild memberships, friend lists, or email addresses.
- Zero Discord snowflake identifiers.
- Zero real names, physical addresses, telephone numbers, or financial details.
- Zero plaintext IP addresses. Cloudflare edge nodes use one-way SHA-256 hashes for rate limiting and network bans.
- Zero LARP Studio presence or Riot match records.

**7.4 Data Retention and Erasure (GDPR Article 17 / CCPA / DPDP §12):**
You may erase your anonymous telemetry row at any time with **Settings → Privacy & Data → Reset / Clear Local Data** or `POST /api/v2/erase`, authenticated by the locally stored erasure token. The per-device telemetry row, quest events, and statistics are removed. Non-reversible salted ban hashes are retained only while an abuse ban remains necessary.

**7.5 Admin-Only Operational Profiles (Zero Public Leakage):**
The admin console shows only anonymized device labels, OS/version, quest health, risk, and support state behind authenticated `/api/admin/*` endpoints. It does not query usernames, handles, identity links, or leaderboard fields.

**7.6 On-Demand Hardware Identifier Challenges (Anti-Abuse Enforcement):**
Hardware identifiers are never scanned during normal use. Only after a severe abuse event does the edge issue a signed challenge that computes a one-way hardware hash keyed with the local install secret to enforce a machine ban.

**7.7 Administrative Abuse Mitigation:** Edge nodes enforce velocity checks and may discard fraudulent submissions. Administrative actions use non-reversible salted device and network hashes, plus a stable hardware hash keyed with the local install secret, and never require a plaintext IP address.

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
