import { readFileSync } from "node:fs";
import path from "node:path";
import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { createFantasyProsAdapter } from "../src/lib/importers/fantasy-pros-adapter";
import { createUnderdogAdapter } from "../src/lib/importers/underdog-adapter";
import { PlayerResolver } from "../src/lib/importers/player-resolver";
import type { RankingImportAdapter } from "../src/lib/importers/types";
import type { Prisma } from "../src/generated/prisma/client";

const SEASON = 2026;
const PROJECT_ROOT = path.join(process.cwd());

type RankingSetInput = {
  season: number;
  format: string;
  rankingType: string;
  label: string;
};

type ImportJob = {
  filePath: string;
  adapter: RankingImportAdapter;
  rankingSet: RankingSetInput;
  promoteToBase: boolean;
};

const jobs: ImportJob[] = [
  {
    filePath: path.join(PROJECT_ROOT, "HPPR_Including_Yahoo.csv"),
    adapter: createFantasyProsAdapter(
      "FantasyPros Consensus (Half-PPR, incl. Yahoo)"
    ),
    rankingSet: {
      season: SEASON,
      format: "half_ppr",
      rankingType: "redraft",
      label: `${SEASON} Half-PPR Redraft`,
    },
    promoteToBase: true,
  },
  {
    filePath: path.join(PROJECT_ROOT, "PPR_Including_ESPN_and_Sleeper.csv"),
    adapter: createFantasyProsAdapter(
      "FantasyPros Consensus (PPR, incl. ESPN/Sleeper)"
    ),
    rankingSet: {
      season: SEASON,
      format: "ppr",
      rankingType: "redraft",
      label: `${SEASON} PPR Redraft`,
    },
    promoteToBase: true,
  },
  {
    filePath: path.join(
      PROJECT_ROOT,
      "rankings-a9c04e81-1ace-4b16-a31d-4c725a47f16f-ccf300b0-9197-5951-bd96-cba84ad71e86 (4).csv"
    ),
    adapter: createUnderdogAdapter("Underdog ADP"),
    rankingSet: {
      season: SEASON,
      format: "ppr",
      rankingType: "redraft",
      label: `${SEASON} PPR Redraft`,
    },
    promoteToBase: false,
  },
];

async function main() {
  const resolver = new PlayerResolver();
  await resolver.preload();

  for (const job of jobs) {
    console.log(
      `Importing "${job.adapter.sourceName}" from ${path.basename(job.filePath)}...`
    );

    const fileContents = readFileSync(job.filePath, "utf-8");
    const rows = job.adapter.parse(fileContents);

    const rankingSet = await prisma.rankingSet.upsert({
      where: {
        season_format_rankingType: {
          season: job.rankingSet.season,
          format: job.rankingSet.format,
          rankingType: job.rankingSet.rankingType,
        },
      },
      update: {},
      create: job.rankingSet,
    });

    const source = await prisma.source.upsert({
      where: { name: job.adapter.sourceName },
      update: {},
      create: { name: job.adapter.sourceName, kind: job.adapter.sourceKind },
    });

    for (const row of rows) {
      const playerId = await resolver.resolve(row);
      const raw = row.raw as Prisma.InputJsonValue;

      await prisma.sourceRanking.upsert({
        where: {
          sourceId_rankingSetId_playerId: {
            sourceId: source.id,
            rankingSetId: rankingSet.id,
            playerId,
          },
        },
        update: { rank: row.rank, raw },
        create: {
          sourceId: source.id,
          rankingSetId: rankingSet.id,
          playerId,
          rank: row.rank,
          raw,
        },
      });

      if (job.promoteToBase) {
        await prisma.baseRanking.upsert({
          where: {
            rankingSetId_playerId: { rankingSetId: rankingSet.id, playerId },
          },
          update: { rank: row.rank },
          create: { rankingSetId: rankingSet.id, playerId, rank: row.rank },
        });
      }
    }

    console.log(`  -> imported ${rows.length} rows`);
  }

  console.log("Seed complete.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
