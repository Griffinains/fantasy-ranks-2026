import Papa from "papaparse";
import type { NormalizedRankingRow, RankingImportAdapter } from "./types";
import { parsePositionToken } from "./position";

// "Bijan Robinson   ATL (11)" -> name / team / bye
const PLAYER_BYE_PATTERN = /^(.+?)\s{2,}([A-Z]{1,3})\s\((\d+)\)$/;
// "Las Vegas Raiders DST   (13)" -> team name doubles as player name
const DST_PLAYER_BYE_PATTERN = /^(.+?)\s+DST\s{2,}\((\d+)\)$/;

const KNOWN_COLUMNS = new Set(["Rank", "Player (Bye)", "POS", "AVG", "Real-Time"]);

function parseCell(value: string | undefined): number | null {
  if (value === undefined) return null;
  const trimmed = value.trim();
  if (trimmed === "" || trimmed === "\u2014" /* em dash */) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

/**
 * Handles FantasyPros-style wide consensus exports:
 * Rank, Player (Bye), POS, <Site1>, <Site2>, ..., AVG, Real-Time
 *
 * These files are themselves a multi-expert consensus (you choose which
 * sites feed the AVG when exporting), not a single platform's proprietary
 * ranking — see PROJECT_PLAN.md §3.1.
 */
export function createFantasyProsAdapter(sourceName: string): RankingImportAdapter {
  return {
    sourceName,
    sourceKind: "external",
    parse(fileContents: string): NormalizedRankingRow[] {
      const { data } = Papa.parse<Record<string, string>>(fileContents, {
        header: true,
        skipEmptyLines: true,
      });

      const rows: NormalizedRankingRow[] = [];

      for (const row of data) {
        const rankRaw = row["Rank"];
        const playerBye = row["Player (Bye)"];
        const posToken = row["POS"];
        if (!rankRaw || !playerBye || !posToken) continue;

        const { position, positionRank } = parsePositionToken(posToken);

        let fullName: string;
        let team: string | null;
        let byeWeek: number | null;

        const trimmedPlayerBye = playerBye.trim();
        if (position === "DST") {
          const match = DST_PLAYER_BYE_PATTERN.exec(trimmedPlayerBye);
          if (!match) continue;
          fullName = match[1].trim();
          team = fullName; // defenses: team name is the player name
          byeWeek = Number(match[2]);
        } else {
          const match = PLAYER_BYE_PATTERN.exec(trimmedPlayerBye);
          if (match) {
            fullName = match[1].trim();
            team = match[2];
            byeWeek = Number(match[3]);
          } else {
            // Free agents / unrostered players have no "  TEAM (Bye)" suffix
            // at all — just the plain name. Still a real, rankable player.
            fullName = trimmedPlayerBye;
            team = null;
            byeWeek = null;
          }
        }

        const raw: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(row)) {
          if (KNOWN_COLUMNS.has(key)) continue;
          raw[key] = parseCell(value);
        }
        raw.avg = parseCell(row["AVG"]);
        raw.realTime = parseCell(row["Real-Time"]);

        rows.push({
          fullName,
          team,
          byeWeek,
          position,
          positionRank,
          rank: Number(rankRaw),
          raw,
        });
      }

      return rows;
    },
  };
}
