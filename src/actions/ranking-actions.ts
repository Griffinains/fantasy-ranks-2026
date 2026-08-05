"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import { getCurrentUserContext } from "@/lib/current-user";

const SaveRankingsSchema = z.object({
  rankingSetId: z.number().int().positive(),
  orderedPlayerIds: z.array(z.number().int().positive()).min(1),
});

export type SaveRankingsResult = { success: boolean; error?: string };

export async function saveUserRankingsAction(
  rankingSetId: number,
  orderedPlayerIds: number[]
): Promise<SaveRankingsResult> {
  const parsed = SaveRankingsSchema.safeParse({
    rankingSetId,
    orderedPlayerIds,
  });
  if (!parsed.success) {
    return { success: false, error: "Invalid ranking data." };
  }

  const context = await getCurrentUserContext();
  if (!context) {
    return { success: false, error: "You must be logged in." };
  }

  // A single bulk "UPDATE ... FROM (VALUES ...)" round-trip, rather than one
  // updateMany() per player. With a few hundred players, hundreds of
  // sequential round-trips to a remote DB blow past Prisma's default 5s
  // interactive transaction timeout — this does the whole reorder in one
  // network round-trip regardless of list size.
  const values = parsed.data.orderedPlayerIds.map(
    (playerId, index) => Prisma.sql`(${playerId}::int, ${index + 1}::int)`
  );

  await prisma.$executeRaw`
    UPDATE user_rankings AS ur
    SET rank = data.rank
    FROM (VALUES ${Prisma.join(values)}) AS data(player_id, rank)
    WHERE ur.user_id = ${context.userId}
      AND ur.group_id = ${context.groupId}
      AND ur.ranking_set_id = ${parsed.data.rankingSetId}
      AND ur.player_id = data.player_id
  `;

  revalidatePath("/rankings/consensus");
  revalidatePath("/rankings/mine");
  revalidatePath(`/rankings/players/${context.username}`);

  return { success: true };
}
