#!/usr/bin/env node
/**
 * Uploads the packaged extension to the Chrome Web Store and publishes it.
 *
 * Requires a Chrome Web Store item created in the developer dashboard (that is where the
 * extension id, listing, screenshots, and privacy answers live) plus OAuth credentials with the
 * `https://www.googleapis.com/auth/chromewebstore` scope.
 *
 * Environment:
 *   CWS_EXTENSION_ID   e.g. abcdefghijklmnopabcdefghijklmnop
 *   CWS_CLIENT_ID      Google Cloud OAuth client id
 *   CWS_CLIENT_SECRET  Google Cloud OAuth client secret
 *   CWS_REFRESH_TOKEN  refresh token minted with the chromewebstore scope
 *
 * Usage:
 *   node scripts/build-extension-zip.mjs
 *   CWS_EXTENSION_ID=… CWS_CLIENT_ID=… CWS_CLIENT_SECRET=… CWS_REFRESH_TOKEN=… \
 *     node scripts/publish-extension.mjs            # upload + publish
 *   node scripts/publish-extension.mjs --no-publish # upload only (draft)
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
const zipPath = path.join(root, "dist-extension", `LunarQuest-Extension-v${version}.zip`);

const extensionId = (process.env.CWS_EXTENSION_ID || "").trim();
const clientId = (process.env.CWS_CLIENT_ID || "").trim();
const clientSecret = (process.env.CWS_CLIENT_SECRET || "").trim();
const refreshToken = (process.env.CWS_REFRESH_TOKEN || "").trim();
const shouldPublish = !process.argv.includes("--no-publish");

function fail(message) {
  console.error(`publish-extension: ${message}`);
  process.exit(1);
}

if (!fs.existsSync(zipPath)) {
  fail(`missing ${path.relative(root, zipPath)} — run node scripts/build-extension-zip.mjs first`);
}
if (!extensionId) fail("CWS_EXTENSION_ID is required (from the Chrome Web Store item URL)");
if (!clientId || !clientSecret || !refreshToken) {
  fail("CWS_CLIENT_ID, CWS_CLIENT_SECRET, and CWS_REFRESH_TOKEN are required");
}

async function accessToken() {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!response.ok) {
    fail(`OAuth token exchange failed (${response.status}): ${await response.text()}`);
  }
  const data = await response.json();
  if (!data.access_token) fail("OAuth token exchange returned no access_token");
  return data.access_token;
}

const token = await accessToken();
const bytes = fs.readFileSync(zipPath);
console.log(
  `Uploading ${path.basename(zipPath)} (${(bytes.length / 1024).toFixed(1)} KB, sha256 ${crypto
    .createHash("sha256")
    .update(bytes)
    .digest("hex")
    .slice(0, 12)}…)`
);

const uploadResponse = await fetch(
  `https://www.googleapis.com/upload/chromewebstore/v1.1/items/${encodeURIComponent(extensionId)}?uploadType=media`,
  {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/zip",
      "x-goog-api-version": "2",
    },
    body: bytes,
  }
);
const uploadJson = await uploadResponse.json().catch(() => ({}));
if (!uploadResponse.ok || uploadJson.uploadState === "FAILURE") {
  fail(`upload failed (${uploadResponse.status}): ${JSON.stringify(uploadJson)}`);
}
console.log(`Upload state: ${uploadJson.uploadState || "OK"}`);

if (!shouldPublish) {
  console.log("Uploaded as a draft (no --publish skipped). Review it in the dashboard.");
  process.exit(0);
}

const publishResponse = await fetch(
  `https://www.googleapis.com/chromewebstore/v1.1/items/${encodeURIComponent(extensionId)}/publish`,
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "x-goog-api-version": "2",
    },
    body: JSON.stringify({ target: "default" }),
  }
);
const publishJson = await publishResponse.json().catch(() => ({}));
if (!publishResponse.ok || publishJson.status?.some((status) => /fail|error/i.test(status))) {
  fail(`publish failed (${publishResponse.status}): ${JSON.stringify(publishJson)}`);
}
console.log(`Publish result: ${JSON.stringify(publishJson)}`);
console.log("Submitted. Review status is available in the Chrome Web Store developer dashboard.");
