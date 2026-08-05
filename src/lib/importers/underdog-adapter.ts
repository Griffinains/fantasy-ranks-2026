import Papa from "papaparse";
import type { NormalizedRankingRow, RankingImportAdapter } from "./types";
import { parsePositionToken } from "./position";

type UnderdogRow = {
  playerId: string;
  firstName: string;
  lastName: string;
  adp: string;
  projectedPoints: string;
  salary: string;
  positionRank: string; // e.g. "RB2" — often blank for deep bench players
  slotName: string; // e.g. "RB" — reliably populated, use as the position
  teamName: string;
  byeWeek: string;
};

/**
 * Handles a raw Underdog player-pool/ADP export:
 * id, playerId, firstName, lastName, adp, projectedPoints, salary,
 * positionRank, slotName, teamName, lineupStatus, byeWeek
 *
 * There's no explicit rank column. `adp` is round.pick notation
 * ("1.1", "2.0", "11.6") which is ambiguous to convert to a single number
 * without knowing league size, but rows are already sorted by ADP
 * ascending — so rank = row index + 1 is the simplest correct approach.
 * See PROJECT_PLAN.md §3.1.
 */
export function createUnderdogAdapter(sourceName: string): RankingImportAdapter {
  return {
    sourceName,
    sourceKind: "external",
    parse(fileContents: string): NormalizedRankingRow[] {
      const { data } = Papa.parse<UnderdogRow>(fileContents, {
        header: true,
        skipEmptyLines: true,
      });

      const rows: NormalizedRankingRow[] = [];

      data.forEach((row, index) => {
        if (!row.firstName || !row.lastName) return;

        // `positionRank` (e.g. "RB2") is blank for deep bench/waiver players,
        // but `slotName` (e.g. "RB") is reliably populated — use it for the
        // position, and only use positionRank for the numeric position rank.
        const position = row.slotName?.trim() || "UNK";
        const { positionRank } = parsePositionToken(row.positionRank ?? "");

        rows.push({
          fullName: `${row.firstName} ${row.lastName}`.trim(),
          team: row.teamName || null,
          byeWeek: row.byeWeek ? Number(row.byeWeek) : null,
          position,
          positionRank,
          rank: index + 1,
          raw: {
            underdogPlayerId: row.playerId,
            adp: row.adp,
            projectedPoints: row.projectedPoints ? Number(row.projectedPoints) : null,
            salary: row.salary ? Number(row.salary) : null,
          },
        });
      });

      return rows;
    },
  };
}
