#!/usr/bin/env node
/**
 * Release pipeline + support-media regression suite.
 *
 * Static checks are deliberate: the failure modes here are wiring mistakes (a beta build
 * leaking into the stable feed, a gate that does not abort, an unauthenticated media route),
 * not algorithmic bugs. Pure-function behaviour is pinned in
 * `cloudflare-web/tests/security.test.mjs`.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { assertMacAppVersion, readMacAppVersion } from "./release-app-version.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

test("release pipeline exposes every stage and fails closed on the gate", () => {
  const source = read("scripts/release-pipeline.mjs");
  for (const stage of ["build", "test", "publish-beta", "promote-stable"]) {
    assert.ok(source.includes(`case "${stage}"`), `missing stage ${stage}`);
  }
  assert.ok(source.includes("report.pass"), "gate must read the pass flag");
  assert.ok(source.includes("Refusing to publish."), "publish must abort on a failed gate");
  assert.ok(source.includes("process.exit(1)"), "gate failure must exit non-zero");
  assert.ok(source.includes("stageArtifacts"), "report must enumerate artifacts");
  assert.ok(source.includes("SHA256SUMS.txt"), "report must verify staged checksums");
  assert.ok(source.includes("--remap-path-prefix") || source.includes("releaseRustFlags"), "build must scrub local paths");
});

test("release gate enforces the Linux glibc floor", () => {
  const source = read("scripts/release-pipeline.mjs");
  assert.ok(
    source.includes('add("linux glibc compatibility"'),
    "the gate must run the Linux glibc floor check"
  );
  const check = read("scripts/check-linux-glibc.mjs");
  assert.ok(check.includes('"2.35"'), "the glibc ceiling must default to Ubuntu 22.04 (2.35)");
  assert.ok(check.includes("GLIBC_"), "the check must inspect GLIBC symbol versions");
  assert.ok(check.includes("oldest supported base"), "the failure message must name the rebuild base");
});

test("remote builds are tarball-based and staged before signing", () => {
  const source = read("scripts/release-pipeline.mjs");
  assert.ok(source.includes('"scripts/build-linux-remote.mjs", "--windows"'), "one remote run must build Linux + Windows");
  assert.ok(source.includes("stageRemoteArtifacts"), "remote artifacts must be copied into release staging");
  assert.ok(source.includes("dist-release"), "remote artifacts are collected from dist-release");
  assert.ok(source.includes("archive git HEAD"), "dirty trees must be rejected for remote builds");
  assert.ok(source.includes("--allow-dirty"), "there must be an explicit rehearsal escape hatch");
});

test("promotion is monotonic and rollout steps are pinned", () => {
  const source = read("scripts/release-pipeline.mjs");
  assert.ok(source.includes("[10, 25, 50, 100]"), "rollout percentages must be 10/25/50/100");
  assert.ok(source.includes("semverGt(bare, current)"), "promotion must increase the version");
  assert.ok(source.includes("allow-downgrade"), "downgrades must require an explicit recovery flag");
  assert.ok(source.includes("stable_rollout_pct"), "promotion must set the stable rollout");
});

test("beta never leaks into the stable feed during a build", () => {
  const source = read("scripts/release-pipeline.mjs");
  assert.ok(source.includes("stableSnapshot"), "build must snapshot the published stable feed");
  assert.ok(source.includes("Restored the previously published stable feed"), "build must restore it");
  assert.ok(source.includes("pendingManifestFile"), "the new manifest must be parked, not published");
  assert.ok(source.includes("fs.writeFileSync(latestFile, restore)"), "the stable feed must be byte-restored");
});

test("R2 binding, D1 migrations, and channel config exist", () => {
  const wrangler = read("cloudflare-web/wrangler.toml");
  assert.ok(wrangler.includes('binding = "SUPPORT_MEDIA"'));
  assert.ok(wrangler.includes('bucket_name = "lunarquest-support-media"'));

  assert.ok(fs.existsSync(path.join(root, "cloudflare-web/migrations/0015_release_channels.sql")));
  assert.ok(fs.existsSync(path.join(root, "cloudflare-web/migrations/0016_support_attachments.sql")));

  const releaseMigration = read("cloudflare-web/migrations/0015_release_channels.sql");
  for (const key of ["beta_version", "beta_rollout_pct", "beta_gate_sha", "stable_rollout_pct"]) {
    assert.ok(releaseMigration.includes(key), `release migration missing ${key}`);
  }

  const mediaMigration = read("cloudflare-web/migrations/0016_support_attachments.sql");
  assert.ok(mediaMigration.includes("support_attachments"));
  assert.ok(mediaMigration.includes("diagnostics_json"));
  assert.ok(mediaMigration.includes("release_channel"));
});

test("attachment serving is authenticated, admin-host only, and hardened", () => {
  const admin = read("cloudflare-web/functions/lib/admin-api.js");
  assert.ok(admin.includes('path.startsWith("admin/support/attachments/")'));
  assert.ok(admin.includes("isSafeAttachmentId"));
  assert.ok(admin.includes('"X-Content-Type-Options": "nosniff"'));
  assert.ok(admin.includes('"Content-Security-Policy": "default-src \'none\'; sandbox"'));
  assert.ok(admin.includes('"Cache-Control": "private, max-age=300"'));
  assert.ok(admin.includes("purgeSupportMedia"));

  // The admin router enforces host isolation, an exact origin, a session, and CSRF on writes.
  const router = read("cloudflare-web/functions/api/[[route]].js");
  assert.ok(router.includes("isAdminHost(url.hostname, env)"));
  assert.ok(router.includes("origin && origin !== url.origin"));
  assert.ok(router.includes("readAdminCookie(request, \"session\")"));
  assert.ok(router.includes("isStrictSameOriginRequest(request, url)"));
});

test("reports accept bounded screenshots and sanitized diagnostics", () => {
  const publicApi = read("cloudflare-web/functions/lib/public-api.js");
  assert.ok(publicApi.includes("MAX_ATTACHMENTS_PER_TICKET"));
  assert.ok(publicApi.includes("sniffImageType(decoded.bytes)"));
  assert.ok(publicApi.includes("sanitizeDiagnostics(payload?.diagnostics)"));
  assert.ok(publicApi.includes("diagnostics_json"));
  assert.ok(publicApi.includes("support_attachments"));
  assert.ok(publicApi.includes("checkWeightedLimit"));
  assert.ok(publicApi.includes("env.SUPPORT_MEDIA"));
});

test("updater gate halts, buckets, and never cache-shares a partial rollout", () => {
  const updaterSource = read("cloudflare-web/functions/api/update.js");
  assert.ok(updaterSource.includes("rolloutBucket"));
  assert.ok(updaterSource.includes("x-lq-channel"));
  assert.ok(updaterSource.includes("x-lq-device"));
  assert.ok(updaterSource.includes("status: 204"));
  assert.ok(updaterSource.includes('"no-store, max-age=0"'));
  assert.ok(updaterSource.includes("X-LQ-Channel"));
});

test("desktop channel + screenshot surfaces stay monochrome and emoji-free", () => {
  const emoji = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1FA70}-\u{1FAFF}]/u;
  for (const relative of [
    "src/components/DiscordSupportModal.tsx",
    "src/components/shell/SettingsDialog.tsx",
    "src/components/UpdateModal.tsx",
    "cloudflare-web/apps/admin/src/sections/Support.tsx",
    "cloudflare-web/apps/admin/src/sections/Release.tsx",
  ]) {
    const source = read(relative);
    assert.ok(!emoji.test(source), `${relative} must contain zero emojis`);
  }

  const settings = read("src/components/shell/SettingsDialog.tsx");
  assert.ok(settings.includes("Release channel"));
  assert.ok(settings.includes("releaseChannel"));

  const updater = read("src/hooks/useUpdater.ts");
  assert.ok(updater.includes("X-LQ-Channel"));
  assert.ok(updater.includes("X-LQ-Device"));
  assert.ok(updater.includes("rolloutDeviceKey"));

  const modal = read("src/components/DiscordSupportModal.tsx");
  assert.ok(modal.includes("prepareScreenshot"));
  assert.ok(modal.includes("MAX_SCREENSHOTS"));
  assert.ok(modal.includes("attachDiagnostics"));
});

test("no sponsorship or ad-plane code remains", () => {
  const offenders = [
    "src/components/MutedQuestAdSlot.tsx",
    "src/components/ActiveQuestBar.tsx",
    "cloudflare-web/functions/lib/public-api.js",
    "cloudflare-web/apps/admin/src/sections/Overview.tsx",
    "cloudflare-web/apps/admin/src/sections/Release.tsx",
    "cloudflare-web/apps/admin/src/api/types.ts",
  ];
  for (const relative of offenders) {
    const full = path.join(root, relative);
    if (!fs.existsSync(full)) continue;
    const source = fs.readFileSync(full, "utf8");
    assert.ok(!/adsEnabled|adActivationUserThreshold|MutedQuestAdSlot|SPONSORED/i.test(source), `${relative} still contains ad-plane code`);
  }
});

test("updater is served by one rollout-gated endpoint", () => {
  const conf = JSON.parse(read("src-tauri/tauri.conf.json"));
  const endpoints = conf.plugins.updater.endpoints;
  assert.equal(endpoints.length, 1, "a direct manifest fallback bypasses rollout/channel controls");
  assert.ok(endpoints[0].includes("/api/update?platform="), "the updater must use the gated Worker endpoint");
  assert.ok(!endpoints.some((url) => url.endsWith("/latest.json")), "latest.json bypasses the gate");
});

test("build scripts keep one registered LunarQuest bundle", () => {
  const dmg = read("scripts/build-dmg.sh");
  assert.ok(!dmg.includes('cp -R "$APP_PATH" "dist-release/LunarQuest.app"'), "build-dmg must not copy an app into dist-release");
  const staging = read("scripts/sign-and-stage-release.mjs");
  assert.ok(staging.includes("unregisterLocalAppBundles"), "staging must unregister build copies from LaunchServices");
  assert.ok(
    staging.includes("unregisterDuplicateLunarQuestBundles"),
    "staging must scan all non-installed registrations, including mounted DMGs"
  );
  assert.ok(
    staging.includes("removeBuildCopies: true"),
    "staging must delete generated app bundles so Spotlight cannot re-register them"
  );

  const runner = read("src-tauri/src/lib.rs");
  assert.ok(runner.includes("protect_plain_app"), "the in-app pruner must keep /Applications/LunarQuest.app");
  assert.ok(runner.includes('name == "LunarQuest.app"'), "the in-app pruner must handle plain duplicate bundles");
});

test("macOS updater staging refuses a stale app bundle", () => {  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "lq-app-version-"));
  try {
    const app = path.join(temp, "LunarQuest.app");
    fs.mkdirSync(path.join(app, "Contents"), { recursive: true });
    fs.writeFileSync(
      path.join(app, "Contents", "Info.plist"),
      `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleShortVersionString</key><string>2.0.12</string>
</dict></plist>`
    );
    assert.equal(readMacAppVersion(app), "2.0.12");
    assert.throws(() => assertMacAppVersion(app, "2.1.1"), /Refusing to package/);
    assert.equal(assertMacAppVersion(app, "2.0.12"), "2.0.12");

    const staging = read("scripts/sign-and-stage-release.mjs");
    assert.ok(!staging.includes('"/Applications/LunarQuest.app"'), "staging must not read the installed app");
    assert.ok(staging.includes("assertMacAppVersion(appPath, version)"), "staging must verify the app version");
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("release scripts never embed private repository URLs or AI attribution", () => {  // Build the needles at runtime so this test file does not itself contain the forbidden text.
  const privateRepo = ["github.com", "The-Lunar-Org", "lunarquest"].join("/");
  for (const relative of ["scripts/release-pipeline.mjs", "scripts/test-release-pipeline.mjs"]) {
    const source = read(relative);
    assert.ok(!source.includes(privateRepo), `${relative} leaked a private repo URL`);
    assert.ok(!new RegExp(["Co", "Authored", "By"].join("-"), "i").test(source), `${relative} must not add AI attribution trailers`);
    assert.ok(!source.includes(["Generated", "with"].join(" ")), `${relative} must not add generated-by attribution`);
  }
});
