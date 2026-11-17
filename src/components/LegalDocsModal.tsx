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
                Official terms, EULA, privacy policy, non-affiliation disclaimers, and open-source license.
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
            { id: "license", label: "MIT License", icon: CheckCircle2 },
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
                Effective Date: November 16, 2026 | Project Lunar Legal Documentation
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">1. Functional Scope & Nature of Software</h4>
              <p>
                LunarQuest is an open-source, client-side developer utility and game presence emulation framework engineered exclusively to facilitate cross-platform presence bridging, local inter-process communication (IPC) simulation, window title orchestration, and development-stage activity presence simulation across Apple macOS, Microsoft Windows, and GNU/Linux environments.
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">2. Grant of Limited License</h4>
              <p>
                Subject to User's strict adherence to this Agreement and the applicable MIT open-source license, Licensor grants User a personal, revocable, non-exclusive, non-transferable, royalty-free license to download, install, execute, and utilize the executable binaries of LunarQuest on hardware legitimately owned or controlled by User.
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">3. User Warranties & Prohibited Conduct</h4>
              <p>
                User warrants that User shall not utilize the Software for any fraudulent, malicious, or tortious purpose, nor package or distribute the Software alongside spyware, trojans, or ransomware. User retains sole, non-delegable responsibility for the configuration of game identifiers and socket connections.
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">4. Assumption of Risk & Third-Party Terms</h4>
              <p>
                User acknowledges that online service providers (including Discord Inc.) maintain independent Terms of Service. User voluntarily assumes all foreseeable and unforeseeable risks, including administrative actions, warnings, rate-limiting, forfeitures of virtual promotions, or account restrictions.
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">5. Absolute Disclaimer of Warranties</h4>
              <p className="font-mono text-xs bg-slate-950 p-3 rounded-xl border border-white/5 text-slate-400">
                TO THE MAXIMUM EXTENT PERMITTED UNDER APPLICABLE LAW, THE SOFTWARE IS PROVIDED ENTIRELY ON AN "AS IS" AND "AS AVAILABLE" BASIS, WITHOUT WARRANTIES OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, OR FREEDOM FROM PROGRAMMING ERRORS.
              </p>
            </div>
          )}

          {activeDoc === "privacy" && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white border-b border-white/10 pb-2">
                LunarQuest Privacy Policy & Local-Only Guarantee
              </h2>
              <p className="text-slate-400 font-mono text-[11px]">
                Effective Date: November 16, 2026 | Privacy-by-Design Architecture
              </p>
              <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 space-y-1">
                <span className="font-bold block">100% Zero-Remote Surveillance Commitment</span>
                <p className="text-xs">
                  LunarQuest contains zero analytics beacons, tracking cookies, telemetry collectors, or remote crash loggers. All data operations are strictly intra-device.
                </p>
              </div>
              <h4 className="text-sm font-semibold text-cyan-300">1. Zero Credential Collection</h4>
              <p>
                We do NOT ask for, read, inspect, store, or transmit your Discord credentials, user authentication tokens, email addresses, passwords, or Multi-Factor Authentication (MFA) secrets.
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">2. Local Process & Socket Boundaries</h4>
              <p>
                Window generation, process emulation, and IPC socket communications occur exclusively through local Unix Domain Sockets ($TMPDIR/discord-ipc-0) or Windows Named Pipes (\\.\pipe\discord-ipc-0).
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">3. Optional Leaderboard (Section 7)</h4>
              <p>
                Participation in the Cloudflare-hosted public leaderboard is strictly opt-in. Safe non-sensitive metrics (alias, OS, completed quest name, and duration) are only broadcast when the user explicitly provides consent.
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
                Effective Date: November 16, 2026 | Cloudflare Global Edge Telemetry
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
                Effective Date: November 16, 2026 | End-User Rights & Covenants
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">1. Intellectual Property & Branding</h4>
              <p>
                "LunarQuest", "Project Lunar", and related logos are trademarks of Project Lunar. All third-party game titles, trademarks, and corporate identifiers referenced within the application are the property of their respective owners, utilized solely for nominative identification and technical compatibility.
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">2. Limitation of Liability</h4>
              <p>
                In no event shall Project Lunar or its contributors be liable for any indirect, special, incidental, punitive, or consequential damages, including loss of profits, third-party account disciplinary actions, or data loss.
              </p>
              <h4 className="text-sm font-semibold text-cyan-300">3. Export Controls</h4>
              <p>
                User warrants that User is not located in any sanctioned territory or on any denied-party registry under United States or international export administration laws.
              </p>
            </div>
          )}

          {activeDoc === "disclaimer" && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white border-b border-white/10 pb-2">
                Legal Disclaimer & Non-Affiliation Statement
              </h2>
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 space-y-1">
                <span className="font-bold block">NON-AFFILIATION NOTICE</span>
                <p className="text-xs">
                  LunarQuest is an independent community project and is NOT affiliated with, authorized, endorsed, or sponsored by Discord Inc., Microsoft Corporation, Valve Corporation, Epic Games, or any game developer.
                </p>
              </div>
              <h4 className="text-sm font-semibold text-cyan-300">Nominative Trademark Notice</h4>
              <p>
                All company, product, and service names used in this application are for identification purposes only. All trademarks and registered trademarks are the property of their respective owners.
              </p>
              <h4 className="text-sm font-semibold text-white">Compliance with Online Platform Rules</h4>
              <p>
                Users are solely responsible for ensuring that their use of presence emulation tools complies with the Terms of Service and Community Guidelines of any online service or platform they utilize.
              </p>

              <h4 className="text-sm font-semibold text-white">Artwork & Logo Attribution</h4>
              <div className="p-3.5 rounded-xl bg-black/60 border border-white/10 text-xs text-zinc-300 space-y-1.5">
                <span className="font-semibold text-white block">Visual Media & Logo Attribution</span>
                <p>
                  The LunarQuest emblem illustration (celestial hand and starlight visual) is sourced from Pinterest. All copyrights, moral rights, and intellectual property belong entirely to their original author and creator. LunarQuest claims no proprietary ownership over the original artwork.
                </p>
                <p className="text-[11px] text-zinc-500 font-mono">
                  Original copyright remains with the original artist. If you are the creator and request attribution adjustments or removal, contact <a href="mailto:contact.theraj01@gmail.com" className="text-white underline">contact.theraj01@gmail.com</a>.
                </p>
              </div>
            </div>
          )}

          {activeDoc === "license" && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white border-b border-white/10 pb-2">
                MIT Open-Source License
              </h2>
              <p className="text-slate-400 font-mono text-[11px]">
                Copyright (c) 2026 Project Lunar Contributors
              </p>
              <pre className="p-4 rounded-xl bg-slate-950 border border-white/10 font-mono text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">
{`Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`}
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
