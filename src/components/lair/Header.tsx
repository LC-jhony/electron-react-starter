import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { CommandIcon, MoonIcon, SunIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/lair/StatusBadge";
import { PAGE_META, type NavPage } from "@/data/lair";
import { cn } from "@/lib/utils";

function Clock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const date = now.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const time = now.toTimeString().slice(0, 5);

  return (
    <span className="hidden font-mono text-[11px] text-mute lg:inline">
      {date} · {time}
    </span>
  );
}

export function Header({
  page,
  running,
  total,
  onNavigate,
  onOpenPalette,
}: {
  page: NavPage;
  running: number;
  total: number;
  onNavigate: (page: NavPage) => void;
  onOpenPalette: () => void;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";

  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-surface/80 pr-[140px] pl-4 backdrop-blur-xl [-webkit-app-region:drag]">
      <div className="flex items-center gap-2">
        <span className="mr-1 text-[13.5px] font-bold tracking-tight">Lair</span>
        <span className="hidden text-[12px] font-medium text-mute sm:inline">
          / {PAGE_META[page].label}
        </span>
      </div>

      <div className="flex-1" />

      <div className="flex items-center gap-2 [-webkit-app-region:no-drag]">
      <button
        type="button"
        onClick={() => onNavigate("services")}
        className="hidden h-7 cursor-pointer items-center gap-2 rounded-full border border-line bg-surface2 px-3 text-[12px] font-medium text-ink2 transition hover:border-line-strong sm:inline-flex"
      >
        <StatusPill
          tone={running === total ? "ok" : running === 0 ? "bad" : "warn"}
          live
        >
          {running}/{total} services running
        </StatusPill>
      </button>

      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Toggle theme"
        onClick={() => setTheme(dark ? "light" : "dark")}
      >
        {dark ? <MoonIcon /> : <SunIcon />}
      </Button>

      <Button
        variant="outline"
        size="sm"
        className="hidden gap-2 rounded-full sm:inline-flex"
        aria-label="Command palette"
        onClick={onOpenPalette}
      >
        <CommandIcon data-icon="inline-start" />
        <span className="font-mono text-[11px] font-semibold">K</span>
      </Button>

      <Clock />
      </div>
    </header>
  );
}

export function BackdropGlow({ className }: { className?: string }) {
  return (
    <div className={cn("pointer-events-none fixed inset-0 z-0", className)}>
      <div className="absolute -top-48 right-[-8%] size-[620px] rounded-full bg-coral-500/[0.06] blur-[130px]" />
      <div className="absolute bottom-[-22%] left-[-8%] size-[520px] rounded-full bg-pro/[0.04] blur-[130px]" />
      <div className="noise absolute inset-0" />
    </div>
  );
}
