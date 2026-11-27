#!/usr/bin/env node
/**
 * Small-patch publisher — no desktop rebuild.
 *
 * Use this for catalog metadata, new catalog campaigns, feature visibility, notices, maintenance
 * messages, and support links. Native code, dependencies, security changes, new executable
 * detection logic, and anything that changes the client binary still require the major release
 * pipeline (`node scripts/release-pipeline.mjs ...`).
 *
 * Usage:
 *   node scripts/small-patch.mjs --file=patch.json
 *   node scripts/small-patch.mjs --file=patch.json --dry-run
 *
 * patch.json:
 * {
 *   "runtimeConfig": { ...full runtime config document... },
 *   "catalogCampaigns": [
 *     {
 *       "id": "1428186199440228452",
 *       "name": "Arkheron",
 *       "category": "Action / Fantasy · Early Access",
 *       "questTitle": "ARKHERON Early Access Quest",
 *       "questDurationMinutes": 15,
 *       "questReward": "700 Orbs",
 *       "executables": [{ "name": "arkheron.exe", "os": "win32", "is_launcher": false }],
 *       "iconUrl": "https://cdn.discordapp.com/app-icons/...",
 *       "iconHash": "59527077456c488199fddc75294895d5",
 *       "isPopular": true,
 *       "isLive": true,
 *       "taskType": "desktop",
 *       "endsAt": "2026-11-30T07:59:00Z"
 *     }
 *   ]
 * }
 *
 * The script only writes D1. There is no desktop build, signing step, or deploy. Clients receive
 * the change on their next refresh (runtime config every 10 minutes; catalog on sync).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeRuntimeConfig } from "../cloudflare-web/functions/lib/runtime-config.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const fileArg = args.find((arg) => arg.startsWith("--file="))?.split("=")[1] || args[args.indexOf("--file") + 1];
const dryRun = args.includes("--dry-run");

function die(message) {
  console.error(`small-patch: ${message}`);
  process.exit(1);
}

if (!fileArg) die("pass --file=patch.json");
const patchPath = path.resolve(root, fileArg);
if (!fs.existsSync(patchPath)) die(`patch file not found: ${patchPath}`);

let patch;
try {
  patch = JSON.parse(fs.readFileSync(patchPath, "utf8"));
} catch (error) {
  die(`patch JSON is invalid: ${error.message}`);
}

function text(value, field, max) {
  if (typeof value !== "string" || !value.trim()) die(`${field} must be a non-empty string`);
  const clean = value.replace(/[\u0000-\u001f]/g, "").trim();
  if (clean.length > max) die(`${field} exceeds ${max} characters`);
  if (/[<>]/.test(clean)) die(`${field} may not contain HTML`);
  return clean;
}

function quote(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function normalizeExecutables(rows) {
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > 16) {
    die("executables must contain 1-16 entries");
  }
  return rows.map((row, index) => {
    const name = text(row?.name, `executables[${index}].name`, 256);
    if (
      name.startsWith("/") ||
      name.startsWith("\\") ||
      name.includes("..") ||
      /[<>:"|?*\u0000-\u001f]/.test(name)
    ) {
      die(`executables[${index}].name is unsafe`);
    }
    const osName = row?.os;
    if (!["darwin", "win32", "linux"].includes(osName)) {
      die(`executables[${index}].os must be darwin, win32, or linux`);
    }
    return { name, os: osName, is_launcher: row?.is_launcher === true };
  });
}

function normalizeCampaign(row, index) {
  const id = String(row?.id || "").replace(/[^0-9]/g, "");
  if (!/^\d{17,20}$/.test(id)) die(`catalogCampaigns[${index}].id must be a Discord application id`);
  const endsAt = typeof row?.endsAt === "string" ? row.endsAt : "";
  if (endsAt && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(endsAt)) {
    die(`catalogCampaigns[${index}].endsAt must be an ISO 8601 UTC timestamp`);
  }
  const iconUrl = typeof row?.iconUrl === "string" ? row.iconUrl : "";
  if (iconUrl && !/^https:\/\/(cdn\.discordapp\.com|media\.discordapp\.net)\//.test(iconUrl)) {
    die(`catalogCampaigns[${index}].iconUrl must be a Discord CDN URL`);
  }
  const taskType = row?.taskType === "video" ? "video" : "desktop";
  return {
    id,
    name: text(row?.name, `catalogCampaigns[${index}].name`, 64),
    category: text(row?.category, `catalogCampaigns[${index}].category`, 64),
    questTitle: text(row?.questTitle, `catalogCampaigns[${index}].questTitle`, 80),
    questDurationMinutes: Math.max(1, Math.min(180, Number(row?.questDurationMinutes) || 15)),
    questReward: text(row?.questReward || "700 Orbs", `catalogCampaigns[${index}].questReward`, 24),
    executables: normalizeExecutables(row?.executables),
    iconUrl,
    iconHash: typeof row?.iconHash === "string" ? row.iconHash.slice(0, 64) : "",
    isPopular: row?.isPopular !== false,
    isLive: row?.isLive !== false,
    taskType,
    endsAt,
  };
}

const statements = [];
let nextRuntime = null;
if (patch.runtimeConfig) {
  try {
    nextRuntime = normalizeRuntimeConfig(patch.runtimeConfig, { touch: true });
  } catch (error) {
    die(`runtimeConfig is invalid: ${error.message}`);
  }
  statements.push(
    `INSERT INTO system_state (key, value) VALUES ('runtime_config', ${quote(JSON.stringify(nextRuntime))})\n` +
      "ON CONFLICT(key) DO UPDATE SET value = excluded.value;"
  );
}

const campaigns = Array.isArray(patch.catalogCampaigns) ? patch.catalogCampaigns : [];
if (campaigns.length > 100) die("at most 100 catalog campaigns per patch");
for (let index = 0; index < campaigns.length; index += 1) {
  const campaign = normalizeCampaign(campaigns[index], index);
  statements.push(
    `INSERT INTO catalog_campaigns (id, name, category, quest_title, quest_duration_minutes, quest_reward, executables_json, icon_url, icon_hash, is_popular, is_live, task_type, starts_at, ends_at, updated_at)\n` +
      `VALUES (${quote(campaign.id)}, ${quote(campaign.name)}, ${quote(campaign.category)}, ${quote(campaign.questTitle)}, ${campaign.questDurationMinutes}, ${quote(campaign.questReward)}, ${quote(JSON.stringify(campaign.executables))}, ${quote(campaign.iconUrl)}, ${quote(campaign.iconHash)}, ${campaign.isPopular ? 1 : 0}, ${campaign.isLive ? 1 : 0}, ${quote(campaign.taskType)}, '', ${quote(campaign.endsAt)}, '')\n` +
      `ON CONFLICT(id) DO UPDATE SET name = excluded.name, category = excluded.category, quest_title = excluded.quest_title, quest_duration_minutes = excluded.quest_duration_minutes, quest_reward = excluded.quest_reward, executables_json = excluded.executables_json, icon_url = excluded.icon_url, icon_hash = excluded.icon_hash, is_popular = excluded.is_popular, is_live = excluded.is_live, task_type = excluded.task_type, ends_at = excluded.ends_at, updated_at = excluded.updated_at;`
  );
}

if (statements.length === 0) die("patch contains neither runtimeConfig nor catalogCampaigns");

const sql = statements.join("\n\n");
if (dryRun) {
  console.log(sql);
  console.log(`\n[dry-run] ${statements.length} statement(s). No D1 write performed.`);
  process.exit(0);
}

const sqlPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "lq-small-patch-")), "patch.sql");
fs.writeFileSync(sqlPath, sql);

console.log(`Applying small patch to lunarquest-ledger: ${statements.length} statement(s)...`);
execFileSync(
  "npx",
  ["wrangler", "d1", "execute", "lunarquest-ledger", "--remote", `--file=${sqlPath}`],
  { cwd: path.join(root, "cloudflare-web"), stdio: "inherit" }
);
fs.rmSync(path.dirname(sqlPath), { recursive: true, force: true });

if (nextRuntime) {
  const revision = JSON.stringify(nextRuntime).length;
  console.log(
    `Runtime config updated (announcement=${nextRuntime.announcement.active}, ` +
      `features=${Object.entries(nextRuntime.features).filter(([, value]) => value === false).map(([key]) => key).join(",") || "all on"}, ` +
      `bytes=${revision}).`
  );
}
console.log("Small patch applied. No desktop rebuild, signing, or deploy was performed.");
