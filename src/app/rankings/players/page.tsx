import Link from "next/link";
import { getGroupMembers } from "@/lib/rankings";
import { getOrCreateDefaultGroup } from "@/lib/default-group";

export default async function IndividualsIndexPage() {
  const group = await getOrCreateDefaultGroup();
  const members = await getGroupMembers(group.id);

  return (
    <div>
      <h1 className="mb-1 text-2xl font-semibold">Individual Rankings</h1>
      <p className="mb-4 text-sm text-neutral-500">
        Pick a friend to see their board.
      </p>
      {members.length === 0 ? (
        <p className="rounded-md border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-500 dark:border-neutral-700">
          Nobody has signed up yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {members.map((member) => (
            <li key={member.id}>
              <Link
                href={`/rankings/players/${member.username}`}
                className="block rounded-md border border-neutral-200 px-4 py-3 text-sm hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900"
              >
                {member.displayName}{" "}
                <span className="text-neutral-400">@{member.username}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
