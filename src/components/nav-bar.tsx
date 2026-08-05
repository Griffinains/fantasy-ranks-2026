import Link from "next/link";
import { auth } from "@/auth";
import { logoutAction } from "@/actions/logout-action";

export async function NavBar() {
  const session = await auth();

  return (
    <header className="border-b border-neutral-200 dark:border-neutral-800">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link href="/rankings/base" className="font-semibold">
          🏈 Fantasy Rankings Hub
        </Link>
        <nav className="flex flex-wrap items-center gap-4 text-sm">
          <Link href="/rankings/base" className="hover:underline">
            Base
          </Link>
          <Link href="/rankings/consensus" className="hover:underline">
            Consensus
          </Link>
          <Link href="/rankings/players" className="hover:underline">
            Individuals
          </Link>
          {session?.user && (
            <Link href="/rankings/mine" className="hover:underline">
              My Rankings
            </Link>
          )}
          {session?.user ? (
            <form action={logoutAction}>
              <button
                type="submit"
                className="text-neutral-500 hover:underline dark:text-neutral-400"
              >
                Log out ({session.user.name})
              </button>
            </form>
          ) : (
            <Link href="/login" className="hover:underline">
              Log in
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
