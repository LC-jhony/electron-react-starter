import { Badge } from "@/components/ui/badge";
import type { Tone } from "@/data/lair";
import { cn } from "@/lib/utils";
import { toneBadge, toneDot, toneText } from "./tones";

export function StatusBadge({
  children,
  tone = "mute",
  className,
}: {
  children: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn("h-[19px] px-2 text-[10.5px] font-semibold", toneBadge[tone], className)}
    >
      {children}
    </Badge>
  );
}

export function StatusPill({
  tone = "mute",
  children,
  live = false,
}: {
  tone?: Tone;
  children: React.ReactNode;
  live?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[11px] font-semibold", toneText[tone])}>
      <span className={cn("size-1.5 rounded-full", toneDot[tone], live && "pulse-dot")} />
      {children}
    </span>
  );
}
