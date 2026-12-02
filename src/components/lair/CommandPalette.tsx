import { useEffect, useState } from "react";
import { SearchIcon } from "lucide-react";
import {
  BugIcon,
  ArchiveIcon,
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
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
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

const ALL_PAGES = NAV_GROUPS.flatMap((group) => group.items);

export function CommandPalette({
  open,
  onOpenChange,
  onNavigate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigate: (page: NavPage) => void;
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const items = ALL_PAGES.filter((page) =>
    !query.trim() ||
    `go to ${PAGE_META[page].label}`.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-[12vh] max-w-[560px] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-[560px]"
      >
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
          <SearchIcon className="size-4 text-mute" />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Type a command or search…"
            autoComplete="off"
            aria-label="Search commands"
            className="flex-1 bg-transparent text-[15px] outline-none placeholder:text-mute"
          />
          <kbd className="rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-mute">
            esc
          </kbd>
        </div>
        <div className="max-h-[340px] overflow-y-auto p-2 scrollbar-thin">
          {items.length === 0 ? (
            <div className="p-4 text-center text-[12.5px] text-mute">No matches</div>
          ) : (
            items.map((page) => {
              const Icon = ICONS[page];
              return (
                <button
                  key={page}
                  type="button"
                  onClick={() => {
                    onNavigate(page);
                    onOpenChange(false);
                  }}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left transition hover:bg-surface3",
                  )}
                >
                  <Icon className="size-4 text-mute" />
                  <span className="text-[13px] font-medium">
                    Go to {PAGE_META[page].label}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
