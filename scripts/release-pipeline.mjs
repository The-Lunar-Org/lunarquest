#!/usr/bin/env node
/**
 * LunarQuest release pipeline — Build → Test → Public Beta → Public Stable.
 *
 * One signed binary stream, two rollout channels. A beta build is the next plain-SemVer
 * patch (never `x.y.z-beta.N`, because the Tauri updater and check-version.mjs require
 * strict `x.y.z`); it is advertised through `/releases/beta/latest.json` while the stable
 * feed keeps serving the last promoted build. Promotion moves the exact same,
 * already-verified manifest into the stable feed.
 *
 * Stages
 *   build          clean-tree / version checks, path-scrubbed local + remote builds,
 *                  minisign signing, staged checksums, parked pending manifest
 *   test           fail-closed gate; writes release-gate-report.json and its SHA-256
 *   publish-beta   copies the gated manifest into the beta feed, records D1 config
 *   promote-stable signature + monotonic-version re-verification, staged rollout,
 *                  atomic stable feed write
 *
 * Usage
 *   node scripts/release-pipeline.mjs build          --channel=beta --version=1.9.13-beta.1
 *   node scripts/release-pipeline.mjs test           --version=1.9.13
 *   node scripts/release-pipeline.mjs publish-beta   --version=1.9.13 [--rollout=10]
 *   node scripts/release-pipeline.mjs promote-stable --version=1.9.13 --rollout=10
 *
 * Flags
 *   --skip-local        skip the local macOS build (artifacts must already be staged)
 *   --skip-remote       skip the Windows/Linux Tailscale builders
 *   --no-deploy         write feeds + D1 only; never run wrangler pages deploy
 *   --dry-run           never touch D1 or the network; print the intended mutations
 *   --require-clean     fail unless the git working tree is clean
 *   --allow-dirty       permit uncommitted changes (remote builds still use git HEAD)
 *   --allow-downgrade   only for recovery rehearsals; permits newStable <= currentStable
 */
import { execFileSync, spawnSync } from "child_process";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { releaseRustFlags } from "./remap-paths.mjs";
import { loadUpdaterPublicKey, verifyMinisignSignatureText, trustedCommentBindsVersion } from "./minisign-verify.mjs";
import { verifyReleaseSums } from "./release-sums.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const releasesDir = path.join(root, "cloudflare-web", "sites", "main", "releases");
const betaDir = path.join(releasesDir, "beta");
const stableDir = path.join(releasesDir, "stable");
const workDir = path.join(root, ".release");
const gateFile = path.join(root, "release-gate-report.json");
const pendingManifestFile = path.join(workDir, "pending-manifest.json");
const gateShaFile = path.join(workDir, "gate-sha.txt");
const latestFile = path.join(releasesDir, "latest.json");
const manifestFile = path.join(releasesDir, "manifest.json");

const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

const argv = process.argv.slice(2);
const stage = argv[0];
const flags = new Set();
const options = {};
for (const arg of argv.slice(1)) {
  if (arg.startsWith("--")) {
    const [key, value] = arg.slice(2).split("=");
    if (value === undefined) flags.add(key);
    else options[key] = value;
  }
}
const has = (name) => flags.has(name);
const dryRun = has("dry-run");
const noDeploy = has("no-deploy") || dryRun;

function fail(message) {
  console.error(`\nrelease-pipeline: ${message}`);
  process.exit(1);
}

function info(message) {
  console.log(`\n> ${message}`);
}

function parseTargetVersion() {
  const raw = String(options.version || pkg.version).trim();
  const match = raw.match(/^(\d+)\.(\d+)\.(\d+)(?:-([A-Za-z0-9.-]+))?$/);
  if (!match) fail(`"${raw}" is not a SemVer version or an x.y.z-beta.N operator label.`);
  const bare = `${match[1]}.${match[2]}.${match[3]}`;
  if (bare !== pkg.version) {
    fail(
      `package.json is ${pkg.version} but the pipeline targets ${bare}. ` +
        "Bump the version first (node scripts/bump-version.mjs patch) and commit it."
    );
  }
  return { bare, label: match[4] || "", raw };
}

function parseRollout(fallback = 10) {
  const raw = options.rollout === undefined ? String(fallback) : String(options.rollout);
  const pct = Number(raw);
  if (![10, 25, 50, 100].includes(pct)) {
    fail(`Rollout must be 10, 25, 50, or 100 percent (got "${raw}"). Use the admin Halt control for 0%.`);
  }
  return pct;
}

function run(label, command, args, { env = process.env, allowFailure = false } = {}) {
  console.log(`\n$ ${[command, ...args].join(" ")}`);
  const started = Date.now();
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit", env });
  const durationMs = Date.now() - started;
  if (result.error) {
    if (allowFailure) return { ok: false, durationMs, error: result.error.message };
    fail(`${label} could not start: ${result.error.message}`);
  }
  const ok = result.status === 0;
  if (!ok && !allowFailure) {
    console.error(`\nx ${label} failed (exit ${result.status ?? result.signal}).`);
    process.exit(1);
  }
  return { ok, durationMs, status: result.status };
}

function sha256File(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function sha256Text(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function writeJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n");
  fs.renameSync(tmp, file);
}

function gitCommit() {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

function gitDirty() {
  try {
    return execFileSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" }).trim().length > 0;
  } catch {
    return true;
  }
}

/**
 * Lockfiles are part of the supply-chain contract. A release built from a manifest whose lockfile
 * has drifted can silently resolve a different dependency graph than the one that was audited, so
 * both ecosystems are verified with their own frozen/locked modes before anything is compiled.
 */
function assertLockfilesFresh() {
  const pnpmLock = path.join(root, "pnpm-lock.yaml");
  const cargoLock = path.join(root, "src-tauri", "Cargo.lock");
  for (const file of [pnpmLock, cargoLock]) {
    if (!fs.existsSync(file)) fail(`Missing lockfile: ${path.relative(root, file)}.`);
  }

  const pnpmBin = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
  const pnpmCheck = spawnSync(
    pnpmBin,
    ["install", "--frozen-lockfile", "--lockfile-only", "--ignore-scripts"],
    { cwd: root, stdio: "inherit" }
  );
  if (pnpmCheck.error) fail(`pnpm lockfile check could not start: ${pnpmCheck.error.message}`);
  if (pnpmCheck.status !== 0) {
    fail("pnpm-lock.yaml is out of sync with package.json. Run `pnpm install` and commit the lockfile.");
  }

  const cargoCheck = spawnSync("cargo", ["metadata", "--locked", "--format-version", "1"], {
    cwd: path.join(root, "src-tauri"),
    stdio: "ignore",
  });
  if (cargoCheck.error) fail(`cargo lockfile check could not start: ${cargoCheck.error.message}`);
  if (cargoCheck.status !== 0) {
    fail("src-tauri/Cargo.lock is out of sync with Cargo.toml. Run `cargo update` and commit the lockfile.");
  }

  console.log("Lockfiles verified: pnpm-lock.yaml and src-tauri/Cargo.lock are in sync.");
}

/**
 * The remote builder archives `git HEAD` and builds from the Windows checkout's own copy, so
 * uncommitted work is invisible to it. Anything produced by `dist-release` for this version is
 * copied into the canonical staging directory before signing.
 */
function stageRemoteArtifacts(version) {
  const source = path.join(root, "dist-release");
  if (!fs.existsSync(source)) fail("Remote build produced no dist-release directory.");
  fs.mkdirSync(releasesDir, { recursive: true });
  const copied = [];
  for (const name of fs.readdirSync(source)) {
    if (!name.includes(version)) continue;
    if (!/\.(exe|msi|deb|rpm)$/i.test(name)) continue;
    fs.copyFileSync(path.join(source, name), path.join(releasesDir, name));
    copied.push(name);
  }
  if (copied.length === 0) {
    fail(`Remote build produced no Windows/Linux installers for v${version} in dist-release/.`);
  }
  console.log(`Staged ${copied.length} remote installer(s): ${copied.join(", ")}`);
}

function semverParts(value) {
  const match = String(value || "").match(/^(\d+)\.(\d+)\.(\d+)$/);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

function semverGt(a, b) {
  const left = semverParts(a);
  const right = semverParts(b);
  if (!left || !right) return false;
  for (let i = 0; i < 3; i += 1) {
    if (left[i] !== right[i]) return left[i] > right[i];
  }
  return false;
}

function sqlString(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function d1(sql, { json = false } = {}) {
  if (dryRun) {
    console.log(`\n[dry-run] D1: ${sql}`);
    return null;
  }
  const args = ["--yes", "wrangler@4.163.0", "d1", "execute", "lunarquest-ledger", "--remote", "--command", sql];
  if (json) args.push("--json");
  const result = spawnSync(npx, args, {
    cwd: path.join(root, "cloudflare-web"),
    stdio: json ? "pipe" : "inherit",
    encoding: "utf8",
  });
  if (result.status !== 0) {
    fail(`D1 mutation failed: ${sql}\n${result.stderr || ""}`.trim());
  }
  if (!json) return null;
  try {
    const parsed = JSON.parse(result.stdout);
    return Array.isArray(parsed) ? parsed[0] : parsed;
  } catch {
    return null;
  }
}

function setReleaseConfigValue(key, value) {
  d1(
    `INSERT INTO release_config (key, value) VALUES (${sqlString(key)}, ${sqlString(value)}) ` +
      `ON CONFLICT(key) DO UPDATE SET value = excluded.value;`
  );
}

function setSystemState(key, value) {
  d1(
    `INSERT INTO system_state (key, value) VALUES (${sqlString(key)}, ${sqlString(value)}) ` +
      `ON CONFLICT(key) DO UPDATE SET value = excluded.value;`
  );
}

function currentStableVersion() {
  try {
    const manifest = readJson(latestFile);
    if (/^\d+\.\d+\.\d+$/.test(String(manifest.version || ""))) return manifest.version;
  } catch {
    /* no stable feed yet */
  }
  try {
    const rows = d1("SELECT value FROM release_config WHERE key = 'stable_version';", { json: true });
    const value = rows?.results?.[0]?.value ?? "";
    if (/^\d+\.\d+\.\d+$/.test(value)) return value;
  } catch {
    /* best-effort */
  }
  return "0.0.0";
}

/** Validate one channel manifest end-to-end: version, artifact presence, signature coverage. */
function verifyManifest(manifest, expectedVersion) {
  const problems = [];
  if (!manifest || typeof manifest !== "object") return ["manifest is not an object"];
  if (String(manifest.version) !== expectedVersion) {
    problems.push(`manifest version "${manifest.version}" !== "${expectedVersion}"`);
  }
  const publicKey = loadUpdaterPublicKey();
  const platforms = Object.entries(manifest.platforms || {});
  if (platforms.length === 0) problems.push("manifest advertises no platforms");
  for (const [target, entry] of platforms) {
    const fileName = String(entry?.url || "").split("/").pop();
    if (!fileName) {
      problems.push(`${target}: missing artifact url`);
      continue;
    }
    if (!fileName.includes(expectedVersion)) {
      problems.push(`${target}: artifact "${fileName}" does not carry version ${expectedVersion}`);
    }
    const payloadPath = path.join(releasesDir, fileName);
    if (!fs.existsSync(payloadPath)) {
      problems.push(`${target}: artifact "${fileName}" is not staged`);
      continue;
    }
    const verified = verifyMinisignSignatureText(payloadPath, entry.signature, publicKey);
    if (!verified.ok) {
      problems.push(`${target}: signature does not cover ${fileName}: ${verified.error}`);
      continue;
    }
    if (!trustedCommentBindsVersion(verified.trustedComment, expectedVersion)) {
      problems.push(`${target}: signature does not bind v${expectedVersion}`);
    }
  }
  return problems;
}

function stageArtifacts(version) {
  if (!fs.existsSync(releasesDir)) return [];
  return fs
    .readdirSync(releasesDir)
    .filter(
      (name) =>
        name.includes(version) &&
        !name.endsWith(".sig") &&
        !name.endsWith(".json") &&
        !name.endsWith(".txt")
    )
    .sort()
    .map((name) => {
      const full = path.join(releasesDir, name);
      return { file: name, bytes: fs.statSync(full).size, sha256: sha256File(full) };
    });
}

function deployFeed() {
  if (noDeploy) {
    console.log("[dry-run/no-deploy] Skipping web build and wrangler pages deploy.");
    return;
  }
  // The release feed lives inside the Pages output, so rebuild the public surface (and the
  // generated downloads page) from this exact commit before uploading.
  run("build web surface", "pnpm", ["cf:build"]);
  run("deploy main site", process.execPath, ["scripts/deploy-main.mjs"]);
}

/* ------------------------------------------------------------------ */
/* build                                                              */
/* ------------------------------------------------------------------ */

function buildStage({ bare, label }) {
  info(`Build stage for v${bare}${label ? ` (label ${label})` : ""}`);

  assertLockfilesFresh();

  if (gitDirty()) {
    const remoteBuild = !has("skip-remote");
    if (has("require-clean") || (remoteBuild && !has("allow-dirty"))) {
      fail(
        "Working tree is dirty. Remote builds archive git HEAD, so uncommitted changes would be " +
          "missing from the Windows/Linux binaries. Commit first, or pass --allow-dirty for a rehearsal."
      );
    }
    console.warn("\n! Working tree is dirty; local artifacts include it, remote artifacts will not.");
  }

  fs.mkdirSync(workDir, { recursive: true });

  // Park the last published stable manifest. sign-and-stage-release.mjs always rewrites
  // releases/latest.json for the build it just signed; without this restore a beta build
  // would instantly become the stable feed.
  const stableSnapshot = fs.existsSync(latestFile) ? fs.readFileSync(latestFile, "utf8") : null;
  const stableMirror = fs.existsSync(path.join(stableDir, "latest.json"))
    ? fs.readFileSync(path.join(stableDir, "latest.json"), "utf8")
    : null;

  const results = [];

  if (!has("skip-local")) {
    const env = { ...process.env, RUSTFLAGS: releaseRustFlags() };
    results.push({ name: "build runners", ...run("build runners", process.execPath, ["scripts/build-runners.mjs"], { env }) });
    results.push({
      name: "build macOS",
      ...run(
        "build macOS",
        "pnpm",
        ["tauri", "build", "--no-sign", "--config", "src-tauri/tauri.unsigned.conf.json"],
        { env }
      ),
    });
    results.push({ name: "sign macOS app and dmg", ...run("sign macOS app and dmg", "bash", ["scripts/build-dmg.sh"], { env }) });
  } else {
    console.log("Skipping local macOS build (--skip-local).");
  }

  if (!has("skip-remote")) {
    // One tarball-based run: Linux in WSL, then native Windows NSIS/MSI. It does not need a
    // checkout or Git credentials on the builder, unlike the legacy direct-checkout script.
    results.push({
      name: "build windows + linux (remote)",
      ...run("remote builds", process.execPath, ["scripts/build-linux-remote.mjs", "--windows"]),
    });
    stageRemoteArtifacts(bare);
  } else {
    console.log("Skipping Windows/Linux remote builds (--skip-remote).");
  }

  results.push({
    name: "sign and stage",
    ...run("sign and stage", process.execPath, ["scripts/sign-and-stage-release.mjs"]),
  });

  if (!fs.existsSync(latestFile)) fail("Staging did not produce releases/latest.json.");
  const pending = readJson(latestFile);
  if (String(pending.version) !== bare) {
    fail(`Staged manifest is v${pending.version}, expected v${bare}.`);
  }
  const problems = verifyManifest(pending, bare);
  if (problems.length > 0) {
    fail(`Staged manifest failed verification:\n- ${problems.join("\n- ")}`);
  }
  writeJsonAtomic(pendingManifestFile, pending);

  // Restore the stable feed exactly as it was before this build.
  const restore = stableSnapshot || stableMirror;
  if (restore) {
    fs.writeFileSync(latestFile, restore);
    fs.writeFileSync(manifestFile, restore);
    console.log("Restored the previously published stable feed; the new build is parked for beta.");
  } else {
    fs.rmSync(latestFile, { force: true });
    fs.rmSync(manifestFile, { force: true });
    console.log("No previous stable feed existed; nothing is published until promotion.");
  }

  const artifacts = stageArtifacts(bare);
  const sums = verifyReleaseSums(releasesDir);

  writeJsonAtomic(path.join(workDir, "build.json"), {
    schema: 1,
    version: bare,
    label: label || "",
    commit: gitCommit(),
    generatedAt: new Date().toISOString(),
    artifacts,
    checksumFailures: sums,
    steps: results,
  });

  if (sums.length > 0) {
    fail(`SHA256SUMS.txt does not describe the staged directory:\n- ${sums.join("\n- ")}`);
  }

  console.log(`\n+ Build stage complete: ${artifacts.length} artifact(s) parked in .release/pending-manifest.json`);
}

/* ------------------------------------------------------------------ */
/* test                                                               */
/* ------------------------------------------------------------------ */

function testStage({ bare }) {
  info(`Fail-closed test gate for v${bare}`);
  assertLockfilesFresh();
  fs.mkdirSync(workDir, { recursive: true });

  if (!fs.existsSync(pendingManifestFile)) {
    fail("No parked manifest. Run the build stage first.");
  }
  const pending = readJson(pendingManifestFile);
  if (String(pending.version) !== bare) fail(`Parked manifest is v${pending.version}, expected v${bare}.`);

  const checks = [];
  const add = (name, command, args) => {
    const outcome = run(name, command, args, { allowFailure: true });
    checks.push({ name, ok: outcome.ok, durationMs: outcome.durationMs, status: outcome.status ?? null });
    return outcome.ok;
  };

  add("version consistency", process.execPath, ["scripts/check-version.mjs"]);
  add("updater feed integrity", process.execPath, ["scripts/test-updater.mjs"]);
  add("release asset signatures", process.execPath, [
    "scripts/verify-release-assets.mjs",
    "cloudflare-web/sites/main/releases",
    "--require-primary",
  ]);
  add("linux glibc compatibility", process.execPath, ["scripts/check-linux-glibc.mjs"]);
  add("edge security suite", process.execPath, ["--test", "cloudflare-web/tests/security.test.mjs"]);
  add("runner security suite", process.execPath, ["--test", "scripts/test-security.mjs"]);
  add("pipeline and attachment suite", process.execPath, ["--test", "scripts/test-release-pipeline.mjs"]);

  const manifestProblems = verifyManifest(pending, bare);
  checks.push({
    name: "staged manifest signature coverage",
    ok: manifestProblems.length === 0,
    durationMs: 0,
    status: manifestProblems.length === 0 ? 0 : 1,
    detail: manifestProblems.length ? manifestProblems : undefined,
  });

  const checksumFailures = verifyReleaseSums(releasesDir);
  checks.push({
    name: "SHA256SUMS.txt describes staging",
    ok: checksumFailures.length === 0,
    durationMs: 0,
    status: checksumFailures.length === 0 ? 0 : 1,
    detail: checksumFailures.length ? checksumFailures : undefined,
  });

  const artifacts = stageArtifacts(bare);
  checks.push({
    name: "at least one signed artifact staged",
    ok: artifacts.length > 0,
    durationMs: 0,
    status: artifacts.length > 0 ? 0 : 1,
  });

  const pass = checks.every((check) => check.ok);
  const report = {
    schema: 1,
    version: bare,
    commit: gitCommit(),
    generatedAt: new Date().toISOString(),
    pass,
    checks,
    artifacts,
    manifestSha256: sha256Text(JSON.stringify(pending)),
  };

  writeJsonAtomic(gateFile, report);
  const sha = sha256File(gateFile);
  fs.writeFileSync(gateShaFile, `${sha}\n`);

  console.log(`\nGate report: ${path.relative(root, gateFile)}`);
  console.log(`Gate SHA-256: ${sha}`);
  console.log(`Platforms: ${Object.keys(pending.platforms || {}).join(", ") || "none"}`);

  if (!pass) {
    const failed = checks.filter((check) => !check.ok).map((check) => check.name);
    console.error(`\nx Gate FAILED (${failed.join(", ")}). Nothing will be published.`);
    process.exit(1);
  }
  console.log("\n+ Gate passed. Result is recorded and pinned by SHA-256.");
}

/* ------------------------------------------------------------------ */
/* publish-beta                                                       */
/* ------------------------------------------------------------------ */

function requireGate(bare) {
  if (!fs.existsSync(gateFile)) fail("No release gate report. Run the test stage first.");
  const report = readJson(gateFile);
  const sha = sha256File(gateFile);
  if (!report.pass) fail("The release gate did not pass. Refusing to publish.");
  if (String(report.version) !== bare) fail(`Gate report is for v${report.version}, expected v${bare}.`);
  if (!fs.existsSync(gateShaFile) || fs.readFileSync(gateShaFile, "utf8").trim() !== sha) {
    fail("The gate report changed after it was signed off. Re-run the test stage.");
  }
  return { report, sha };
}

function publishBetaStage({ bare }) {
  info(`Publishing public beta v${bare}`);
  const rollout = parseRollout(10);
  const { report, sha } = requireGate(bare);

  let manifest;
  if (fs.existsSync(pendingManifestFile)) {
    manifest = readJson(pendingManifestFile);
  } else if (fs.existsSync(path.join(betaDir, "latest.json"))) {
    manifest = readJson(path.join(betaDir, "latest.json"));
  } else {
    fail("No parked manifest. Run build + test first.");
  }
  if (String(manifest.version) !== bare) fail(`Manifest is v${manifest.version}, expected v${bare}.`);
  const problems = verifyManifest(manifest, bare);
  if (problems.length > 0) fail(`Beta manifest failed verification:\n- ${problems.join("\n- ")}`);

  if (dryRun) {
    console.log(`[dry-run] Would write ${path.relative(root, path.join(betaDir, "latest.json"))}`);
  } else {
    writeJsonAtomic(path.join(betaDir, "latest.json"), manifest);
    console.log(`Wrote ${path.relative(root, path.join(betaDir, "latest.json"))}`);
  }

  setReleaseConfigValue("beta_version", bare);
  setReleaseConfigValue("beta_published_at", new Date().toISOString());
  setReleaseConfigValue("beta_rollout_pct", String(rollout));
  setReleaseConfigValue("beta_gate_sha", sha);

  deployFeed();

  console.log(`\n+ Beta v${bare} published at ${rollout}% (gate ${sha.slice(0, 12)}…, ${report.checks.length} checks).`);
}

/* ------------------------------------------------------------------ */
/* promote-stable                                                     */
/* ------------------------------------------------------------------ */

function promoteStableStage({ bare }) {
  info(`Promoting v${bare} to stable`);
  const rollout = parseRollout(10);
  const { sha } = requireGate(bare);

  const betaManifestPath = path.join(betaDir, "latest.json");
  if (!fs.existsSync(betaManifestPath)) fail("No beta feed to promote. Publish the beta first.");
  const manifest = readJson(betaManifestPath);
  if (String(manifest.version) !== bare) fail(`Beta feed is v${manifest.version}, expected v${bare}.`);

  const problems = verifyManifest(manifest, bare);
  if (problems.length > 0) fail(`Beta manifest failed verification:\n- ${problems.join("\n- ")}`);

  const current = currentStableVersion();
  if (!has("allow-downgrade") && !semverGt(bare, current)) {
    fail(`Refusing to promote v${bare}: stable is already v${current}. Promotion must increase the version.`);
  }

  if (dryRun) {
    for (const file of [path.join(stableDir, "latest.json"), latestFile, manifestFile]) {
      console.log(`[dry-run] Would write ${path.relative(root, file)}`);
    }
  } else {
    writeJsonAtomic(path.join(stableDir, "latest.json"), manifest);
    writeJsonAtomic(latestFile, manifest);
    writeJsonAtomic(manifestFile, manifest);
  }

  setReleaseConfigValue("stable_version", bare);
  setReleaseConfigValue("stable_rollout_pct", String(rollout));
  // Beta is a superset of stable. Keep the promoted build available on both channels so a
  // user who selected Beta is never stranded on an older version after promotion.
  setReleaseConfigValue("beta_version", bare);
  setReleaseConfigValue("beta_rollout_pct", "100");
  setSystemState("release_channel", "stable");
  setSystemState("app_version", bare);
  setSystemState("installer_version", bare);

  deployFeed();

  console.log(`\n+ Stable v${bare} live at ${rollout}% (previous stable v${current}, gate ${sha.slice(0, 12)}…).`);
}

/* ------------------------------------------------------------------ */

if (!stage) {
  console.error("Usage: node scripts/release-pipeline.mjs <build|test|publish-beta|promote-stable> [flags]");
  process.exit(1);
}

const target = parseTargetVersion();
switch (stage) {
  case "build":
    buildStage(target);
    break;
  case "test":
    testStage(target);
    break;
  case "publish-beta":
    publishBetaStage(target);
    break;
  case "promote-stable":
    promoteStableStage(target);
    break;
  case "report": {
    if (!fs.existsSync(gateFile)) fail("No gate report yet.");
    console.log(fs.readFileSync(gateFile, "utf8"));
    break;
  }
  default:
    fail(`Unknown stage "${stage}".`);
}
