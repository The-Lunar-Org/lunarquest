#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildLegalDesktopModule } from "./build-legal.mjs";
import { buildInstallerLicense } from "./generate-installer-license.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, "src", "data", "legalDocs.generated.ts");

buildLegalDesktopModule(output);
buildInstallerLicense();
console.log(`Legal module generated from docs/legal -> ${path.relative(root, output)}`);
