import { getBaseRankings, getLatestRankingSet, isRankingFormat } from "@/lib/rankings";
import { FormatSwitcher } from "@/components/format-switcher";
import { RankingsTable, type RankingsTableRow } from "@/components/rankings-table";

export default async function BaseRankingsPage({
  searchParams,
}: {
  searchParams: Promise<{ format?: string }>;
}) {
  const { format: formatParam } = await searchParams;
  const format = isRankingFormat(formatParam ?? "") ? (formatParam as "half_ppr" | "ppr") : "ppr";

  const rankingSet = await getLatestRankingSet(format);
  const baseRankings = rankingSet ? await getBaseRankings(rankingSet.id) : [];

  const rows: RankingsTableRow[] = baseRankings.map((entry) => ({
    key: entry.id,
    rank: entry.rank,
    fullName: entry.player.fullName,
    position: entry.player.position,
    nflTeam: entry.player.nflTeam,
    byeWeek: entry.player.byeWeek,
  }));

  return (
    <div>
      <h1 className="mb-1 text-2xl font-semibold">Base Rankings</h1>
      <p className="mb-4 text-sm text-neutral-500">
        {rankingSet
          ? `${rankingSet.label} — the group's shared starting point.`
          : "No ranking set found for this format yet."}
      </p>
      <FormatSwitcher basePath="/rankings/base" activeFormat={format} />
      <RankingsTable rows={rows} />
    </div>
  );
}
