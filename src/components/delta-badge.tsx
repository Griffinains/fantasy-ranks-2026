export function DeltaBadge({ delta }: { delta: number | null }) {
  if (delta === null) {
    return <span className="text-neutral-400">—</span>;
  }
  const rounded = Math.round(delta);
  if (rounded === 0) {
    return <span className="text-neutral-400">–</span>;
  }
  const isUp = rounded > 0;
  return (
    <span
      className={
        isUp
          ? "font-medium text-emerald-600 dark:text-emerald-400"
          : "font-medium text-red-600 dark:text-red-400"
      }
    >
      {isUp ? "▲" : "▼"} {Math.abs(rounded)}
    </span>
  );
}
