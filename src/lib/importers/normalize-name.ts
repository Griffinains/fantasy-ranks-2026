/**
 * Normalizes a player name for cross-source matching (e.g. "Ja'Marr Chase"
 * from a FantasyPros export vs. "Ja'Marr"/"Chase" from an Underdog export).
 * Not a substitute for real fuzzy matching (e.g. pg_trgm) at scale, but
 * catches the vast majority of cases for a few hundred fantasy-relevant
 * players.
 */
export function normalizePlayerName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // strip accents
    .replace(/['".]/g, "")
    .replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
