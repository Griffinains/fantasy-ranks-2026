import { redirect } from "next/navigation";
import { getCurrentUserContext } from "@/lib/current-user";
import {
  ensureUserRankingsSeeded,
  getLatestRankingSet,
  getUserRankings,
  isRankingFormat,
} from "@/lib/rankings";
import { FormatSwitcher } from "@/components/format-switcher";
import { MyRankingsEditor } from "@/components/my-rankings-editor";

export default async function MyRankingsPage({
  searchParams,
}: {
  searchParams: Promise<{ format?: string }>;
}) {
  const context = await getCurrentUserContext();
  if (!context) redirect("/login");

  const { format: formatParam } = await searchParams;
  const format = isRankingFormat(formatParam ?? "") ? (formatParam as "half_ppr" | "ppr") : "ppr";

  const rankingSet = await getLatestRankingSet(format);

  if (!rankingSet) {
    return (
      <div>
        <h1 className="mb-1 text-2xl font-semibold">My Rankings</h1>
        <FormatSwitcher basePath="/rankings/mine" activeFormat={format} />
        <p className="rounded-md border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-500 dark:border-neutral-700">
          No base ranking has been imported for this format yet.
        </p>
      </div>
    );
  }

  await ensureUserRankingsSeeded(context.userId, context.groupId, rankingSet.id);
  const userRankings = await getUserRankings(context.userId, context.groupId, rankingSet.id);

  const rows = userRankings.map((entry) => ({
    playerId: entry.playerId,
    fullName: entry.player.fullName,
    position: entry.player.position,
    nflTeam: entry.player.nflTeam,
    byeWeek: entry.player.byeWeek,
  }));

  return (
    <div>
      <h1 className="mb-1 text-2xl font-semibold">My Rankings</h1>
      <p className="mb-4 text-sm text-neutral-500">
        Starts from the Base Ranking — drag to reorder, then save.
      </p>
      <FormatSwitcher basePath="/rankings/mine" activeFormat={format} />
      <MyRankingsEditor
        key={rankingSet.id}
        rankingSetId={rankingSet.id}
        initialRows={rows}
      />
    </div>
  );
}
