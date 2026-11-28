#!/usr/bin/env node
/**
 * Runner-side security regression suite (Node, no browser).
 *
 * Verifies the invariants that are cheapest to check statically but most expensive to get wrong:
 *   - the extension manifest stays least-privilege,
 *   - the Tauri config keeps the high-risk switches off and the CSP strict,
 *   - the Windows manifest requests asInvoker (never UAC elevation),
 *   - no release script emits an unsigned updater target or a wildcard CORS origin,
 *   - the anti-cheat denylist exists in both the Rust spawn guard and the UI resolver.
 *
 * Rust-level invariants (path traversal, reserved names, anti-cheat, IPC frames) are covered by
 * `cargo test` in src-tauri and runners/*.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  decodeUpdaterPublicKey,
  verifyMinisignPayload,
  verifyMinisignSignatureText,
} from "./minisign-verify.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
const readJson = (relative) => JSON.parse(read(relative));

/** Recursively list files under a repo-relative directory, excluding build/vendor output. */
function walk(relativeDir) {
  const files = [];
  const visit = (absoluteDir) => {
    for (const entry of fs.readdirSync(absoluteDir, { withFileTypes: true })) {
      if (["target", "node_modules", ".git", "dist", ".wrangler"].includes(entry.name)) continue;
      const full = path.join(absoluteDir, entry.name);
      if (entry.isDirectory()) visit(full);
      else files.push(path.relative(root, full));
    }
  };
  visit(path.join(root, relativeDir));
  return files;
}

test("Tauri security switches stay locked down", () => {
  const config = readJson("src-tauri/tauri.conf.json");
  assert.equal(config.app.withGlobalTauri, false);
  assert.equal(config.app.security.freezePrototype, true);
  assert.deepEqual(config.app.security.capabilities, ["default"]);
  assert.equal(config.app.security.assetProtocol.enable, false);
  const csp = config.app.security.csp;
  assert.ok(csp.includes("default-src 'self'"));
  assert.ok(csp.includes("object-src 'none'"));
  assert.ok(csp.includes("base-uri 'none'"));
  assert.ok(csp.includes("frame-ancestors 'none'"));
  assert.ok(csp.includes("form-action 'none'"));
  assert.ok(!csp.includes("unsafe-eval"));
  assert.ok(!csp.includes("asset.localhost"));
});

test("every bundle keeps the same hardened security block", () => {
  for (const relative of [
    "src-tauri/tauri.macos.conf.json",
    "src-tauri/tauri.windows.conf.json",
    "src-tauri/tauri.linux.conf.json",
  ]) {
    const config = readJson(relative);
    // Platform overlays must not reintroduce a permissive CSP or global Tauri object.
    assert.equal(config.app.withGlobalTauri, undefined, relative);
    assert.equal(config.app.security, undefined, relative);
  }
});

test("Windows manifest never requests elevation or uiAccess", () => {
  const manifest = read("src-tauri/windows-manifest.xml");
  assert.ok(manifest.includes('level="asInvoker"'));
  assert.ok(manifest.includes('uiAccess="false"'));
  assert.ok(!manifest.includes("requireAdministrator"));
  assert.ok(!manifest.includes("highestAvailable"));
});

test("updater stays on the minisign public key and never uses the asset protocol", () => {
  const config = readJson("src-tauri/tauri.conf.json");
  const pubkey = config.plugins.updater.pubkey;
  assert.ok(typeof pubkey === "string" && pubkey.length > 60);
  const decoded = Buffer.from(pubkey, "base64").toString("utf8");
  assert.ok(decoded.includes("minisign public key"));
  for (const endpoint of config.plugins.updater.endpoints) {
    assert.ok(endpoint.startsWith("https://"), endpoint);
  }
});

test("anti-cheat denylist is present in the Rust spawn guard", () => {
  const source = read("src-tauri/src/process_manager.rs");
  for (const protectedTitle of [
    "valorant-win64-shipping.exe",
    "easyanticheat.exe",
    "beservice.exe",
    "faceitclient.exe",
    "cod.exe",
  ]) {
    assert.ok(source.includes(protectedTitle), `missing ${protectedTitle}`);
  }
  assert.ok(source.includes("detect_live_anti_cheat_session"));
  assert.ok(source.includes("is_anti_cheat_protected_executable(&safe_exec_name)"));
});

test("runner integrity verification fails closed when the digest is absent", () => {
  const source = read("src-tauri/src/process_manager.rs");
  assert.ok(source.includes("expected.len() != 64"));
  assert.ok(source.includes("integrity cannot be proven"));
  assert.ok(source.includes("constant_time_eq(&actual, expected)"));
});

test("release pipeline never publishes an unsigned platform entry", () => {
  const generator = read("scripts/generate-latest-manifest.mjs");
  assert.ok(generator.includes("validateMinisignSignature"));
  assert.ok(generator.includes("Missing required signature file"));
  assert.ok(!generator.includes('signature: ""'));

  const updaterRoute = read("cloudflare-web/functions/releases/[[path]].js");
  assert.ok(!updaterRoute.includes('signature: ""'));
});

test("desktop app performs no token, memory, or elevation operations", () => {
  const rustSources = [
    "src-tauri/src/lib.rs",
    "src-tauri/src/process_manager.rs",
    "src-tauri/src/discord_ipc.rs",
    "src-tauri/src/discord_clients.rs",
    "src-tauri/src/local_store.rs",
    "src-tauri/src/active_quests.rs",
    "src-tauri/src/detectable_games.rs",
    "src-tauri/src/catalog_index.rs",
    "src-tauri/src/extension.rs",
  ]
    .map(read)
    .join("\n");
  for (const forbidden of [
    "OpenProcess",
    "ReadProcessMemory",
    "WriteProcessMemory",
    "VirtualAllocEx",
    "CreateRemoteThread",
    "SetWindowsHookEx",
    "ShellExecuteW",
    "runas",
  ]) {
    assert.ok(!rustSources.includes(forbidden), `desktop core must not call ${forbidden}`);
  }
  // Discord token paths are never read.
  assert.ok(!rustSources.includes("leveldb"));
  assert.ok(!rustSources.includes("Local Storage/leveldb"));
});

test("no non-test panic helpers in production Rust", () => {
  const productionFiles = [
    "src-tauri/src/lib.rs",
    "src-tauri/src/process_manager.rs",
    "src-tauri/src/discord_ipc.rs",
    "src-tauri/src/discord_clients.rs",
    "src-tauri/src/local_store.rs",
    "src-tauri/src/active_quests.rs",
    "src-tauri/src/detectable_games.rs",
    "src-tauri/src/catalog_index.rs",
    "src-tauri/src/extension.rs",
    "src-tauri/src/video_bridge.rs",
    "src-tauri/src/device_identity.rs",
    "runners/windows/src/main.rs",
    "runners/windows/src/win_main.rs",
    "runners/macos/src/main.rs",
    "runners/linux/src/main.rs",
  ];
  for (const relative of productionFiles) {
    const source = read(relative);
    const testStart = source.indexOf("#[cfg(test)]");
    const production = testStart === -1 ? source : source.slice(0, testStart);
    assert.ok(!/\.unwrap\(\)/.test(production), `${relative} contains .unwrap() in production code`);
    assert.ok(!/\.expect\(/.test(production), `${relative} contains .expect() in production code`);
  }
});

test("minisign verifier accepts a known-good signature and rejects tampering", () => {
  // Test vector from the minisign-verify crate (legacy "Ed" algorithm over the literal "test").
  const publicKey = decodeUpdaterPublicKey(
    "RWQf6LRCGA9i53mlYecO4IzT51TGPpvWucNSCh1CBM0QTaLn73Y7GFO3"
  );
  const signature = [
    "untrusted comment: signature from minisign secret key",
    "RWQf6LRCGA9i59SLOFxz6NxvASXDJeRtuZykwQepbDEGt87ig1BNpWaVWuNrm73YiIiJbq71Wi+dP9eKL8OC351vwIasSSbXxwA=",
    "trusted comment: timestamp:1555779966\tfile:test",
    "QtKMXWyYcwdpZAlPF7tE2ENJkRd1ujvKjlj1m9RtHTBnZPa5WKU5uWRs5GoP5M/VqE81QFuMKI5k/SfNQUaOAA==",
  ].join("\n");

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lq-minisign-"));
  const payload = path.join(dir, "payload.bin");
  try {
    fs.writeFileSync(payload, "test");
    const good = verifyMinisignSignatureText(payload, signature, publicKey);
    assert.equal(good.ok, true, good.error);

    fs.writeFileSync(payload, "Test");
    const tampered = verifyMinisignSignatureText(payload, signature, publicKey);
    assert.equal(tampered.ok, false, "a modified payload must not verify");

    fs.writeFileSync(payload, "test");
    const tamperedComment = signature.replace("timestamp:1555779966", "timestamp:1555779967");
    assert.equal(
      verifyMinisignSignatureText(payload, tamperedComment, publicKey).ok,
      false,
      "a modified trusted comment must not verify"
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("staged release signatures cover their payloads", () => {
  const releases = path.join(root, "cloudflare-web/sites/main/releases");
  const payload = path.join(releases, "LunarQuest_1.9.1_amd64.deb");
  const signature = `${payload}.sig`;
  if (!fs.existsSync(payload) || !fs.existsSync(signature)) {
    return; // Release binaries are not present in every checkout.
  }
  assert.equal(verifyMinisignPayload(payload, signature).ok, true);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lq-minisign-artifact-"));
  try {
    const copy = path.join(dir, "tampered.deb");
    fs.copyFileSync(payload, copy);
    fs.appendFileSync(copy, Buffer.from([0x00]));
    assert.equal(verifyMinisignPayload(copy, signature).ok, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("release checksum manifest rejects traversal and stale hashes", async () => {
  const { writeReleaseSums, verifyReleaseSums } = await import("./release-sums.mjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lq-release-sums-"));
  try {
    fs.writeFileSync(path.join(dir, "LunarQuest_1.0.0_amd64.deb"), "payload");
    const lines = writeReleaseSums(dir);
    assert.equal(lines.length, 1);
    assert.deepEqual(verifyReleaseSums(dir), []);

    fs.writeFileSync(path.join(dir, "LunarQuest_1.0.0_amd64.deb"), "tampered");
    assert.ok(verifyReleaseSums(dir).some((failure) => failure.includes("hash mismatch")));

    fs.writeFileSync(path.join(dir, "SHA256SUMS.txt"), `${"a".repeat(64)}  ../../etc/passwd\n`);
    assert.ok(verifyReleaseSums(dir).some((failure) => failure.includes("unsafe path")));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("cloud worker sources use parameterised D1 binds and no wildcard CORS fallback", () => {
  const route = read("cloudflare-web/functions/api/[[route]].js");
  assert.ok(!route.includes('"Access-Control-Allow-Origin": "*"'));
  assert.ok(route.includes("getAllowedOrigin(origin)"));

  const dataLayers = [
    "cloudflare-web/functions/lib/public-api.js",
    "cloudflare-web/functions/lib/v2-api.js",
    "cloudflare-web/functions/lib/admin-api.js",
    "cloudflare-web/functions/lib/ingestion.js",
  ]
    .map(read)
    .join("\n");
  assert.ok(dataLayers.includes(".bind("));

  const suite = read("cloudflare-web/functions/lib/admin-api.js");
  assert.ok(!suite.includes('"Access-Control-Allow-Origin": "*"'));
  assert.ok(suite.includes("MEMBER_SORTS["));
});

test("release tooling remaps personal build paths", () => {
  const cargo = read(".cargo/config.toml");
  assert.ok(cargo.includes("--remap-path-prefix=/Users="));
  assert.ok(cargo.includes("--remap-path-prefix=/home="));
  assert.ok(cargo.includes("--remap-path-prefix=C:/Users"));
  assert.ok(read("scripts/remap-paths.mjs").includes("releaseRustFlags"));
  assert.ok(read("scripts/build-runners.mjs").includes("releaseEnv"));
  assert.ok(read("scripts/build-linux-remote.mjs").includes("--remap-path-prefix"));
});

test("third-party notices record zero strong copyleft", () => {
  const notices = read("THIRD_PARTY_NOTICES.txt");
  if (!notices) return;
  assert.ok(notices.includes("THIRD-PARTY NOTICES"));
  for (const token of ["GPL-3.0", "AGPL-3.0", "SSPL-1.0", "LGPL-3.0"]) {
    assert.ok(!notices.includes(`\n${token}\n`), `strong copyleft licence ${token} present`);
  }
});

test("public copy avoids provocative terminology", () => {
  const files = [
    "README.md",
    "CHANGELOG.md",
    "src/landing/content.ts",
    "src/landing/components/features/DirectIpcView.tsx",
    "src/landing/components/features/VideoShieldView.tsx",
    "src/components/VideoQuestHub.tsx",
    "src/components/LarpStudio.tsx",
    "lunarquest-extension/manifest.json",
    "lunarquest-extension/bridge.js",
  ];
  const risky = /(?<!anti-)(?<!anti_)\b(bypass|bypasses|bypassed|spoof|spoofed|spoofing|fake|faked|cheat|cheats|exploit|exploits|unskippable)\b/i;
  for (const relative of files) {
    const text = read(relative);
    const match = text.match(risky);
    assert.equal(match, null, `${relative} contains "${match?.[0]}"`);
  }
});

test("onboarding policy version is static and shared by UI and Rust", () => {
  const ts = read("src/data/policy.ts");
  const rust = read("src-tauri/src/local_store.rs");
  const tsVersion = ts.match(/ONBOARDING_POLICY_VERSION\s*=\s*"([^"]+)"/)?.[1];
  const rustVersion = rust.match(/ONBOARDING_POLICY_VERSION: &str = "([^"]+)"/)?.[1];
  assert.ok(tsVersion, "UI policy version missing");
  assert.equal(tsVersion, rustVersion);
  const onboarding = read("src/components/OnboardingModal.tsx");
  assert.ok(onboarding.includes("agreePrivacy"));
  assert.ok(onboarding.includes("agreeAge"));
  assert.ok(onboarding.includes("lunarquest_policy_version"));
});

test("retired identity and leaderboard surfaces are absent from the desktop client", () => {
  const telemetry = read("src/lib/telemetry.ts");
  assert.ok(!/getMachineUsername|setMachineUsername|isLeaderboardOptedIn|checkUsernameAvailability/.test(telemetry));
  assert.ok(!telemetry.includes("/api/username/"));
  assert.ok(!telemetry.includes("/api/public/leaderboard"));
  const appTsx = read("src/App.tsx");
  assert.ok(!appTsx.includes('"leaderboard"'), "Leaderboard view must be removed");
  assert.ok(!appTsx.includes("LeaderboardHub"), "Leaderboard chunk must be removed");
  const views = read("src/app/views.ts");
  assert.ok(!views.includes('id: "leaderboard"'));
  const onboarding = read("src/components/OnboardingModal.tsx");
  assert.ok(!onboarding.includes("Machine Handle"), "Onboarding handle step must be removed");
  assert.ok(!onboarding.includes("optInLeaderboard"), "Onboarding leaderboard opt-in must be removed");
});

test("desktop webview keeps the rejection shield and drops retired deep-link authority", () => {
  const mainTsx = read("src/main.tsx");
  assert.ok(mainTsx.includes("unhandledrejection"), "Window must intercept unhandledrejection");
  assert.ok(mainTsx.includes("event.preventDefault()"), "Unhandled rejections must be intercepted cleanly");

  const tauriConf = JSON.parse(read("src-tauri/tauri.conf.json"));
  assert.equal(tauriConf.plugins?.["deep-link"], undefined, "Deep-link plugin must be removed");
  assert.ok(!read("src-tauri/capabilities/default.json").includes("deep-link:default"));
  const libRs = read("src-tauri/src/lib.rs");
  assert.ok(!libRs.includes("parse_and_validate_auth_claim"), "Auth claim parser must be removed");
  assert.ok(!libRs.includes("rebind_identity_vault"), "Identity rebind command must be removed");
  assert.ok(!libRs.includes("PENDING_CLAIM_CODE"), "Claim code state must be removed");
});

/* ------------------------------------------------------------------ */
/* Clean-room / false-positive hygiene gate                            */
/* ------------------------------------------------------------------ */

test("no legacy repository identifiers or AV-triggering wording remain", () => {
  // Build the needles at runtime so this test file cannot match itself.
  const needles = [
    ["quest", "completer"].join("-"),
    ["fake", "game"].join("-"),
    ["fake", "game"].join("_"),
    ["mark", "terence"].join(""),
    ["spoof"],
    ["by", "pass"].join(""),
  ];
  const sources = [
    ...walk("src"),
    ...walk("src-tauri/src"),
    ...walk("runners/macos/src"),
    ...walk("runners/windows/src"),
    ...walk("runners/linux/src"),
    ...walk("cloudflare-web/functions"),
  ].filter((file) => /\.(rs|ts|tsx|js|mjs)$/.test(file) && !file.includes("/tests/"));

  assert.ok(sources.length > 100, "hygiene scan must cover the full compiled source tree");
  for (const file of sources) {
    const lower = read(file).toLowerCase();
    for (const needle of needles) {
      assert.ok(!lower.includes(needle), `${file} contains the removed identifier "${needle}"`);
    }
  }
});

test("Windows runner embeds PE VERSIONINFO and an asInvoker manifest", () => {
  const build = read("runners/windows/build.rs");
  for (const field of [
    "FileDescription",
    "CompanyName",
    "LegalCopyright",
    "OriginalFilename",
    "ProductName",
    "ProductVersion",
    "FileVersion",
  ]) {
    assert.ok(build.includes(field), `runners/windows/build.rs must set ${field}`);
  }
  assert.ok(build.includes("tauri_winres") || build.includes("tauri-winres"), "native MSVC builds must use the PE resource compiler");
  assert.ok(build.includes("VERSIONINFO"), "the GNU cross path must generate a VERSIONINFO block");
  assert.ok(build.includes("set_manifest_file"), "the manifest must be embedded with the resource");

  const manifest = read("runners/windows/runner-manifest.xml");
  assert.ok(manifest.includes('level="asInvoker"'), "runner must run asInvoker");
  assert.ok(!manifest.includes("requireAdministrator"), "runner must never request elevation");
  assert.ok(!manifest.includes("uiAccess=\"true\""), "runner must never request uiAccess");

  // The desktop binary gets its VERSIONINFO from tauri-build using these fields.
  const tauri = readJson("src-tauri/tauri.conf.json");
  assert.equal(tauri.bundle.publisher, "The Lunar Org");
  assert.ok(tauri.bundle.shortDescription);
  assert.ok(tauri.bundle.longDescription);
  assert.ok(tauri.bundle.copyright);
  assert.ok(tauri.version);
  assert.ok(tauri.productName);

  // MSI metadata must be explicit and stable across upgrades.
  const win = readJson("src-tauri/tauri.windows.conf.json");
  assert.ok(win.bundle.targets.includes("nsis"), "NSIS target must remain available");
  assert.ok(win.bundle.targets.includes("msi"), "WiX MSI target must be built");
  assert.match(win.bundle.windows.wix.upgradeCode, /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/);
  assert.equal(win.bundle.windows.wix.language, "en-US");

  // Optional Authenticode hook: env-driven, no secret in the repository.
  const signing = read("src-tauri/tauri.signing.conf.json");
  assert.ok(signing.includes("signCommand"));
  assert.ok(signing.includes("scripts/sign-windows.ps1"));
  const signer = read("scripts/sign-windows.ps1");
  assert.ok(signer.includes("LQ_SIGN_THUMBPRINT"));
  assert.ok(signer.includes("LQ_TRUSTED_SIGNING_ENDPOINT"));
  assert.ok(signer.includes("signtool"));
  assert.ok(!/BEGIN (RSA |EC )?PRIVATE KEY/.test(signer), "no private key material may be committed");

  // tauri-build omits OriginalFilename. Both Windows build paths must patch it before packaging.
  const patch = read("scripts/patch-windows-metadata.ps1");
  assert.ok(patch.includes("--set-version-string \"OriginalFilename\""));
  assert.match(patch, /[0-9a-f]{64}/, "rcedit must be pinned by SHA-256");
  assert.ok(read("scripts/build-windows-remote.mjs").includes("patch-windows-metadata.ps1"));
  assert.ok(read("scripts/build-windows-remote.mjs").includes("tauri build --no-bundle"));
  assert.ok(read("scripts/build-windows-remote.mjs").includes("tauri bundle"));
  assert.ok(read("scripts/build-linux-remote.mjs").includes("patch-windows-metadata.ps1"));
  assert.ok(read("scripts/build-linux-remote.mjs").includes("tauri bundle"));
  assert.ok(read("src-tauri/tauri.unsigned.conf.json").includes("createUpdaterArtifacts"));
  assert.ok(read("scripts/build-windows-remote.mjs").includes("tauri.unsigned.conf.json"));
});

test("Windows production code never spawns shell utilities or uses packers", () => {
  const productionFiles = [
    "src-tauri/src/process_manager.rs",
    "src-tauri/src/lib.rs",
    "runners/windows/src/main.rs",
    "runners/windows/src/win_main.rs",
  ];
  // Strip the trailing #[cfg(test)] module so denylist fixtures cannot mask production strings.
  const productionOnly = (source) => source.replace(/#\[cfg\(test\)\][\s\S]*$/, "");
  for (const file of productionFiles) {
    const source = productionOnly(read(file));
    const lower = source.toLowerCase();
    for (const forbidden of ["taskkill", "cmd.exe", "powershell", "upx"]) {
      assert.ok(!lower.includes(forbidden), `${file} production code must not reference ${forbidden}`);
    }
    assert.ok(
      !/Command::new\(\s*(?:[^)]*?)(?:"|')(?:cmd|powershell)/i.test(source),
      `${file} must not spawn cmd or powershell`
    );
  }

  // The kill path is the owned job object, not an external utility or a PID reopen.
  assert.ok(read("src-tauri/src/process_manager.rs").includes("TerminateJobObject"));

  const scripts = walk("scripts")
    .filter((file) => /\.(mjs|js|ps1|sh)$/.test(file))
    .filter((file) => !file.startsWith("scripts/test-"))
    .map(read)
    .join("\n");
  assert.ok(!/\bupx\b/i.test(scripts), "no release script may invoke UPX");
  assert.ok(!/\bupx\b/i.test(read("package.json")), "no package script may invoke UPX");
});

test("runner overlay stays offline, opt-in, and degrades safely", () => {
  const runner = read("runners/windows/src/win_main.rs");
  const overlay = read("runners/windows/src/overlay.rs");
  for (const mode of ["minimal", "themed", "animated", "card", "auto"]) {
    assert.ok(runner.includes(`"${mode}"`), `runner must support the ${mode} overlay mode`);
  }
  assert.ok(runner.includes("RUNNER_OVERLAY_STYLE"));
  assert.ok(runner.includes("RUNNER_OVERLAY_ART"));
  assert.ok(runner.includes("UpdateLayeredWindow"));
  assert.ok(overlay.includes("GdiplusStartup"));
  assert.ok(!runner.includes("reqwest"), "the runner must never open a network client");
  assert.ok(!overlay.includes("reqwest"), "the renderer must never open a network client");

  const art = read("src-tauri/src/runner_art.rs");
  assert.ok(art.includes("MAX_ART_BYTES"));
  assert.ok(art.includes("validate_https_url"));
  assert.ok(art.includes("sniff"));
  const store = read("src-tauri/src/local_store.rs");
  assert.ok(store.includes("runner_overlay"));
});

test("no invasive Win32 memory or injection imports anywhere", () => {
  const files = [...walk("src-tauri/src"), ...walk("runners/windows/src")].filter((file) =>
    file.endsWith(".rs")
  );
  assert.ok(files.length >= 10, "scan must cover the complete Rust surface");
  for (const file of files) {
    const source = read(file);
    for (const forbidden of [
      "VirtualAllocEx",
      "WriteProcessMemory",
      "ReadProcessMemory",
      "CreateRemoteThread",
      "SetWindowsHookEx",
      "NtUnmapViewOfSection",
      "OpenProcess",
    ]) {
      assert.ok(!source.includes(forbidden), `${file} must not import or call ${forbidden}`);
    }
  }
});

test("installer downloads carry explicit media types and a local verifier", () => {
  const media = read("cloudflare-web/functions/lib/release-media.js");
  for (const type of [
    "application/x-msi",
    "application/vnd.microsoft.portable-executable",
    "application/x-apple-diskimage",
    "application/vnd.debian.binary-package",
    "application/x-rpm",
  ]) {
    assert.ok(media.includes(type), `release media map is missing ${type}`);
  }
  assert.ok(media.includes("Content-Disposition"));
  assert.ok(media.includes("nosniff"));
  assert.ok(media.includes("Content-Length") || media.includes("new Headers"));

  assert.ok(read("cloudflare-web/functions/releases/[[path]].js").includes("withInstallerHeaders"));
  assert.ok(read("cloudflare-web/functions/downloads/[[path]].js").includes("withInstallerHeaders"));

  const page = read("cloudflare-web/sites/main/downloads/index.html");
  assert.ok(page.includes('id="verify-file"'), "downloads page must offer a local verifier");
  assert.ok(page.includes("Web Crypto"), "the verifier must state that hashing is local");
  assert.ok(read("cloudflare-web/sites/main/downloads/downloads.js").includes("crypto.subtle.digest"));
});

/* ------------------------------------------------------------------ */
/* Full-spectrum hardening gates                                      */
/* ------------------------------------------------------------------ */

test("CSP forbids data:/blob: scripts and keeps every WebView switch hardened", () => {
  const config = readJson("src-tauri/tauri.conf.json");
  const security = config.app.security;

  for (const csp of [security.csp, security.devCsp]) {
    const directives = Object.fromEntries(
      csp
        .split(";")
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
          const [name, ...values] = part.split(/\s+/);
          return [name, values];
        })
    );
    const scriptSrc = directives["script-src"] || [];
    assert.ok(scriptSrc.includes("'self'"), "script-src must allow the bundled bundle only");
    assert.ok(!scriptSrc.includes("'unsafe-eval'"), "script-src must never allow eval");
    assert.ok(!scriptSrc.includes("'unsafe-inline'"), "script-src must never allow inline scripts");
    assert.ok(
      !scriptSrc.some((value) => value.startsWith("data:") || value.startsWith("blob:")),
      "script-src must never allow data:/blob: (CVE-2026-95626)"
    );
    assert.deepEqual(directives["object-src"], ["'none'"]);
    assert.deepEqual(directives["base-uri"], ["'none'"]);
    assert.deepEqual(directives["frame-ancestors"], ["'none'"]);
    assert.deepEqual(directives["form-action"], ["'none'"]);
  }

  assert.equal(config.app.withGlobalTauri, false);
  assert.equal(security.freezePrototype, true);
  assert.equal(security.dangerousDisableAssetCspModification, false);
  assert.equal(security.assetProtocol.enable, false);
  assert.deepEqual(security.assetProtocol.scope, []);
  assert.deepEqual(security.capabilities, ["default"]);

  const headers = security.headers;
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  assert.equal(headers["Cross-Origin-Opener-Policy"], "same-origin");
  assert.match(headers["Permissions-Policy"], /camera=\(\)/);

  // Tauri's static header map cannot express Referrer-Policy/X-Frame-Options, so the window is
  // created programmatically with a response hook that injects them on every asset response.
  assert.equal(config.app.windows[0].create, false);
  const lib = read("src-tauri/src/lib.rs");
  assert.ok(lib.includes("WebviewWindowBuilder::from_config"));
  assert.ok(lib.includes('"Referrer-Policy"'));
  assert.ok(lib.includes('"no-referrer"'));
  assert.ok(lib.includes('"X-Frame-Options"'));

  // DevTools must never be compiled into a release profile.
  const cargo = read("src-tauri/Cargo.toml");
  assert.ok(!/^\s*tauri\s*=.*\bdevtools\b/m.test(cargo), "the tauri crate must not enable the devtools feature");
});

test("the only window capability is minimal and never grants broad opener/filesystem authority", () => {
  const capability = readJson("src-tauri/capabilities/default.json");
  assert.deepEqual(capability.windows, ["main"]);
  const identifiers = capability.permissions.map((entry) =>
    typeof entry === "string" ? entry : entry.identifier
  );

  for (const forbidden of [
    "opener:default",
    "opener:allow-open-path",
    "opener:allow-default-urls",
    "fs:default",
    "shell:default",
    "shell:allow-execute",
    "deep-link:default",
    "process:default",
  ]) {
    assert.ok(!identifiers.includes(forbidden), `capability must not grant ${forbidden}`);
  }

  const openUrl = capability.permissions.find(
    (entry) => entry && entry.identifier === "opener:allow-open-url"
  );
  assert.ok(openUrl, "opener:allow-open-url must be present for the download links");
  assert.ok(openUrl.allow.length > 0);
  for (const entry of openUrl.allow) {
    assert.match(entry.url, /^https:\/\//, "only https URLs may be opened");
    assert.notEqual(entry.url, "https://*", "the opener scope must name explicit hosts");
  }

  const reveal = capability.permissions.find(
    (entry) => entry && entry.identifier === "opener:allow-reveal-item-in-dir"
  );
  assert.ok(reveal, "reveal-item-in-dir must be scoped to the extension export directory");
  assert.ok(reveal.allow.every((entry) => entry.path.startsWith("$DOWNLOAD/")));
});

test("no private keys, bot tokens, or cloud credentials are tracked in the repository", () => {
  const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
  const needles = [
    new RegExp(["-----BEGIN", "PRIVATE KEY-----"].join(" ")),
    /\bgh[pousr]_[A-Za-z0-9]{36}\b/,
    /\bAKIA[0-9A-Z]{16}\b/,
    /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/,
    /\bsk_live_[A-Za-z0-9]{20,}\b/,
    /\b[MNO][A-Za-z\d_-]{23,25}\.[A-Za-z\d_-]{6}\.[A-Za-z\d_-]{27,}\b/,
  ];

  const offenders = [];
  for (const relative of files) {
    const absolute = path.join(root, relative);
    let stat;
    try {
      stat = fs.statSync(absolute);
    } catch {
      continue;
    }
    if (!stat.isFile() || stat.size > 2_000_000) continue;
    const buffer = fs.readFileSync(absolute);
    if (buffer.includes(0)) continue; // binary asset
    const text = buffer.toString("utf8");
    for (const needle of needles) {
      if (needle.test(text)) offenders.push(`${relative} matched ${needle}`);
    }
  }
  assert.deepEqual(offenders, [], `tracked secrets found:\n${offenders.join("\n")}`);
});

test("D1 hot paths have composite indexes and public reads are bounded", () => {
  const schema = read("cloudflare-web/schema.sql");
  const migrations = walk("cloudflare-web/migrations")
    .filter((file) => file.endsWith(".sql"))
    .map(read)
    .join("\n");
  const ddl = `${schema}\n${migrations}`;

  for (const [index, table] of [
    ["idx_members_client_version", "members(client_version)"],
    ["idx_support_release_status", "support_requests(release_channel, status)"],
    ["idx_support_device_hash", "support_requests(device_hash)"],
    ["idx_catalog_live_name", "catalog_campaigns(is_live, name)"],
  ]) {
    assert.ok(ddl.includes(index), `missing index ${index}`);
    assert.ok(ddl.includes(table), `missing column coverage for ${table}`);
  }

  const publicApi = read("cloudflare-web/functions/lib/public-api.js");
  assert.ok(!/SELECT\s+\*/i.test(publicApi), "public API must select explicit columns");
  assert.ok(publicApi.includes("FROM catalog_campaigns WHERE is_live = 1 ORDER BY name LIMIT 500"));

  // Every `.all()` on a public route must carry a hard row cap in the statement just before it.
  const chunks = publicApi.split(".all()");
  for (const chunk of chunks.slice(0, -1)) {
    const tail = chunk.slice(-1200);
    assert.match(tail, /\bLIMIT\s+\d+/i, "unbounded public SELECT ending in .all()");
  }
});

test("global R2 circuit breakers and independent admin switches exist", () => {
  const media = read("cloudflare-web/functions/lib/support-media.js");
  assert.ok(media.includes("GLOBAL_ATTACHMENT_BYTES_PER_DAY = 250_000_000"));
  assert.ok(media.includes("GLOBAL_ATTACHMENT_UPLOADS_PER_DAY = 200"));
  assert.ok(media.includes("ATTACHMENT_UPLOAD_LIMIT_PER_HOUR = 5"));

  const api = read("cloudflare-web/functions/lib/public-api.js");
  assert.ok(api.includes('"global"'));
  assert.ok(api.includes("support_media_uploads"));
  assert.ok(api.includes("support_media_bytes"));
  assert.ok(api.includes("disableSupportUploads"));

  const state = read("cloudflare-web/functions/lib/state.js");
  for (const key of [
    "pause_telemetry_ingestion",
    "pause_support_submissions",
    "disable_support_uploads",
  ]) {
    assert.ok(state.includes(key), `missing kill-switch ${key}`);
  }

  const admin = read("cloudflare-web/functions/lib/admin-api.js");
  const adminAuth = read("cloudflare-web/functions/lib/admin-auth.js");
  assert.ok(adminAuth.includes("admin/sessions/revoke-all"));
  assert.ok(admin.includes("admin/release/halt"));
  assert.ok(admin.includes('setState(db, "disable_support_uploads"'));
});

test("release pipeline refuses dirty trees, drifted lockfiles, and unsigned manifests", () => {
  const pipeline = read("scripts/release-pipeline.mjs");
  assert.ok(pipeline.includes("assertLockfilesFresh"));
  assert.ok(pipeline.includes('"--frozen-lockfile"'));
  assert.ok(pipeline.includes('["metadata", "--locked", "--format-version", "1"]'));
  assert.ok(pipeline.includes("gitDirty"));
  assert.ok(pipeline.includes("verifyMinisignSignatureText"));
  assert.ok(pipeline.includes("Refusing to promote"));
  assert.ok(pipeline.includes("signature does not cover"));
});

test("every GitHub Action is pinned to a 40-character commit SHA", () => {
  const workflows = walk(".github/workflows").filter((file) => /\.ya?ml$/.test(file));
  assert.ok(workflows.length >= 3);
  for (const file of workflows) {
    for (const line of read(file).split("\n")) {
      const match = line.match(/^\s*(?:-\s*)?uses:\s*(\S+)/);
      if (!match) continue;
      const reference = match[1];
      const at = reference.lastIndexOf("@");
      assert.ok(at > 0, `${file}: malformed action reference ${reference}`);
      const pinned = reference.slice(at + 1);
      assert.match(pinned, /^[0-9a-f]{40}$/, `${file}: ${reference} is not pinned to a commit SHA`);
    }
  }
});

test("IPC commands cap untrusted inputs before hashing or allocation", () => {
  const identity = read("src-tauri/src/device_identity.rs");
  assert.ok(identity.includes("MAX_SIGNED_BODY_BYTES"));
  assert.ok(identity.includes("request body exceeds the signing limit"));

  const lib = read("src-tauri/src/lib.rs");
  assert.ok(/fn is_anti_cheat_protected\([^)]*\)/.test(lib));
  assert.ok(lib.includes("sanitize_arg(&exec_name, 260)"));
  assert.ok(lib.includes("if nonce.len() > MAX_TEXT_FIELD"));
  assert.ok(lib.includes("MAX_ACTIVITY_PAYLOAD_BYTES"));
  assert.ok(lib.includes("activity payload exceeds the size limit"));
  assert.ok(lib.includes("sanitize_arg(&completion_key, MAX_TEXT_FIELD)"));
  assert.ok(lib.includes("/api/support/challenge"));
  assert.ok(lib.includes('network_payload["pow"]'));
  assert.ok(lib.includes("mod adversarial_tests"));
});

test("updater manifest is no-store, per-IP rate-limited, and never wildcard-CORS", () => {
  const route = read("cloudflare-web/functions/releases/[[path]].js");
  assert.ok(route.includes("manifestRateLimited"));
  assert.ok(route.includes('"Retry-After": "60"'));
  assert.ok(route.includes('"Cache-Control": "no-store, max-age=0, must-revalidate"'));
  assert.ok(route.includes('"Referrer-Policy": "no-referrer"'));
  assert.ok(route.includes("cf-connecting-ip"));
  assert.ok(!route.includes('"Access-Control-Allow-Origin": "*"'));
});

test("remote runtime config is schema-only and admin-guarded", () => {
  const backend = read("cloudflare-web/functions/lib/runtime-config.js");
  assert.ok(backend.includes("MAX_RUNTIME_CONFIG_BYTES"));
  assert.ok(backend.includes("SAFE_HREF"));
  assert.ok(backend.includes("catalogOverride"));
  assert.ok(!/innerHTML|dangerouslySetInnerHTML/.test(backend));

  const client = read("src/lib/runtimeConfig.ts");
  assert.ok(client.includes("normalizeRuntimeConfig"));
  assert.ok(client.includes("applyRuntimeOverrides"));
  assert.ok(!/dangerouslySetInnerHTML|eval\(/.test(client));

  const admin = read("cloudflare-web/functions/lib/admin-api.js");
  assert.ok(admin.includes("admin/runtime-config"));
  assert.ok(admin.includes("runtime_config.update"));

  const route = read("cloudflare-web/functions/lib/v2-api.js");
  assert.ok(route.includes("v2/runtime-config"));
});

test("runner overlay themes are implemented on every desktop platform", () => {
  for (const runner of ["runners/macos/src/main.rs", "runners/linux/src/main.rs"]) {
    const source = read(runner);
    assert.ok(source.includes("RUNNER_OVERLAY_STYLE"), `${runner} must read the overlay style`);
    assert.ok(source.includes("OverlayStyle::Minimal"), `${runner} must implement minimal`);
    assert.ok(source.includes("OverlayStyle::Themed"), `${runner} must implement themed`);
    assert.ok(source.includes("OverlayStyle::Animated"), `${runner} must implement animated`);
    assert.ok(source.includes("OverlayStyle::Card"), `${runner} must implement card`);
  }
  const windows = read("runners/windows/src/win_main.rs");
  assert.ok(windows.includes("RUNNER_OVERLAY_STYLE"));
  assert.ok(windows.includes("Effective::Card"));
});

test("third-party Supabase mirror is removed from the request path", () => {
  assert.equal(fs.existsSync(path.join(root, "cloudflare-web/functions/api/supabase.js")), false);
  const publicApi = read("cloudflare-web/functions/lib/public-api.js");
  const router = read("cloudflare-web/functions/api/[[route]].js");
  assert.ok(!publicApi.includes("syncToSupabase"));
  assert.ok(!router.includes("supabase"));
  assert.ok(!publicApi.includes("supabase.co"));
});

test("every write path uses the centralized new-device admission gate", () => {
  const fortress = read("cloudflare-web/functions/lib/fortress.js");
  assert.ok(fortress.includes("export async function admitDevice"));
  assert.ok(fortress.includes("export async function registerDeviceKey"));
  assert.ok(fortress.includes("NEW_DEVICE_GLOBAL_DAILY_LIMIT"));
  assert.ok(fortress.includes("registerKey = true"));

  const v2 = read("cloudflare-web/functions/lib/v2-api.js");
  assert.ok(v2.includes("admitDevice(db"));
  assert.ok(v2.includes("registerDeviceKey(db"));
  assert.ok(v2.includes("registerKey: false"));

  const publicApi = read("cloudflare-web/functions/lib/public-api.js");
  assert.ok(publicApi.includes("admitDevice(db"));
  assert.ok(publicApi.includes("registerDeviceKey(db"));

  const ingestion = read("cloudflare-web/functions/lib/ingestion.js");
  assert.ok(ingestion.includes("DELETE FROM device_keys WHERE last_seen < ?"));
});

test("video bridge no longer exposes a tokenless extension handshake", () => {
  const bridge = read("src-tauri/src/video_bridge.rs");
  assert.ok(!bridge.includes("/handshake"));
  assert.ok(!bridge.includes("chrome-extension://"));
  assert.ok(!bridge.includes("Access-Control-Allow-Origin"));
  assert.ok(bridge.includes("constant_time_eq"));
});

test("outbound desktop fetches validate public HTTPS and disable redirects", () => {
  const guard = read("src-tauri/src/net_guard.rs");
  assert.ok(guard.includes("validate_https_url"));
  assert.ok(guard.includes("blocked_ip"));
  assert.ok(guard.includes("lookup_host"));
  assert.ok(guard.includes("redirect"));

  for (const relative of [
    "src-tauri/src/detectable_games.rs",
    "src-tauri/src/active_quests.rs",
    "src-tauri/src/runner_art.rs",
    "src-tauri/src/lib.rs",
  ]) {
    const source = read(relative);
    assert.ok(source.includes("net_guard"), `${relative} must use the outbound URL guard`);
    assert.ok(
      source.includes("redirect(reqwest::redirect::Policy::none())"),
      `${relative} must disable redirects`
    );
  }
});

test("updater API rate-limits and samples D1 metrics", () => {
  const update = read("cloudflare-web/functions/api/update.js");
  assert.ok(update.includes("updateRateLimited"));
  assert.ok(update.includes("cachedReleaseConfig"));
  assert.ok(update.includes('"Retry-After": "60"'));
  assert.ok(update.includes("crypto.getRandomValues"));
  assert.ok(update.includes("UPDATE_MAX_PER_WINDOW"));
});

test("support tickets and PoW rows have global daily caps", () => {
  const media = read("cloudflare-web/functions/lib/support-media.js");
  assert.ok(media.includes("GLOBAL_SUPPORT_TICKETS_PER_DAY"));
  assert.ok(media.includes("GLOBAL_SUPPORT_POW_PER_DAY"));
  const publicApi = read("cloudflare-web/functions/lib/public-api.js");
  assert.ok(publicApi.includes('"support_tickets"'));
  assert.ok(publicApi.includes('"support_pow"'));
});

test("compliance manifests are rejected when unsigned", () => {
  const client = read("src/lib/compliance.ts");
  assert.ok(client.includes("Compliance manifest is unsigned"));
  assert.ok(client.includes("manifest.signatureAlgorithm !== \"ECDSA-P256-SHA256\""));
  assert.ok(client.includes("await verifySignature(cached)"));
});

test("client-supplied runner PIDs must belong to an active sandbox runner", () => {
  const lib = read("src-tauri/src/lib.rs");
  assert.ok(lib.includes("fn validate_runner_pid"));
  assert.ok(lib.includes("runner_pid.map(validate_runner_pid)"));
  assert.ok(lib.includes("if let Some(pid) = sanitized.runner_pid"));
  assert.ok(lib.includes("runner_pid is not an active sandbox runner"));
});

test("erasure removes hardware challenge rows", () => {
  const ingestion = read("cloudflare-web/functions/lib/ingestion.js");
  assert.ok(ingestion.includes("DELETE FROM hwid_challenges WHERE member_id = ?"));
});

test("window.open fallbacks are removed from the desktop UI", () => {
  for (const relative of [
    "src/components/QuestCatalog.tsx",
    "src/components/OnboardingModal.tsx",
    "src/components/RuntimeNotice.tsx",
    "src/components/DiscordSupportModal.tsx",
  ]) {
    assert.ok(!read(relative).includes("window.open"), `${relative} still has a window.open fallback`);
  }
});

test("Discord DevTools mutation commands are not registered", () => {
  const lib = read("src-tauri/src/lib.rs");
  assert.ok(!lib.includes("enable_discord_devtools"));
  assert.ok(!lib.includes("check_discord_devtools"));
});

test("personal-data export redacts bearer secrets and writes private files", () => {
  const lib = read("src-tauri/src/lib.rs");
  assert.ok(lib.includes("fn redact_export_secrets"));
  assert.ok(lib.includes('"erasureToken"'));
  assert.ok(lib.includes('"deviceId"'));
  assert.ok(lib.includes("crate::secure_fs::write_private"));
  const secure = read("src-tauri/src/secure_fs.rs");
  assert.ok(secure.includes("O_NOFOLLOW"));
  assert.ok(secure.includes("0o600"));
  assert.ok(secure.includes("0o700"));
});

test("D1 migrations remain strictly ordered", () => {
  const files = walk("cloudflare-web/migrations")
    .filter((file) => file.endsWith(".sql"))
    .map((file) => path.basename(file));
  const prefixes = files.map((file) => Number(file.slice(0, 4)));
  assert.ok(prefixes.every((value) => Number.isInteger(value) && value > 0));
  const sorted = [...prefixes].sort((a, b) => a - b);
  assert.deepEqual(prefixes, sorted, "migration filenames must be numerically ordered");
  assert.equal(new Set(prefixes).size, prefixes.length, "migration prefixes must be unique");
  assert.ok(files.includes("0023_query_plan_indexes.sql"));
});

test("generated legal HTML is sanitized before dangerouslySetInnerHTML", () => {
  const generated = read("src/data/legalDocs.generated.ts");
  assert.ok(!/<script\b/i.test(generated));
  assert.ok(!/\son\w+\s*=/i.test(generated));
  assert.ok(!/javascript:|vbscript:|data:text\/html/i.test(generated));
  const builder = read("scripts/build-legal.mjs");
  assert.ok(builder.includes("sanitizeTrustedHtml"));
  assert.ok(builder.includes(".replace(/<script"));
});

test("Riot local API never disables TLS verification", () => {
  const lib = read("src-tauri/src/lib.rs");
  const forbidden = ["danger_accept", "invalid_certs"].join("_");
  assert.ok(!lib.includes(forbidden), "local Riot TLS verification must never be disabled");
  assert.ok(lib.includes("explicitly disabled credential-send path"));
  assert.ok(lib.includes("Riot local API TLS verification failed; sync is disabled until the client certificate is pinned"));
});

test("hardware fingerprint is keyed by the per-install secret", () => {
  const lib = read("src-tauri/src/lib.rs");
  assert.ok(lib.includes("lunarquest-hwid-v2"));
  assert.ok(lib.includes("device_identity::hwid_key"));
  const oldMarker = ["lunar_hwid", "challenge_salt"].join("_");
  assert.ok(!lib.includes(oldMarker), "the public hardware salt must be gone");
  assert.ok(read("src-tauri/src/device_identity.rs").includes("pub fn hwid_key"));
});
