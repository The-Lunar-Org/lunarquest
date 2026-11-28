import type { GameEntry } from "../types";

/** Discord application snowflakes are 15–22 ASCII digits. */
const APP_ID_PATTERN = /^\d{15,22}$/;
/** Discord icon hashes are short URL-safe base64 tokens. */
const ICON_HASH_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const DISCORD_CDN_HOSTS = new Set(["cdn.discordapp.com", "media.discordapp.net"]);

export function isValidAppId(value?: string | null): boolean {
  return Boolean(value && APP_ID_PATTERN.test(value.trim()));
}

export function isValidIconHash(value?: string | null): boolean {
  return Boolean(value && ICON_HASH_PATTERN.test(value.trim()));
}

/**
 * Build a canonical Discord CDN icon URL. The hash is validated before interpolation so a
 * malformed feed can never inject a different origin or a traversal fragment.
 */
export function discordAppIconUrl(
  appId?: string | null,
  iconHash?: string | null,
  size = 128
): string | undefined {
  if (!isValidAppId(appId) || !isValidIconHash(iconHash)) return undefined;
  const safeSize = Number.isFinite(size) ? Math.min(1024, Math.max(16, Math.floor(size))) : 128;
  return `https://cdn.discordapp.com/app-icons/${appId!.trim()}/${iconHash!.trim()}.webp?size=${safeSize}`;
}

/** Accept only https artwork from Discord's own CDN (or an already-validated data URL). */
export function normalizeIconUrl(value?: string | null): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith("data:image/")) return trimmed;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:") return undefined;
    if (!DISCORD_CDN_HOSTS.has(url.hostname)) return undefined;
    return url.toString();
  } catch {
    return undefined;
  }
}

/** Best icon available for a card: validated artwork URL first, then app id + hash. */
export function resolveGameIcon(game: Pick<GameEntry, "id" | "iconUrl" | "icon_hash" | "iconHash">): string | undefined {
  return (
    normalizeIconUrl(game.iconUrl) ??
    discordAppIconUrl(game.id, game.icon_hash ?? game.iconHash)
  );
}

/** Larger version of the same validated icon for rich-presence banners. */
export function resolveGameArtwork(
  game: Pick<GameEntry, "id" | "iconUrl" | "icon_hash" | "iconHash">,
  size = 512
): string | undefined {
  const icon = resolveGameIcon(game);
  if (!icon) return undefined;
  return icon.replace(/([?&])size=\d+/i, `$1size=${size}`);
}
