import { prisma } from "@/lib/prisma";
import { normalizePlayerName } from "./normalize-name";
import type { NormalizedRankingRow } from "./types";

/**
 * Resolves a normalized ranking row to a canonical Player, creating one if
 * no match exists. Matching is by normalized full name only (no team, since
 * team formats differ wildly between sources — see PROJECT_PLAN.md §3.1).
 */
export class PlayerResolver {
  private readonly byNormalizedName = new Map<string, number>();

  async preload(): Promise<void> {
    const players = await prisma.player.findMany({
      select: { id: true, fullName: true },
    });
    for (const player of players) {
      this.byNormalizedName.set(normalizePlayerName(player.fullName), player.id);
    }
  }

  async resolve(row: NormalizedRankingRow): Promise<number> {
    const key = normalizePlayerName(row.fullName);
    const existingId = this.byNormalizedName.get(key);
    if (existingId) return existingId;

    const underdogPlayerId =
      typeof row.raw.underdogPlayerId === "string" ? row.raw.underdogPlayerId : undefined;

    const created = await prisma.player.create({
      data: {
        fullName: row.fullName,
        position: row.position,
        nflTeam: row.team,
        byeWeek: row.byeWeek,
        externalIds: underdogPlayerId ? { underdog: underdogPlayerId } : {},
      },
    });
    this.byNormalizedName.set(key, created.id);
    return created.id;
  }
}
