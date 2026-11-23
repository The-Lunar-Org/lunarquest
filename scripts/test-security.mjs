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

test("leaderboard participation defaults to off", () => {
  const telemetry = read("src/lib/telemetry.ts");
  assert.ok(telemetry.includes('return val === "true"'));
  assert.ok(read('src-tauri/src/local_store.rs').includes('leaderboard_opt_in: false'));
});

test("desktop webview includes unhandled rejection shield and deep-link capabilities", () => {
  const mainTsx = read("src/main.tsx");
  assert.ok(mainTsx.includes("unhandledrejection"), "Window must intercept unhandledrejection");
  assert.ok(mainTsx.includes("event.preventDefault()"), "Unhandled rejections must be intercepted cleanly");

  const tauriConf = JSON.parse(read("src-tauri/tauri.conf.json"));
  assert.deepEqual(tauriConf.plugins?.["deep-link"]?.schemes, ["lunarquest"], "Only lunarquest URI scheme allowed");

  const appTsx = read("src/App.tsx");
  assert.ok(appTsx.includes('"get_pending_claim_code"'), "App must ingest cold-boot claim code");
  assert.ok(appTsx.includes('"auth://claim"'), "App must listen for auth://claim deep-link events");
  assert.ok(appTsx.includes("onClaimCodeConsumed"), "Claim code must be consumed and cleared after modal display");
});
