/**
 * Single canonical non-affiliation notice.
 *
 * Keep this string verbatim across the landing footer, Settings → About, the legal modal,
 * the generated legal pages, and README/CHANGELOG. Legal review treats this as one disclosure,
 * not five paraphrases.
 */
export const NON_AFFILIATION_NOTICE =
  "LunarQuest is an independent, unofficial utility and is not affiliated with, endorsed by, sponsored by, or connected to Discord Inc., Valve Corporation, Riot Games, Sony Interactive Entertainment, Rockstar Games, or any listed game publisher. All trademarks, service marks, and game titles belong to their respective owners.";

/** Default legal inbox. The site builder can override this with LEGAL_CONTACT_EMAIL. */
export const LEGAL_CONTACT_EMAIL =
  (import.meta.env.VITE_LEGAL_CONTACT_EMAIL as string | undefined)?.trim() || "contact.theraj01@gmail.com";
export const BACKUP_CONTACT_EMAIL = "contact.theraj01@gmail.com";

/** The owning organization. */
export const OWNER_ORGANIZATION = "The Lunar Org";
export const OWNER_ORGANIZATION_URL = "https://github.com/The-Lunar-Org";
