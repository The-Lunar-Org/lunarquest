# LUNARQUEST COMPREHENSIVE LEGAL DISCLAIMER & REGULATORY NOTICE

**Last Revised: December 4, 2026**  
**Effective Date: December 4, 2026**  
**Applicable Version: LunarQuest v3.0.0 (Final Official Release — End of Life)**

> **END-OF-LIFE & COMMUNITY UPDATES LEGAL NOTICE:** LunarQuest is **officially retired** at **v3.0.0** across macOS, Windows, and Linux. The Lunar Org will release no further official updates, patches, or support. **Any updates, installers, or forks distributed after v3.0.0 originate solely from independent third-party community contributors** and are NOT verified, signed, endorsed, or warranted by The Lunar Org. Exercise caution, inspect source code, and verify cryptographic signatures and SHA-256 checksums before installing any community build.

---

### 1. ABSOLUTE NON-AFFILIATION NOTICE (DISCORD & GAME PUBLISHERS)
**LunarQuest** (developed and owned by **The Lunar Org**, https://github.com/The-Lunar-Org) is an independent, community-developed desktop utility, presence companion, and simulation studio. 

**LunarQuest is an independent, unofficial utility and is not affiliated with, endorsed by, sponsored by, or connected to Discord Inc., Valve Corporation, Riot Games, Sony Interactive Entertainment, Rockstar Games, or any listed game publisher. All trademarks, service marks, and game titles belong to their respective owners.**

The official Discord platform and client software are operated and owned solely by Discord Inc. at [https://discord.com](https://discord.com). The use in this software, documentation, or accompanying materials of the word "Discord", "PlayStation", "Xbox", "Riot", "Valorant", "Steam", or any specific game title is strictly for descriptive, identification, and technical compatibility purposes.

---

### 2. NOMINATIVE FAIR USE OF TRADEMARKS & BRAND NAMES
All trademarks, registered trademarks, service marks, product names, game titles, console identifiers, corporate trade names, and logos referenced or displayed within the LunarQuest application, LARP Studio presets, documentation, metadata, or distributed materials are the sole intellectual property of their respective owners.

The reference to any trademark, registered mark, or trade name within LunarQuest:
- Is strictly for **nominative, descriptive, and technical interoperability purposes** under statutory and common law principles (including 15 U.S.C. § 1115(b)(4));
- Solely identifies specific software executables, process names, public Application IDs, and activity targets recognizable by Discord's publicly documented local Rich Presence inter-process communication protocol;
- Does **NOT** imply, suggest, or establish any affiliation, sponsorship, endorsement, joint venture, or partnership between Project Lunar and any trademark holder;
- Does not cause commercial confusion, dilution, or unfair competition.

---

### 3. STATUTORY INTEROPERABILITY SAFE HARBOR
LunarQuest has been developed strictly as a client-side interoperability, development-stage presence simulation, and roleplay companion utility. To the extent that any protocol inspection, socket structure observation, or inter-process communication mechanism was examined in creating this utility:
- Such actions were conducted solely for the purpose of enabling technical interoperability between independent computer programs (such as enabling Discord's desktop application to recognize local processes and formatted Rich Presence payloads across Apple macOS, Microsoft Windows, and GNU/Linux);
- Such activities fall squarely within the statutory safe harbor of **Section 1201(f) of the Digital Millennium Copyright Act (17 U.S.C. § 1201(f) - Reverse Engineering for Interoperability)** and **Article 6 of the European Union Software Directive (Directive 2009/24/EC - Decompilation for Interoperability)**;
- No trade secrets or proprietary algorithms were unlawfully extracted, misappropriated, or disclosed.

---

### 4. NON-CIRCUMVENTION, NON-TAMPERING & NO ANTI-CHEAT INTERFERENCE
To protect platform integrity and prevent any unauthorized computer access claims:
1. **No Code Injection or Memory Tampering:** LunarQuest does **NOT** inject DLLs, dylibs, shellcode, or threads into the memory space of the Discord desktop application, any game executable, or any anti-cheat software.
2. **No Anti-Cheat Interference:** LunarQuest does **NOT** disable, interfere with, tamper with, defeat, or manipulate any anti-cheat software (including, without limitation, Riot Vanguard, Easy Anti-Cheat, BattlEye, Valve Anti-Cheat, Ricochet, or Denuvo).
3. **No Network Traffic Interception:** LunarQuest does **NOT** perform man-in-the-middle (MitM) attacks, proxy interception, packet forgery, or protocol cracking against Discord's remote servers, Riot's game servers, or any publisher servers.
4. **Standard Local IPC Only:** LunarQuest communicates strictly via Discord's published local Inter-Process Communication (IPC) socket/pipe interfaces (`discord-ipc-0` through `discord-ipc-9`) or standard operating system process table entries created with user-level privileges.
5. **No Credential Harvesting (CFAA Compliance):** LunarQuest **NEVER** asks for, captures, extracts, stores, or transmits user authentication tokens, passwords, session tokens, cookies, or multi-factor authentication codes. Use of this software does not constitute unauthorized access under the Computer Fraud and Abuse Act (18 U.S.C. § 1030) or any state or international cybercrime statute.

---

### 5. LARP STUDIO & CONSOLE PRESENCE SIMULATION DISCLOSURE
**5.1 Nature of Simulated Presence:** The LARP Studio (Live Activity & Roleplay Studio) module is an interactive presence composer designed for cosmetic roleplay, streaming display, and developer testing. Features including dynamic round-by-round score progression, competitive rank badges (e.g., Radiant, Immortal), match phase simulation (`In Game`, `Agent Select`, `In Queue`), and platform badges (`PLAYING ON PS5`, `PLAYING ON XBOX`) are formatted purely as text and asset keys transmitted across the local Discord IPC socket.

**5.2 No External Account Tampering:**
- Using console presets (`PS5`, `Xbox Series X|S`, `PS4`) does **NOT** access, connect to, or interact with Sony PlayStation Network (PSN) or Microsoft Xbox Live networks.
- Simulated rank badges and scores do **NOT** confer, alter, or guarantee actual in-game competitive rankings, MMR, virtual currency, or competitive standings in any game.
- LunarQuest makes no representations that simulated presence will be interpreted as genuine gameplay by third-party platforms or auditing systems.

**5.3 Local Riot Client Lockfile Reader:**
- LunarQuest includes an optional, user-initiated feature that discovers the local Riot Client lockfile on the user's personal workstation (`%LOCALAPPDATA%\Riot Games\Riot Client\Config\lockfile`) and queries the local loopback port (`https://127.0.0.1:<port>`) solely to inspect the user's own active match state for presence convenience.
- This interaction occurs **strictly on localhost (127.0.0.1)** using local operating system credentials generated by the local Riot Client. Zero network packets are sent outside your device, zero game files are altered, and zero code is injected into Riot Vanguard or the game binary.

**5.4 Explicit Consent Before Console Presets:** Console platform presets (`PS5`, `Xbox Series X|S`, `PS4`) remain locked until you affirmatively accept the in-app Console Presence Disclosure. By accepting, you confirm that you understand the preset is a cosmetic local Rich Presence simulation, that it does not establish a PlayStation Network or Xbox Live connection, that Discord's `Playing on …` header is reserved for console-linked accounts and cannot be reproduced by third-party Rich Presence, and that platform misrepresentation may breach Discord's Terms of Service. Acceptance is stored locally on your device and can be withdrawn at any time by clearing the application's local data.

---

### 6. BACKGROUND SYSTEM TRAY & AUTOMATED UPDATER
**6.1 System Tray Execution:** When configured by the user, LunarQuest may continue running as a minimized background process in the operating system system tray (macOS menu bar / Windows taskbar notification area) to sustain active presence simulation without an open window. The user retains complete manual control to restore the window, stop broadcasts, or quit the application at any time via the tray context menu.

**6.2 Cryptographic Update Verification:** Software updates are downloaded over encrypted HTTPS and verified cryptographically using **Minisign** public-key signatures before installation. Update checks query public release manifests and transmit zero personal identifying information or user telemetry.

---

### 7. ANTI-INDUCEMENT & PROHIBITION ON VIOLATING THIRD-PARTY TERMS
**7.1 No Inducement:** Project Lunar, its authors, and contributors do **NOT** encourage, endorse, solicit, or induce any user to violate the Terms of Service, Community Guidelines, Developer Terms, or End-User License Agreements of Discord Inc. or any digital platform or game publisher.

**7.2 Strict License Prohibition:** The license to use LunarQuest is conditioned on your agreement that you will **NOT** utilize the software for any fraudulent, malicious, deceptive, or abusive purpose, including mass botting, automated fraud, or conduct that harms third-party platforms or services.

**7.3 Contractual Breach Disclaimer:** Project Lunar expressly disclaims any liability for tortious interference with contractual relations. Any decision by a user to deploy this software in relation to third-party accounts is an independent, unilateral, and unguided decision made solely by the user.

---

### 8. ABSOLUTE ASSUMPTION OF RISK: BAN DISCLAIMER & ZERO REWARD GUARANTEE
**8.1 Absolute User Risk:** You choose to use LunarQuest solely at your own voluntary discretion and risk. You bear 100% unshared responsibility for any and all interactions with third-party platforms.

**8.2 Ban & Suspension Disclaimer:** Online platforms (including Discord Inc. and game publishers) deploy automated detection mechanisms, heuristic audits, and administrative reviews. **PROJECT LUNAR AND ITS CONTRIBUTORS DO NOT GUARANTEE THAT YOUR THIRD-PARTY ACCOUNT WILL NOT BE AUDITED, FLAGGED, WARNED, RATE-LIMITED, SUSPENDED, OR PERMANENTLY BANNED.**

**8.3 No Guarantee of Quest Rewards:** Project Lunar makes **NO GUARANTEE OR WARRANTY** that utilizing LunarQuest will successfully fulfill any Discord Quest, grant any virtual badge, reward, in-game item, promotional code, Discord Nitro subscription, or virtual currency. If a third-party platform disqualifies, rejects, rolls back, or revokes quest progress or promotional perks, **PROJECT LUNAR SHALL BEAR ZERO LIABILITY.**

**8.4 Complete Release of Claims:** To the fullest extent permitted by law, you unconditionally release and forever discharge Project Lunar, its developers, contributors, and agents from any and all claims, grievances, damages, losses, or administrative penalties resulting from third-party account sanctions, lost rewards, or competitive disputes.

**8.5 Discord Quest Completion Without Official Game Client — Specific Risk Disclosure:**
Completing Discord Quests by running LunarQuest *without* downloading and running the official game client is inconsistent with Discord's Terms of Service and Quests Community Guidelines. If Discord's automated detection systems or trust & safety team identify simulated activity, your quest access or ability to earn quest rewards may be **temporarily suspended for a period of days or weeks**.

LunarQuest implements the maximum available technical safety safeguards to minimize detection risk. However, **neither Project Lunar nor any third party can guarantee that your account is 100% safe.** Account safety outcomes are ultimately determined solely by Discord Inc. and its trust, safety, and legal teams. By proceeding, you accept this specific risk in full.

---

### 9. ANTIVIRUS & HEURISTIC FALSE-POSITIVE NOTICE
Because LunarQuest creates lightweight dummy processes, manages local window titles, queries local loopback sockets, and establishes local IPC connections, certain antivirus, anti-malware, or heuristic threat-detection engines (such as Microsoft Windows Defender SmartScreen, CrowdStrike, or behavioral scanners) may classify the software or its runners as "unrecognized", "suspicious", or a "generic trojan/hacktool" false positive.

- LunarQuest contains **ZERO** malicious payloads, spyware, ransomware, keyloggers, or trojans.
- The compiled binaries are clean, built from verified code, and signed cryptographically.
- You acknowledge that heuristic alerts are a known characteristic of process simulation utilities. Project Lunar is not responsible for any file quarantining, execution blocks, or operating system alerts triggered by third-party security software.

---

### 10. "AS-IS" WARRANTY DISCLAIMER & LIMITATION OF LIABILITY
**10.1 "AS-IS" DISCLAIMER:** THE SOFTWARE IS PROVIDED "AS IS", "WITH ALL FAULTS", AND "AS AVAILABLE", WITHOUT WARRANTY OF ANY KIND, EITHER EXPRESS, IMPLIED, STATUTORY, OR OTHERWISE, INCLUDING BUT NOT LIMITED TO WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, TITLE, ACCURACY, AND NON-INFRINGEMENT.

**10.2 LIMITATION OF LIABILITY:** IN NO EVENT SHALL THE AUTHORS, COPYRIGHT HOLDERS, MAINTAINERS, OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, PUNITIVE, OR CONSEQUENTIAL DAMAGES (INCLUDING BUT NOT LIMITED TO LOSS OF ACCOUNT ACCESS, BANNING OF ACCOUNTS, LOSS OF VIRTUAL ASSETS, LOSS OF PROFITS, DATA LOSS, HARDWARE DAMAGE, OR SYSTEM DOWNTIME), WHETHER IN AN ACTION OF CONTRACT, TORT (INCLUDING NEGLIGENCE), OR OTHERWISE, ARISING OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

---

### 11. DMCA NOTICE & TAKEDOWN PROCEDURE (17 U.S.C. § 512)
Project Lunar respects the intellectual property rights of all content creators, developers, artists, and publishers. If you believe that any graphic, emblem, artwork, logo, trade name, or code segment in the Software or its distributed materials infringes your copyright or trademark rights:

Please send a formal Notice of Infringement containing:
1. Identification of the copyrighted work or trademark claimed to have been infringed;
2. Identification of the specific material within LunarQuest to be removed or modified;
3. Your contact information (name, address, telephone number, and email);
4. A statement of good faith belief that the disputed use is not authorized;
5. A statement, under penalty of perjury, that the information in the notification is accurate and that you are the owner or authorized to act on behalf of the owner.

**Designated DMCA / IP Contact Email:** `contact.theraj01@gmail.com`

The dedicated [DMCA & IP Takedown Policy](/dmca/) explains the information a rights holder should include. Project Lunar commits to reviewing and removing or modifying any disputed material within forty-eight (48) hours of a valid notification.

---

### 12. CONTACT & LEGAL INQUIRIES
For all formal legal notices, regulatory inquiries, or licensing requests:  
**Email:** `contact.theraj01@gmail.com`
