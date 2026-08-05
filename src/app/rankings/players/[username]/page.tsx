import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getOrCreateDefaultGroup } from "@/lib/default-group";
import {
  getLatestRankingSet,
  getUserRankingsWithBaseDelta,
  isRankingFormat,
} from "@/lib/rankings";
import { FormatSwitcher } from "@/components/format-switcher";
import { RankingsTable, type RankingsTableRow } from "@/components/rankings-table";
import { DeltaBadge } from "@/components/delta-badge";

export default async function IndividualRankingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ format?: string }>;
}) {
  const { username } = await params;
  const { format: formatParam } = await searchParams;
  const format = isRankingFormat(formatParam ?? "") ? (formatParam as "half_ppr" | "ppr") : "ppr";

  const user = await prisma.user.findUnique({ where: { username } });
  if (!user) notFound();

  const [group, rankingSet] = await Promise.all([
    getOrCreateDefaultGroup(),
    getLatestRankingSet(format),
  ]);

  const rankings = rankingSet
    ? await getUserRankingsWithBaseDelta(user.id, group.id, rankingSet.id)
    : [];

  const rows: RankingsTableRow[] = rankings.map((entry, index) => ({
    key: entry.playerId,
    rank: index + 1,
    fullName: entry.fullName,
    position: entry.position,
    nflTeam: entry.nflTeam,
    byeWeek: entry.byeWeek,
    extraCell: <DeltaBadge delta={entry.deltaVsBase} />,
  }));

  return (
    <div>
      <h1 className="mb-1 text-2xl font-semibold">{user.displayName}&apos;s Rankings</h1>
      <p className="mb-4 text-sm text-neutral-500">
        @{user.username} — compared to the Base Ranking.
      </p>
      <FormatSwitcher basePath={`/rankings/players/${username}`} activeFormat={format} />
      {rankings.length === 0 ? (
        <p className="rounded-md border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-500 dark:border-neutral-700">
          {user.displayName} hasn&apos;t ranked this format yet.
        </p>
      ) : (
        <RankingsTable rows={rows} extraColumnLabel="vs. Base" />
      )}
    </div>
  );
}
