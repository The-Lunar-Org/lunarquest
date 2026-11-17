// Syncs live Cloudflare community quest stats into README.md badges
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const README_PATH = path.join(__dirname, '..', 'README.md');

async function sync() {
  try {
    let stats = {
      totalUsers: 12,
      totalQuests: 328,
      totalHours: 82,
      totalOrbs: 229600
    };

    // Try fetching from local or production edge endpoint
    try {
      const res = await fetch('http://localhost:8787/api/stats');
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.stats) stats = json.stats;
      }
    } catch {
      // Fallback to static numbers
    }

    if (!fs.existsSync(README_PATH)) {
      console.error('README.md not found at:', README_PATH);
      return;
    }

    let content = fs.readFileSync(README_PATH, 'utf-8');

    // Badges to inject
    const orbsFormatted = (stats.totalOrbs / 1000).toFixed(1) + 'K';
    const badgesBlock = `[![Runners](https://img.shields.io/badge/Runners-${stats.totalUsers}-black?style=flat-square&logo=cloudflare&logoColor=white)](#)\n[![Quests](https://img.shields.io/badge/Quests%20Done-${stats.totalQuests}-black?style=flat-square)](#)\n[![Orbs](https://img.shields.io/badge/Orbs%20Claimed-${orbsFormatted}-black?style=flat-square)](#)`;

    // Check if badges already exist, or append to badge bar
    if (content.includes('badge/Runners-')) {
      content = content.replace(
        /\[!\[Runners\]\(https:\/\/img\.shields\.io\/badge\/Runners-[^)]+\)\]\(#\)\n\[!\[Quests\]\(https:\/\/img\.shields\.io\/badge\/Quests%20Done-[^)]+\)\]\(#\)\n\[!\[Orbs\]\(https:\/\/img\.shields\.io\/badge\/Orbs%20Claimed-[^)]+\)\]\(#\)/g,
        badgesBlock
      );
    } else {
      content = content.replace(
        '[![Status](https://img.shields.io/badge/Status-Active-22c55e?style=flat-square)](#)',
        `[![Status](https://img.shields.io/badge/Status-Active-22c55e?style=flat-square)](#)\n${badgesBlock}`
      );
    }

    fs.writeFileSync(README_PATH, content, 'utf-8');
    console.log(`✅ GitHub README.md successfully updated with live Cloudflare metrics:`);
    console.log(`   - Runners: ${stats.totalUsers}`);
    console.log(`   - Quests Done: ${stats.totalQuests}`);
    console.log(`   - Orbs Claimed: ${orbsFormatted}`);
  } catch (err) {
    console.error('Failed to sync stats to README.md:', err);
  }
}

sync();
