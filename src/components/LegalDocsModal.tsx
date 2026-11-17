import React, { useState } from "react";
import { X, Shield, FileText, Lock, AlertTriangle, Scale, CheckCircle2 } from "lucide-react";
import { LegalDocType } from "../types";

interface LegalDocsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LegalDocsModal: React.FC<LegalDocsModalProps> = ({ isOpen, onClose }) => {
  const [activeDoc, setActiveDoc] = useState<LegalDocType>("tos");

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 sm:p-6 animate-in fade-in duration-200">
      <div className="bg-[#0a0d16] border border-white/[0.08] rounded-2xl max-w-4xl w-full h-[85vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between bg-black/40">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-xl bg-sky-500/10 border border-sky-400/20 text-sky-400">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-semibold text-white tracking-tight">
                Project Lunar: Legal & Regulatory Documentation
              </h3>
              <p className="text-xs text-zinc-400">
                Official terms, EULA, privacy policy, non-affiliation disclaimers, and software license.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-zinc-400 hover:text-white transition-all border border-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Selection Bar */}
        <div className="flex items-center space-x-1.5 px-6 py-2.5 border-b border-white/[0.06] bg-black/20 overflow-x-auto text-xs">
          {[
            { id: "tos", label: "Terms of Service", icon: FileText },
            { id: "privacy", label: "Privacy Policy", icon: Lock },
            { id: "charter", label: "Telemetry & Leaderboard Charter", icon: Shield },
            { id: "eula", label: "EULA", icon: Scale },
            { id: "disclaimer", label: "Non-Affiliation Disclaimer", icon: AlertTriangle },
            { id: "license", label: "Software License", icon: CheckCircle2 },
          ].map((tab) => {
            const Icon = tab.icon;
            const isCurrent = activeDoc === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveDoc(tab.id as LegalDocType)}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg font-medium transition-all whitespace-nowrap ${
                  isCurrent
                    ? "bg-white/[0.08] text-white border border-white/[0.1] shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.02]"
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isCurrent ? "text-sky-400" : "text-zinc-400"}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 text-zinc-300 text-xs sm:text-sm font-sans leading-relaxed space-y-4">
          {activeDoc === "tos" && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white border-b border-white/10 pb-2">
                LunarQuest Terms of Service & User Agreement
              </h2>
              <p className="text-slate-400 font-mono text-[11px]">
                Effective Date: November 17, 2026 | Project Lunar Legal Documentation
              </p>

              <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 space-y-1">
                <span className="font-bold block text-rose-400">CRITICAL LEGAL NOTICE & VOLUNTARY RISK ASSUMPTION:</span>
                <p className="text-xs">
                  LunarQuest is an independent local simulation and companion utility. Online platforms (including Discord Inc.) enforce automated fraud detection and terms of service. Project Lunar bears ZERO liability for any third-party account warnings, bans, suspensions, or revoked rewards. You use this software entirely at your own risk.
                </p>
              </div>

              <h4 className="text-sm font-semibold text-cyan-300">1. Scope of Utility & Absolute Non-Affiliation</h4>
              <p>
                LunarQuest operates strictly locally by broadcasting standard local Rich Presence messages to the local Discord desktop client through the standard local IPC socket/pipe interface (<code>discord-ipc-0</code>) and managing local dummy process instances. Project Lunar is completely unaffiliated with, and unendorsed by, Discord Inc., Valve Corporation, Epic Games Inc., Riot Games, HoYoverse, or any other game publisher.
              </p>

              <h4 className="text-sm font-semibold text-cyan-300">2. Grant of Limited License</h4>
              <p>
                Subject to User's strict adherence to this Agreement and the Software License, Licensor grants User a personal, revocable, non-exclusive, non-transferable, royalty-free license to download, install, execute, and utilize the executable binaries of LunarQuest solely for personal, non-commercial evaluation and simulation purposes on hardware legitimately owned or controlled by User.
              </p>

              <h4 className="text-sm font-semibold text-cyan-300">3. User Warranties & Prohibited Conduct</h4>
              <p>
                User expressly agrees NOT to: (i) deploy the Software for unlawful, fraudulent, or malicious purposes; (ii) tamper with, bypass, or circumvent any anti-cheat software (such as Easy Anti-Cheat, BattlEye, Riot Vanguard, Ricochet, VAC); (iii) inject code or hook memory of Discord or any game executable; (iv) intercept, capture, or harvest any authentication tokens, passwords, or session secrets; or (v) package the Software alongside malware or trojans.
              </p>

              <h4 className="text-sm font-semibold text-cyan-300">4. Assumption of Risk, Ban Immunity & Zero Reward Guarantee</h4>
              <p>
                User retains sole, non-delegable responsibility for compliance with all third-party Terms of Service. Project Lunar makes NO GUARANTEE of ban immunity or quest completion. Project Lunar disclaims any liability for third-party account sanctions, rate limits, bans, or lost promotional items/Orbs.
              </p>

              <h4 className="text-sm font-semibold text-cyan-300">5. Absolute Disclaimer of Warranties ("AS IS")</h4>
              <p className="font-mono text-xs bg-slate-950 p-3 rounded-xl border border-white/5 text-slate-400">
                TO THE MAXIMUM EXTENT PERMITTED UNDER APPLICABLE LAW, THE SOFTWARE IS PROVIDED ENTIRELY ON AN "AS IS", "WITH ALL FAULTS", AND "AS AVAILABLE" BASIS, WITHOUT WARRANTIES OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, TITLE, ACCURACY, AND NON-INFRINGEMENT.
              </p>

              <h4 className="text-sm font-semibold text-cyan-300">6. Limitation of Liability & Aggregate Cap</h4>
              <p>
                In no event shall Project Lunar, its authors, or contributors be liable for any direct, indirect, special, incidental, punitive, or consequential damages. Aggregate cumulative liability under this Agreement shall never exceed $0.00 USD (or maximum $1.00 USD).
              </p>

              <h4 className="text-sm font-semibold text-cyan-300">7. User Indemnification & Dispute Resolution</h4>
              <p>
                User agrees to indemnify, defend, and hold harmless Project Lunar from all claims, losses, or legal costs arising from User's use or misuse of the Software or third-party disputes. All disputes must be resolved through binding individual arbitration under California law with an explicit class action waiver and a 1-year statute of limitations.
              </p>
            </div>
          )}

          {activeDoc === "privacy" && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white border-b border-white/10 pb-2">
                LunarQuest Privacy Policy & Local-Only Guarantee
              </h2>
              <p className="text-slate-400 font-mono text-[11px]">
                Effective Date: November 17, 2026 | Privacy-by-Design Architecture
              </p>
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 space-y-1">
                <span className="font-bold block">100% Zero-Remote Surveillance Commitment</span>
                <p className="text-xs">
                  LunarQuest contains zero analytics beacons, tracking cookies, telemetry collectors, or remote crash loggers. All core presence operations are strictly intra-device.
                </p>
              </div>
              <h4 className="text-sm font-semibold text-cyan-300">1. Zero Credential Collection (CFAA Compliance)</h4>
              <p>
                We do NOT ask for, read, inspect, store, or transmit your Discord credentials, user authentication tokens, email addresses, passwords, or Multi-Factor Authentication (MFA) secrets.
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">2. Local Process & Socket Boundaries</h4>
              <p>
                Window generation, process emulation, and IPC socket communications occur exclusively through local Unix Domain Sockets ($TMPDIR/discord-ipc-0) or Windows Named Pipes (\\.\pipe\discord-ipc-0).
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">3. Optional Leaderboard (Strictly Opt-In)</h4>
              <p>
                Participation in the Cloudflare-hosted public leaderboard is strictly opt-in. Safe non-sensitive metrics (alias, OS, completed quest name, and duration) are only broadcast when the user explicitly provides consent.
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">4. Right to be Forgotten (GDPR Article 17)</h4>
              <p>
                Any user who opts into the leaderboard can permanently expunge their profile and quest logs at any time via the self-service erasure endpoint (<code>POST /api/user/delete</code>).
              </p>
            </div>
          )}

          {activeDoc === "charter" && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white border-b border-white/10 pb-2 flex items-center gap-2">
                <Shield className="w-5 h-5 text-sky-400" />
                Community Leaderboard & Safe Data Charter
              </h2>
              <p className="text-slate-400 font-mono text-[11px]">
                Effective Date: November 17, 2026 | Cloudflare Global Edge Telemetry
              </p>
              <div className="p-4 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-300 space-y-1">
                <span className="font-bold block">Zero Account Credentials Stored or Transmitted</span>
                <p className="text-xs">
                  LunarQuest never reads, collects, or transmits Discord authentication tokens, passwords, MFA secrets, or chat messages. All presence is emulated locally.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-950 border border-emerald-500/20 text-emerald-300 space-y-1">
                  <span className="font-bold block text-emerald-400">✅ Permitted Safe Telemetry (Opt-In):</span>
                  <ul className="list-disc list-inside space-y-0.5 text-slate-300">
                    <li>Public handle / alias (e.g. AstroRunner#4021)</li>
                    <li>OS Platform category (macOS / Windows / Linux)</li>
                    <li>Completed quest title & game name</li>
                    <li>Emulated time in minutes & Orbs count</li>
                    <li>Application client version</li>
                  </ul>
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-rose-500/20 text-rose-300 space-y-1">
                  <span className="font-bold block text-rose-400">🛑 Strictly Forbidden Data:</span>
                  <ul className="list-disc list-inside space-y-0.5 text-slate-300">
                    <li>Zero Discord tokens, sessions, or cookies</li>
                    <li>Zero passwords, email addresses, or phone numbers</li>
                    <li>Zero direct messages or channel logs</li>
                    <li>Zero persistent IP address storage</li>
                    <li>Zero local directory or filesystem scanning</li>
                  </ul>
                </div>
              </div>

              <h4 className="text-sm font-semibold text-cyan-300">GDPR & CCPA Rights: Right to be Forgotten</h4>
              <p>
                Under GDPR Article 17, any user may instantly purge their public profile and all historical quest records using the self-service erasure endpoint (<code className="text-cyan-400">POST /api/user/delete</code>) or through the Cloudflare web dashboard.
              </p>
            </div>
          )}

          {activeDoc === "eula" && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white border-b border-white/10 pb-2">
                LunarQuest End-User License Agreement ("EULA")
              </h2>
              <p className="text-slate-400 font-mono text-[11px]">
                Effective Date: November 17, 2026 | End-User Rights & Covenants
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">1. Proprietary Software Grant & Scope</h4>
              <p>
                Licensor grants User a personal, revocable, non-exclusive, non-transferable, royalty-free license to execute compiled binaries of the Software solely for personal, non-commercial evaluation and simulation purposes on hardware owned or controlled by User.
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">2. Strict Restrictions & Non-Circumvention</h4>
              <p>
                User shall not reverse engineer proprietary components, tamper with anti-cheat drivers, inject code into third-party games, harvest account tokens, or bundle the Software with malicious code. Interoperability mechanisms are strictly limited to statutory safe harbors (17 U.S.C. § 1201(f) & EU Directive 2009/24/EC).
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">3. Antivirus False-Positives & Ban Disclaimer</h4>
              <p>
                Process creation and local socket emulation may trigger heuristic antivirus false positives (e.g. Windows Defender SmartScreen). User assumes full responsibility for execution. Licensor provides zero warranty of ban immunity or quest rewards and bears zero liability for third-party account restrictions.
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">4. Complete Limitation of Liability & Cap</h4>
              <p>
                In no event shall Project Lunar or its contributors be liable for any direct, indirect, special, incidental, punitive, or consequential damages. Licensor's aggregate cumulative liability shall not exceed $0.00 USD.
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">5. Binding Individual Arbitration & 1-Year Limitation</h4>
              <p>
                All disputes shall be decided by binding individual arbitration with a mutual class action waiver. Any claim must be filed within one (1) year after the cause of action arises or be permanently barred.
              </p>
            </div>
          )}

          {activeDoc === "disclaimer" && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white border-b border-white/10 pb-2">
                Legal Disclaimer & Non-Affiliation Statement
              </h2>
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 space-y-1">
                <span className="font-bold block">ABSOLUTE NON-AFFILIATION NOTICE</span>
                <p className="text-xs">
                  LunarQuest is an independent community software companion. It is NOT affiliated with, authorized, endorsed, sponsored, or certified by Discord Inc., Valve Corporation, Epic Games, Riot Games, HoYoverse, EA, Blizzard, Sony, Microsoft, or any game publisher.
                </p>
              </div>
              <h4 className="text-sm font-semibold text-cyan-300">1. Nominative Fair Use of Trademarks</h4>
              <p>
                All company, product, and game names used in this application are for descriptive and technical interoperability purposes only (15 U.S.C. § 1115(b)(4)). All trademarks and registered marks are the property of their respective owners.
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">2. Statutory Interoperability (DMCA § 1201(f))</h4>
              <p>
                Protocol inspection and local socket communication are executed strictly within the statutory interoperability exemptions under Section 1201(f) of the Digital Millennium Copyright Act and Article 6 of the EU Software Directive (Directive 2009/24/EC).
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">3. Non-Tampering & Anti-Cheat Coexistence</h4>
              <p>
                LunarQuest does not inject DLLs, patch process memory, bypass anti-cheat systems (Easy Anti-Cheat, BattlEye, Vanguard), or crack server traffic. It operates purely as a local user-space utility communicating via local standard OS IPC sockets.
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">4. Anti-Inducement & Account Compliance</h4>
              <p>
                Project Lunar does not encourage or induce any breach of third-party platform rules. Users are solely responsible for ensuring compliance with third-party Terms of Service.
              </p>

              <h4 className="text-sm font-semibold text-white">5. DMCA Safe Harbor Notice & Takedown Protocol</h4>
              <div className="p-3.5 rounded-xl bg-black/60 border border-white/10 text-xs text-zinc-300 space-y-1.5">
                <p>
                  Project Lunar respects intellectual property rights. If you are a copyright or trademark owner and request modification or removal of any asset, identifier, or artwork, submit a notice pursuant to 17 U.S.C. § 512 to our designated agent:
                </p>
                <p className="text-[11px] text-zinc-400 font-mono">
                  Designated Agent Email: <a href="mailto:contact.theraj01@gmail.com" className="text-sky-400 underline">contact.theraj01@gmail.com</a>. Disputed items will be reviewed and removed within 48 hours.
                </p>
              </div>
            </div>
          )}

          {activeDoc === "license" && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white border-b border-white/10 pb-2">
                LunarQuest Proprietary Software License
              </h2>
              <p className="text-slate-400 font-mono text-[11px]">
                Copyright (c) 2026 Project Lunar Contributors. All Rights Reserved.
              </p>
              <pre className="p-4 rounded-xl bg-slate-950 border border-white/10 font-mono text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">
{`LUNARQUEST PROPRIETARY SOFTWARE LICENSE

Copyright (c) 2026 Project Lunar Contributors. All Rights Reserved.

NOTICE: This software, compiled binaries, documentation, assets, and all associated
intellectual property ("Software") are the exclusive proprietary property of
Project Lunar Contributors.

GRANT OF LIMITED LICENSE:
A personal, revocable, non-exclusive, non-transferable, non-sublicensable, royalty-free
license is granted to end users solely to install and use the compiled binary
distributions of this Software for personal, non-commercial evaluation and simulation
purposes, strictly subject to the terms of the End-User License Agreement (EULA.md)
and Terms of Service (TERMS_OF_SERVICE.md).

RESTRICTIONS:
You may NOT, under any circumstances:
  1. Copy, reproduce, distribute, publish, or publicly display the source code.
  2. Modify, adapt, translate, reverse-engineer, decompile, disassemble, or create
     derivative works based on the Software or any portion thereof.
  3. Remove, alter, or obscure any proprietary notices, labels, or marks.
  4. Use the Software for commercial purposes without prior written authorization.
  5. Sublicense, sell, rent, lease, or transfer rights to the Software.
  6. Use the Software to bypass anti-cheat systems, tamper with memory, or harvest tokens.

NO OPEN-SOURCE LICENSE IS GRANTED:
This repository is made publicly visible for reference and download of official
release artifacts only. Public visibility does NOT constitute an open-source license.
No license under any open-source or free-software license (including MIT, Apache,
GPL, LGPL, or similar) is granted, implied, or applicable.

DISCLAIMER OF WARRANTIES:
THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED,
INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A
PARTICULAR PURPOSE, AND NON-INFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES, OR OTHER LIABILITY.`}
              </pre>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-white/10 flex items-center justify-between bg-black/40">
          <div className="flex items-center space-x-2 text-xs text-zinc-400 font-mono">
            <span>Direct Inquiries:</span>
            <a
              href="mailto:contact.theraj01@gmail.com"
              className="text-sky-400 hover:text-sky-300 underline"
            >
              contact.theraj01@gmail.com
            </a>
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white transition-all border border-white/10"
          >
            I Acknowledge & Understand
          </button>
        </div>
      </div>
    </div>
  );
};
