export function StatTile({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={"rounded-xl border border-line bg-surface2 px-3.5 py-3 " + (className ?? "")}>
      <div className="text-[10px] font-semibold tracking-wider text-mute uppercase">{label}</div>
      <div className="mt-1 truncate font-mono text-[14px] font-semibold">{value}</div>
    </div>
  );
}
