import type { ReactNode } from "react";

export type RankingsTableRow = {
  key: string | number;
  rank: number | string;
  fullName: string;
  position: string;
  nflTeam: string | null;
  byeWeek: number | null;
  extraCell?: ReactNode;
};

export function RankingsTable({
  rows,
  extraColumnLabel,
}: {
  rows: RankingsTableRow[];
  extraColumnLabel?: string;
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-md border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-500 dark:border-neutral-700">
        No rankings to show yet.
      </p>
    );
  }

  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr className="border-b border-neutral-200 text-left text-neutral-500 dark:border-neutral-800">
          <th className="py-2 pr-3 font-medium">#</th>
          <th className="py-2 pr-3 font-medium">Player</th>
          <th className="py-2 pr-3 font-medium">Pos</th>
          <th className="py-2 pr-3 font-medium">Team</th>
          <th className="py-2 pr-3 font-medium">Bye</th>
          {extraColumnLabel && (
            <th className="py-2 pr-3 font-medium">{extraColumnLabel}</th>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr
            key={row.key}
            className="border-b border-neutral-100 dark:border-neutral-900"
          >
            <td className="py-2 pr-3 font-medium">{row.rank}</td>
            <td className="py-2 pr-3">{row.fullName}</td>
            <td className="py-2 pr-3">{row.position}</td>
            <td className="py-2 pr-3">{row.nflTeam ?? "—"}</td>
            <td className="py-2 pr-3">{row.byeWeek ?? "—"}</td>
            {extraColumnLabel && (
              <td className="py-2 pr-3">{row.extraCell}</td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
