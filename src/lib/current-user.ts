import { auth } from "@/auth";
import { getOrCreateDefaultGroup } from "@/lib/default-group";

export type CurrentUserContext = {
  userId: number;
  username: string;
  displayName: string;
  groupId: number;
};

export async function getCurrentUserContext(): Promise<CurrentUserContext | null> {
  const session = await auth();
  if (!session?.user?.id) return null;

  const group = await getOrCreateDefaultGroup();

  return {
    userId: Number(session.user.id),
    username: session.user.username,
    displayName: session.user.name ?? session.user.username,
    groupId: group.id,
  };
}
