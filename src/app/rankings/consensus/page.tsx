import { getGroupConsensus, getLatestRankingSet, isRankingFormat } from "@/lib/rankings";
import { getOrCreateDefaultGroup } from "@/lib/default-group";
import { FormatSwitcher } from "@/components/format-switcher";
import { RankingsTable, type RankingsTableRow } from "@/components/rankings-table";
import { DeltaBadge } from "@/components/delta-badge";

export default async function ConsensusPage({
  searchParams,
}: {
  searchParams: Promise<{ format?: string }>;
}) {
  const { format: formatParam } = await searchParams;
  const format = isRankingFormat(formatParam ?? "") ? (formatParam as "half_ppr" | "ppr") : "ppr";

  const [group, rankingSet] = await Promise.all([
    getOrCreateDefaultGroup(),
    getLatestRankingSet(format),
  ]);

  const consensus = rankingSet
    ? await getGroupConsensus(group.id, rankingSet.id)
    : [];

  const rows: RankingsTableRow[] = consensus.map((row, index) => ({
    key: row.playerId,
    rank: index + 1,
    fullName: row.fullName,
    position: row.position,
    nflTeam: row.nflTeam,
    byeWeek: row.byeWeek,
    extraCell: (
      <div className="flex items-center gap-3">
        <DeltaBadge delta={row.deltaVsBase} />
        <span className="text-xs text-neutral-400">
          avg {row.avgRank.toFixed(1)} · {row.voterCount}{" "}
          {row.voterCount === 1 ? "vote" : "votes"}
        </span>
      </div>
    ),
  }));

  return (
    <div>
      <h1 className="mb-1 text-2xl font-semibold">Group Consensus</h1>
      <p className="mb-4 text-sm text-neutral-500">
        Average of everyone&apos;s personal rankings, with movement vs. the
        Base Ranking.
      </p>
      <FormatSwitcher basePath="/rankings/consensus" activeFormat={format} />
      {rows.length === 0 ? (
        <p className="rounded-md border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-500 dark:border-neutral-700">
          Nobody has submitted personal rankings for this format yet.
        </p>
      ) : (
        <RankingsTable rows={rows} extraColumnLabel="vs. Base" />
      )}
    </div>
  );
}
