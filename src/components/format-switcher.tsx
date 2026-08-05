import Link from "next/link";
import { RANKING_FORMATS, type RankingFormat } from "@/lib/rankings";

const FORMAT_LABELS: Record<RankingFormat, string> = {
  half_ppr: "Half-PPR",
  ppr: "PPR",
};

export function FormatSwitcher({
  basePath,
  activeFormat,
  extraQuery = "",
}: {
  basePath: string;
  activeFormat: RankingFormat;
  extraQuery?: string;
}) {
  return (
    <div className="mb-4 flex gap-2">
      {RANKING_FORMATS.map((format) => (
        <Link
          key={format}
          href={`${basePath}?format=${format}${extraQuery}`}
          className={`rounded-full px-3 py-1 text-sm transition ${
            format === activeFormat
              ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
              : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300"
          }`}
        >
          {FORMAT_LABELS[format]}
        </Link>
      ))}
    </div>
  );
}
