import { prisma } from "@/lib/prisma";
import { DEFAULT_GROUP_NAME } from "@/lib/constants";

/**
 * v1 has exactly one friend group. Every sign-up auto-joins it.
 * Created lazily on first use so no manual seed step is required.
 */
export async function getOrCreateDefaultGroup() {
  const existing = await prisma.group.findFirst({
    where: { name: DEFAULT_GROUP_NAME },
  });
  if (existing) return existing;

  return prisma.group.create({
    data: { name: DEFAULT_GROUP_NAME },
  });
}
