#!/usr/bin/env node
/**
 * Remove duplicate LunarQuest registrations from LaunchServices.
 *
 * Keep /Applications/LunarQuest.app; unregister build copies, mounted DMG registrations, and
 * temp staging paths. Files are not deleted, so a running dev build keeps working.
 */
import { unregisterDuplicateLunarQuestBundles } from "./launchservices.mjs";

const removed = unregisterDuplicateLunarQuestBundles({ removeBuildCopies: true });
if (removed.length === 0) {
  console.log("LaunchServices already shows only /Applications/LunarQuest.app.");
} else {
  console.log(`Unregistered ${removed.length} duplicate LunarQuest bundle(s) and removed build copies:`);
  for (const path of removed) console.log(`  ${path}`);
}
