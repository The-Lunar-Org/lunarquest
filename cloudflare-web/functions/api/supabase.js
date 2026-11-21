/**
 * Supabase Edge Connector for Project Lunar Ecosystem.
 * Dual-syncs telemetry, quest completions, member updates, and bans to Supabase
 * via standard REST interface whenever SUPABASE_URL and SUPABASE_ANON_KEY (or SUPABASE_SERVICE_ROLE_KEY) are configured.
 */

const DEFAULT_SUPABASE_URL = "https://wvcffggtvloufvlubjka.supabase.co";

/**
 * Resolve a usable Supabase endpoint. Only absolute HTTPS URLs are accepted: a mistyped or
 * hostile `SUPABASE_URL` must never downgrade the mirror to plaintext or to a non-HTTP scheme.
 */
function resolveSupabase(env) {
  const rawUrl = env?.SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const key = env?.SUPABASE_SERVICE_ROLE_KEY || env?.SUPABASE_ANON_KEY || env?.SUPABASE_KEY;
  if (!rawUrl || !key) return null;
  try {
    const url = new URL(String(rawUrl));
    if (url.protocol !== "https:" || !url.hostname) return null;
    return { base: url.toString().replace(/\/+$/, ""), key: String(key) };
  } catch {
    return null;
  }
}

export function isSupabaseConfigured(env) {
  return resolveSupabase(env) !== null;
}

export async function syncToSupabase(env, table, payload) {
  const target = resolveSupabase(env);
  if (!target) return;
  const { base: url, key } = target;

  if (table === "community_users_delete") {
    try {
      await fetch(`${url}/rest/v1/community_users?id=eq.${encodeURIComponent(payload.user_id)}`, {
        method: "DELETE",
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(5000),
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

  for (const name of targets) {
    try {
      const endpoint = `${url}/rest/v1/${encodeURIComponent(name)}`;
      await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: key,
          Authorization: `Bearer ${key}`,
          Prefer: "resolution=merge-duplicates",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(5000),
      });
    } catch (err) {
      // Never log the credential or the full request URL.
      console.warn(`[Supabase] Sync ${name} failed: ${err?.name || "network error"}`);
    }
  }
}
