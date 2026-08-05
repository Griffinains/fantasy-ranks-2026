import { prisma } from "@/lib/prisma";

export const RANKING_FORMATS = ["half_ppr", "ppr"] as const;
export type RankingFormat = (typeof RANKING_FORMATS)[number];

export function isRankingFormat(value: string): value is RankingFormat {
  return (RANKING_FORMATS as readonly string[]).includes(value);
}

export async function getLatestRankingSet(format: RankingFormat) {
  return prisma.rankingSet.findFirst({
    where: { format, rankingType: "redraft" },
    orderBy: { season: "desc" },
  });
}

export async function getBaseRankings(rankingSetId: number) {
  return prisma.baseRanking.findMany({
    where: { rankingSetId },
    include: { player: true },
    orderBy: { rank: "asc" },
  });
}

/**
 * Copies the Base Ranking into a user's personal ranking the first time
 * they visit "My Rankings" for a given group + ranking set, so they start
 * from the base board rather than an empty list.
 */
export async function ensureUserRankingsSeeded(
  userId: number,
  groupId: number,
  rankingSetId: number
) {
  const existingCount = await prisma.userRanking.count({
    where: { userId, groupId, rankingSetId },
  });
  if (existingCount > 0) return;

  const baseRankings = await prisma.baseRanking.findMany({
    where: { rankingSetId },
  });
  if (baseRankings.length === 0) return;

  await prisma.userRanking.createMany({
    data: baseRankings.map((entry) => ({
      userId,
      groupId,
      rankingSetId,
      playerId: entry.playerId,
      rank: entry.rank,
    })),
    skipDuplicates: true,
  });
}

export async function getUserRankings(
  userId: number,
  groupId: number,
  rankingSetId: number
) {
  return prisma.userRanking.findMany({
    where: { userId, groupId, rankingSetId },
    include: { player: true },
    orderBy: { rank: "asc" },
  });
}

export type ConsensusRow = {
  playerId: number;
  fullName: string;
  position: string;
  nflTeam: string | null;
  byeWeek: number | null;
  avgRank: number;
  voterCount: number;
  minRank: number;
  maxRank: number;
  baseRank: number | null;
  deltaVsBase: number | null; // positive = player rose vs. base
};

/**
 * Group consensus is derived at query time (average rank across every
 * friend's personal ranking), not stored — see PROJECT_PLAN.md §1.
 */
export async function getGroupConsensus(
  groupId: number,
  rankingSetId: number
): Promise<ConsensusRow[]> {
  const [grouped, baseRankings, players] = await Promise.all([
    prisma.userRanking.groupBy({
      by: ["playerId"],
      where: { groupId, rankingSetId },
      _avg: { rank: true },
      _min: { rank: true },
      _max: { rank: true },
      _count: { rank: true },
    }),
    prisma.baseRanking.findMany({ where: { rankingSetId } }),
    prisma.player.findMany(),
  ]);

  const playersById = new Map(players.map((player) => [player.id, player]));
  const baseByPlayerId = new Map(
    baseRankings.map((entry) => [entry.playerId, entry.rank])
  );

  const rows: ConsensusRow[] = grouped
    .map((entry) => {
      const player = playersById.get(entry.playerId);
      if (!player) return null;
      const avgRank = entry._avg.rank ?? 0;
      const baseRank = baseByPlayerId.get(entry.playerId) ?? null;

      return {
        playerId: entry.playerId,
        fullName: player.fullName,
        position: player.position,
        nflTeam: player.nflTeam,
        byeWeek: player.byeWeek,
        avgRank,
        voterCount: entry._count.rank,
        minRank: entry._min.rank ?? avgRank,
        maxRank: entry._max.rank ?? avgRank,
        baseRank,
        deltaVsBase: baseRank !== null ? baseRank - avgRank : null,
      } satisfies ConsensusRow;
    })
    .filter((row): row is ConsensusRow => row !== null);

  rows.sort((a, b) => a.avgRank - b.avgRank);
  return rows;
}

export type UserRankingRow = {
  playerId: number;
  fullName: string;
  position: string;
  nflTeam: string | null;
  byeWeek: number | null;
  rank: number;
  baseRank: number | null;
  deltaVsBase: number | null;
};

export async function getUserRankingsWithBaseDelta(
  userId: number,
  groupId: number,
  rankingSetId: number
): Promise<UserRankingRow[]> {
  const [userRankings, baseRankings] = await Promise.all([
    getUserRankings(userId, groupId, rankingSetId),
    prisma.baseRanking.findMany({ where: { rankingSetId } }),
  ]);

  const baseByPlayerId = new Map(
    baseRankings.map((entry) => [entry.playerId, entry.rank])
  );

  return userRankings.map((entry) => {
    const baseRank = baseByPlayerId.get(entry.playerId) ?? null;
    return {
      playerId: entry.playerId,
      fullName: entry.player.fullName,
      position: entry.player.position,
      nflTeam: entry.player.nflTeam,
      byeWeek: entry.player.byeWeek,
      rank: entry.rank,
      baseRank,
      deltaVsBase: baseRank !== null ? baseRank - entry.rank : null,
    };
  });
}

export async function getGroupMembers(groupId: number) {
  const memberships = await prisma.groupMember.findMany({
    where: { groupId },
    include: { user: true },
  });
  return memberships
    .map((membership) => membership.user)
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}
