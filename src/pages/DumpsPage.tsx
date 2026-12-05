import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ActivityIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CopyIcon,
  PauseIcon,
  PlayIcon,
  SearchIcon,
  Trash2Icon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { PageHeader } from "@/components/lair/PageHeader";
import { StatTile } from "@/components/lair/StatTile";
import { StatusBadge } from "@/components/lair/StatusBadge";
import type { Dump, DumpKind } from "@/data/lair";
import { cn } from "@/lib/utils";

const KINDS: { id: "all" | DumpKind; label: string }[] = [
  { id: "all", label: "All" },
  { id: "dump", label: "dump() / dd()" },
  { id: "sql", label: "SQL" },
  { id: "http", label: "HTTP" },
];

const KIND_STYLE: Record<DumpKind, { label: string; tone: string }> = {
  http: { label: "HTTP", tone: "border-ok/25 bg-ok/10 text-ok" },
  sql: { label: "SQL", tone: "border-info/25 bg-info/10 text-info" },
  dump: { label: "DUMP", tone: "border-warn/25 bg-warn/10 text-warn" },
};



function asDump(event: LairRuntimeEvent): Dump {
  return {
    id: event.id,
    type: event.kind === "log" ? "dump" : event.kind,
    project: event.source,
    time: event.time,
    summary: event.summary,
    meta: event.level.toUpperCase(),
    detail: event.detail,
  };
}

export function DumpsPage() {
  const [events, setEvents] = useState<LairRuntimeEvent[]>([]);
  const [kind, setKind] = useState<"all" | DumpKind>("all");
  const [project, setProject] = useState("all");
  const [query, setQuery] = useState("");
  const [live, setLive] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [capture, setCapture] = useState("");

  const items = useMemo(() => events.map(asDump), [events]);
  const PROJECT_LABELS = useMemo<Record<string, string>>(
    () =>
      Object.fromEntries([
        ["all", "All projects"],
        ...[...new Set(items.map((item) => item.project))].map((name) => [name, name]),
      ]),
    [items],
  );

  const refresh = async () => {
    const [dumps, sql, http] = await Promise.all([
      window.lair.runtime.events("dump"),
      window.lair.runtime.events("sql"),
      window.lair.runtime.events("http"),
    ]);
    setEvents([...dumps, ...sql, ...http].sort((a, b) => b.id.localeCompare(a.id)));
  };

  useEffect(() => {
    void refresh();
    if (!live) return;
    const timer = window.setInterval(() => void refresh(), 1500);
    return () => window.clearInterval(timer);
  }, [live]);

  const captureDump = async () => {
    const summary = capture.trim();
    if (!summary) {
      toast.warning("Escribe algo para capturar.");
      return;
    }
    await window.lair.runtime.push({
      kind: "dump",
      source: project === "all" ? "local" : project,
      summary,
      detail: "Captured from Lair",
      level: "info",
    });
    setCapture("");
    await refresh();
    toast.success("Dump capturado.");
  };

  const filtered = useMemo(
    () =>
      items.filter(
        (item) =>
          (kind === "all" || item.type === kind) &&
          (project === "all" || item.project === project) &&
          (!query.trim() ||
            `${item.summary} ${item.detail}`
              .toLowerCase()
              .includes(query.trim().toLowerCase())),
      ),
    [items, kind, project, query],
  );

  const byProject = useMemo(() => {
    const counts = new Map<string, number>();
    items.forEach((item) =>
      counts.set(item.project, (counts.get(item.project) ?? 0) + 1),
    );
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [items]);

  const maxProject = Math.max(1, ...byProject.map(([, count]) => count));
  const barColors = ["bg-coral-500", "bg-info", "bg-ok", "bg-pro", "bg-warn"];

  return (
    <>
      <PageHeader
        eyebrow="Debug"
        title="Dumps & Insights"
        description="dump(), dd(), SQL queries and HTTP requests — captured without ever touching your browser responses."
        actions={
          <>
            <Button variant={live ? "default" : "outline"} onClick={() => setLive(!live)}>
              {live ? (
                <PauseIcon data-icon="inline-start" />
              ) : (
                <PlayIcon data-icon="inline-start" />
              )}
              {live ? "Live" : "Paused"}
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                void (async () => {
                  await Promise.all([
                    window.lair.runtime.clear("dump"),
                    window.lair.runtime.clear("sql"),
                    window.lair.runtime.clear("http"),
                  ]);
                  setEvents([]);
                  toast.warning("Dumps cleared.");
                })();
              }}
            >
              <Trash2Icon data-icon="inline-start" />
              Clear history
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <StatTile label="Captured" value={String(items.length)} />
        <StatTile
          label="dump() / dd()"
          value={String(items.filter((item) => item.type === "dump").length)}
        />
        <StatTile
          label="SQL queries"
          value={String(items.filter((item) => item.type === "sql").length)}
        />
        <StatTile
          label="HTTP requests"
          value={String(items.filter((item) => item.type === "http").length)}
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-mute" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search dumps, queries, paths…"
            className="h-9 pl-9"
            aria-label="Search dumps"
          />
        </div>
        <Input
          value={capture}
          onChange={(event) => setCapture(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") void captureDump();
          }}
          placeholder="Capture a dump…"
          className="h-9 w-56 font-mono text-[11.5px]"
          aria-label="Capture dump"
        />
        <Button variant="outline" size="sm" onClick={() => void captureDump()}>
          Capture
        </Button>
        <Select
          value={project}
          onValueChange={(value) => setProject(String(value))}
          items={PROJECT_LABELS}
        >
          <SelectTrigger className="h-9 w-48" aria-label="Filter by project">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="all">All projects</SelectItem>
              {Object.entries(PROJECT_LABELS)
                .filter(([value]) => value !== "all")
                .map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        {KINDS.map((item) => (
          <Button
            key={item.id}
            variant="ghost"
            size="sm"
            onClick={() => setKind(item.id)}
            className={cn(
              "rounded-full border",
              kind === item.id
                ? "border-coral-500/40 bg-coral-500/10 text-accent-fg hover:bg-coral-500/15 hover:text-accent-fg"
                : "border-line text-mute hover:text-ink",
            )}
          >
            {item.label}
          </Button>
        ))}
      </div>

      <div className="grid items-start gap-4 md:grid-cols-[1fr_280px]">
        <Card className="gap-0 overflow-hidden p-0">
          <div className="flex items-center gap-2 border-b border-line bg-surface2 px-4 py-2.5">
            <span
              className={cn(
                "size-1.5 rounded-full bg-warn",
                live && "pulse-dot",
                !live && "opacity-20",
              )}
            />
            <span className="text-[12px] font-semibold">Chronological feed</span>
            <span className="ml-auto font-mono text-[11px] text-mute">
              {filtered.length} of {items.length} events
            </span>
          </div>

          <div className="h-[calc(100vh-390px)] min-h-[380px] space-y-2 overflow-y-auto p-3 scrollbar-thin">
            {filtered.length === 0 ? (
              <Empty className="border-0 py-14">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <SearchIcon />
                  </EmptyMedia>
                  <EmptyTitle>No dumps captured</EmptyTitle>
                  <EmptyDescription>
                    Call dump() or dd() in any project — output lands here, never in
                    your browser.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              filtered.map((item) => {
                const open = openId === item.id;
                const style = KIND_STYLE[item.type];
                return (
                  <div
                    key={item.id}
                    className="cursor-pointer rounded-lg border border-line bg-surface2 transition hover:border-line-strong"
                    onClick={() => setOpenId(open ? null : item.id)}
                  >
                    <div className="flex items-center gap-2.5 px-3 py-2.5">
                      <span
                        className={cn(
                          "shrink-0 rounded border px-1.5 py-0.5 text-[9.5px] font-extrabold tracking-wider",
                          style.tone,
                        )}
                      >
                        {style.label}
                      </span>
                      <span className="flex-1 truncate text-[12.5px] font-medium">
                        {item.summary}
                      </span>
                      <span className="shrink-0 font-mono text-[10.5px] text-mute">
                        {item.time}
                      </span>
                      {open ? (
                        <ChevronDownIcon className="size-3.5 shrink-0 text-mute" />
                      ) : (
                        <ChevronRightIcon className="size-3.5 shrink-0 text-mute" />
                      )}
                    </div>
                    <div className="-mt-1 truncate px-3 pb-2 font-mono text-[10.5px] text-mute">
                      {item.project}.test · {item.meta}
                    </div>
                    {open ? (
                      <div className="px-3 pb-3">
                        <pre className="overflow-x-auto rounded-md border border-line bg-surface3 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap">
                          {item.detail}
                        </pre>
                        <div className="mt-2 flex justify-end">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={(event) => {
                              event.stopPropagation();
                              void navigator.clipboard.writeText(item.detail);
                              toast.success("Copied to clipboard.");
                            }}
                          >
                            <CopyIcon data-icon="inline-start" />
                            Copy payload
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        </Card>

        <Card className="p-5 md:sticky md:top-0">
          <div className="mb-4 flex items-center gap-2 text-[13.5px] font-semibold">
            <ActivityIcon className="size-4 text-accent-fg" />
            Activity
          </div>
          <div className="mb-2.5 text-[10px] font-semibold tracking-wider text-mute uppercase">
            By project
          </div>
          {byProject.length === 0 ? (
            <div className="mb-3 text-[12px] text-mute">No events yet.</div>
          ) : (
            byProject.map(([name, count], index) => (
              <div key={name} className="mb-3">
                <div className="mb-1 flex justify-between text-[11.5px]">
                  <span className="truncate font-mono">{name}</span>
                  <span className="font-mono text-mute">{count}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface3">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-500",
                      barColors[index % barColors.length],
                    )}
                    style={{ width: `${(count / maxProject) * 100}%` }}
                  />
                </div>
              </div>
            ))
          )}

          <div className="my-4 h-px bg-line" />

          <div className="mb-2 text-[10px] font-semibold tracking-wider text-mute uppercase">
            By type
          </div>
          {(
            [
              ["dump", "DUMP", "bg-warn"],
              ["sql", "SQL", "bg-info"],
              ["http", "HTTP", "bg-ok"],
            ] as const
          ).map(([type, label, color]) => (
            <div key={type} className="flex items-center gap-2 py-1.5">
              <span className={cn("size-2 rounded-sm", color)} />
              <span className="flex-1 text-[12px] font-medium">{label}</span>
              <span className="font-mono text-[12px] text-mute">
                {items.filter((item) => item.type === type).length}
              </span>
            </div>
          ))}

          {live ? (
            <div className="mt-4 flex items-center gap-1.5 text-[11px] text-mute">
              <StatusBadge tone="ok">Live</StatusBadge>
              streaming captures
            </div>
          ) : null}
        </Card>
      </div>
    </>
  );
}
