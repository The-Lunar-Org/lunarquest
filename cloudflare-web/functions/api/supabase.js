/**
 * Supabase Edge Connector for Project Lunar Ecosystem.
 * Dual-syncs telemetry, quest completions, member updates, and bans to Supabase
 * via standard REST interface whenever SUPABASE_URL and SUPABASE_ANON_KEY (or SUPABASE_SERVICE_ROLE_KEY) are configured.
 */

const DEFAULT_SUPABASE_URL = "https://wvcffggtvloufvlubjka.supabase.co";

export function isSupabaseConfigured(env) {
  const url = env?.SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const key = env?.SUPABASE_SERVICE_ROLE_KEY || env?.SUPABASE_ANON_KEY || env?.SUPABASE_KEY;
  return Boolean(url && key);
}

export async function syncToSupabase(env, table, payload) {
  if (!isSupabaseConfigured(env)) return;

  const url = (env?.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, "");
  const key = env?.SUPABASE_SERVICE_ROLE_KEY || env?.SUPABASE_ANON_KEY || env?.SUPABASE_KEY;

  if (table === "community_users_delete") {
    try {
      await fetch(`${url}/rest/v1/community_users?id=eq.${encodeURIComponent(payload.user_id)}`, {
        method: "DELETE",
        headers: { apikey: key, Authorization: `Bearer ${key}` },
      });
    } catch {
      // Non-blocking
    }
    return;
  }

  // Dual-sync target tables: try primary table, fallback/alias to common Supabase schema
  const targets = [table];
  if (table === "community_users") targets.push("users");
  if (table === "quest_events") targets.push("quest_logs");

  for (const target of targets) {
    try {
      const endpoint = `${url}/rest/v1/${target}`;
      await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: key,
          Authorization: `Bearer ${key}`,
          Prefer: "resolution=merge-duplicates",
        },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      // Non-blocking resilient logging
      console.warn(`[Supabase] Sync ${target} warning: ${err?.message || err}`);
    }
  }
}
