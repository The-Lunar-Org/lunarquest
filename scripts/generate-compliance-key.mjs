#!/usr/bin/env node
/**
 * Generate a new ECDSA P-256 key pair for the signed compliance manifest.
 *
 * Output:
 *   - PKCS#8 private key (base64) to set as the Cloudflare secret COMPLIANCE_PRIVATE_KEY
 *   - SPKI public key (base64) to paste into COMPLIANCE_PUBLIC_KEY_SPKI in src/lib/compliance.ts
 *
 * The private key is printed once and is never written into the repository.
 */
import { generateKeyPairSync } from "node:crypto";

const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const privateDer = privateKey.export({ type: "pkcs8", format: "der" });
const publicDer = publicKey.export({ type: "spki", format: "der" });

console.log("COMPLIANCE_PRIVATE_KEY (set with: wrangler pages secret put COMPLIANCE_PRIVATE_KEY)");
console.log(privateDer.toString("base64"));
console.log("");
console.log("COMPLIANCE_PUBLIC_KEY_SPKI (paste into src/lib/compliance.ts)");
console.log(publicDer.toString("base64"));
console.log("");
console.log("Rotate both halves together and ship a signed desktop release before changing the pin.");
