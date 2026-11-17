import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const README_PATH = path.join(__dirname, "..", "README.md");
const STATS_URL = "https://lunarquest-leaderboard.pages.dev/api/stats";

async function sync() {
  try {
    const response = await fetch(STATS_URL, {
      headers: { Accept: "application/json" },
    });

    if (!response.ok) {
      throw new Error(`Stats endpoint returned HTTP ${response.status}`);
    }

    const payload = await response.json();
    if (!payload?.success || !payload?.stats) {
      throw new Error("Stats endpoint returned an invalid payload");
    }

    if (payload.leaderboardStatus !== "live") {
      console.log("Leaderboard is still in build. README badges were not changed.");
      return;
    }

    const stats = payload.stats;
    const orbsFormatted = (Number(stats.totalOrbs || 0) / 1000).toFixed(1) + "K";

    if (!fs.existsSync(README_PATH)) {
      throw new Error(`README.md not found at ${README_PATH}`);
    }

    let content = fs.readFileSync(README_PATH, "utf-8");
    const badgesBlock = `[![Runners](https://img.shields.io/badge/Runners-${stats.totalUsers}-black?style=flat-square&logo=cloudflare&logoColor=white)](#)\n[![Quests](https://img.shields.io/badge/Quests%20Done-${stats.totalQuests}-black?style=flat-square)](#)\n[![Orbs](https://img.shields.io/badge/Orbs%20Claimed-${orbsFormatted}-black?style=flat-square)](#)`;

    if (content.includes("badge/Runners-")) {
      content = content.replace(
        /\[!\[Runners\]\(https:\/\/img\.shields\.io\/badge\/Runners-[^)]+\)\]\(#\)\n\[!\[Quests\]\(https:\/\/img\.shields\.io\/badge\/Quests%20Done-[^)]+\)\]\(#\)\n\[!\[Orbs\]\(https:\/\/img\.shields\.io\/badge\/Orbs%20Claimed-[^)]+\)\]\(#\)/g,
        badgesBlock
      );
    } else {
      content = content.replace(
        "[![Status](https://img.shields.io/badge/Status-Active-22c55e?style=flat-square)](#)",
        `[![Status](https://img.shields.io/badge/Status-Active-22c55e?style=flat-square)](#)\n${badgesBlock}`
      );
    }

    fs.writeFileSync(README_PATH, content, "utf-8");
    console.log("README.md updated with live edge totals.");
  } catch (error) {
    console.error(`Stats sync skipped: ${error.message}`);
    process.exitCode = 1;
  }
}

sync();
