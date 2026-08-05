export type NormalizedRankingRow = {
  fullName: string;
  team: string | null;
  byeWeek: number | null;
  position: string; // QB, RB, WR, TE, K, DST
  positionRank: number | null;
  rank: number;
  raw: Record<string, unknown>;
};

export interface RankingImportAdapter {
  sourceName: string;
  sourceKind: "external" | "base";
  parse(fileContents: string): NormalizedRankingRow[];
}
