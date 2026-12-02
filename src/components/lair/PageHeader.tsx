export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="mb-1.5 text-[10px] font-bold tracking-[0.16em] text-accent-fg uppercase">
          {eyebrow}
        </div>
        <h1 className="text-[26px] leading-none font-bold tracking-tight">{title}</h1>
        <p className="mt-2 max-w-[620px] text-[13px] leading-relaxed text-mute">{description}</p>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
