import { useEffect, useState } from "react";
import {
  ArchiveIcon,
  BugIcon,
  DatabaseIcon,
  GlobeIcon,
  HexagonIcon,
  LayersIcon,
  Link2Icon,
  MailIcon,
  ScrollTextIcon,
  ServerIcon,
  Settings2Icon,
  ShieldCheckIcon,
  TerminalIcon,
  type LucideIcon,
} from "lucide-react";
import { StatusPill } from "@/components/lair/StatusBadge";
import { NAV_GROUPS, PAGE_META, type NavPage } from "@/data/lair";
import { cn } from "@/lib/utils";

const ICONS: Record<NavPage, LucideIcon> = {
  general: Settings2Icon,
  sites: GlobeIcon,
  php: LayersIcon,
  node: HexagonIcon,
  services: ServerIcon,
  databases: DatabaseIcon,
  certificates: ShieldCheckIcon,
  terminal: TerminalIcon,
  backups: ArchiveIcon,
  expose: Link2Icon,
  dumps: BugIcon,
  mail: MailIcon,
  logs: ScrollTextIcon,
};

const ICON_TONE: Record<NavPage, string> = {
  general: "text-slate-500 dark:text-slate-400",
  sites: "text-coral-500",
  php: "text-violet-500 dark:text-violet-400",
  node: "text-emerald-500 dark:text-emerald-400",
  services: "text-sky-500 dark:text-sky-400",
  databases: "text-amber-500 dark:text-amber-400",
  certificates: "text-teal-500 dark:text-teal-400",
  terminal: "text-rose-500 dark:text-rose-400",
  backups: "text-indigo-500 dark:text-indigo-400",
  expose: "text-fuchsia-500 dark:text-fuchsia-400",
  dumps: "text-orange-500 dark:text-orange-400",
  mail: "text-cyan-500 dark:text-cyan-400",
  logs: "text-red-500 dark:text-red-400",
};

export function Sidebar({
  page,
  onNavigate,
  running,
  total,
}: {
  page: NavPage;
  onNavigate: (page: NavPage) => void;
  running: number;
  total: number;
}) {
  const [counts, setCounts] = useState({
    sites: 0,
    databases: 0,
    certificates: 0,
    backups: 0,
    mail: 0,
    errors: 0,
  });

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const [settings, backups, certificates, logs, mail] = await Promise.all([
          window.lair.settings.read(),
          window.lair.backups.list(),
          window.lair.caddy.certificates(),
          window.lair.runtime.events("log"),
          window.lair.mail.list(),
        ]);
        if (!alive) return;
        setCounts({
          sites: Array.isArray(settings.sites) ? settings.sites.length : 0,
          databases: Array.isArray(settings.dbConnections)
            ? settings.dbConnections.length
            : 0,
          certificates: certificates.certificates.length,
          backups: backups.length,
          mail: mail.length,
          errors: logs.filter((entry) => entry.level === "error").length,
        });
      } catch {
        // Los contadores quedan en cero si un backend no responde.
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 3000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  const badgeFor = (target: NavPage) => {
    if (target === "sites") return String(counts.sites);
    if (target === "services") return `${running}/${total}`;
    if (target === "databases") return String(counts.databases);
    if (target === "certificates") return String(counts.certificates);
    if (target === "backups") return String(counts.backups);
    return null;
  };
  const unreadMail = counts.mail;
  const errorCount = counts.errors;

  return (
    <aside className="lair-sidebar scrollbar-thin flex h-full w-[248px] shrink-0 flex-col border-r border-line bg-surface2">
      <div className="flex items-center gap-2.5 px-4 pt-5 pb-4 select-none [-webkit-app-region:drag]">
        <div className="grid size-8 shrink-0 place-items-center rounded-[9px] bg-coral-500 text-[14px] font-black tracking-[-0.04em] text-white">
          L
        </div>
        <div className="lair-sidebar-label leading-tight">
          <div className="text-[15px] font-extrabold tracking-tight">Lair</div>
          <div className="font-mono text-[10.5px] text-mute">v1.0.0</div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-3">
        {NAV_GROUPS.map((group, index) => (
          <div key={group.label}>
            {index > 0 ? <div className="mx-2 my-3 h-px bg-line" /> : null}
            <div className="lair-sidebar-label px-3 pb-1.5 pt-2 text-[10px] font-bold tracking-[0.14em] text-mute uppercase">
              {group.label}
            </div>
            {group.items.map((target) => {
              const Icon = ICONS[target];
              const active = page === target;
              const count = badgeFor(target);
              const live =
                (target === "dumps" || target === "logs") && target === page;
              return (
                <button
                  key={target}
                  type="button"
                  onClick={() => onNavigate(target)}
                  className={cn(
                    "group relative flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium transition-all duration-150",
                    active
                      ? "bg-coral-500/10 font-semibold text-accent-fg hover:bg-coral-500/15"
                      : "text-ink2 hover:bg-surface3 hover:text-ink",
                  )}
                >
                  <Icon
                    className={cn(
                      "size-4 shrink-0",
                      active ? "text-accent-fg" : ICON_TONE[target],
                    )}
                  />
                  <span className="lair-sidebar-label">{PAGE_META[target].label}</span>
                  <span className="lair-sidebar-meta ml-auto flex items-center gap-1.5">
                    {target === "mail" && unreadMail > 0 ? (
                      <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-coral-500 px-1 text-[10px] font-bold text-white">
                        {unreadMail}
                      </span>
                    ) : null}
                    {target === "logs" && errorCount > 0 ? (
                      <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-bad/15 px-1 text-[10px] font-bold text-bad">
                        {errorCount}
                      </span>
                    ) : null}
                    {count ? (
                      <span
                        className={cn(
                          "font-mono text-[10.5px]",
                          active ? "text-accent-fg" : "text-mute",
                        )}
                      >
                        {count}
                      </span>
                    ) : null}
                    {live ? (
                      <span className="size-1.5 rounded-full bg-ok pulse-dot" />
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="border-t border-line p-3">
        <button
          type="button"
          onClick={() => onNavigate("php")}
          className="flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg border border-line bg-surface3 px-2 transition hover:border-line-strong"
        >
          <span className="grid size-5 place-items-center rounded-[5px] bg-violet-500/15 font-mono text-[9px] font-bold text-violet-500">
            php
          </span>
          <span className="lair-sidebar-label font-mono text-[11.5px] font-semibold">PHP 8.4.14</span>
          <span className="lair-sidebar-meta ml-auto font-mono text-[10.5px] text-mute">.test</span>
        </button>
        <div className="lair-sidebar-label px-1 pt-2.5">
          <StatusPill tone={running === total ? "ok" : "warn"} live>
            {running === total
              ? "All systems operational"
              : `${total - running} service${total - running === 1 ? "" : "s"} stopped`}
          </StatusPill>
        </div>
      </div>
    </aside>
  );
}

