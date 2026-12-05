import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowDownToLineIcon, PauseIcon, PlayIcon, SearchIcon, Trash2Icon } from "lucide-react";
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
import { PageHeader } from "@/components/lair/PageHeader";
import { StatTile } from "@/components/lair/StatTile";
import { StatusPill } from "@/components/lair/StatusBadge";
import type { LogLevel } from "@/data/lair";
import { cn } from "@/lib/utils";

const LEVELS = [
  { id: "all", label: "All" },
  { id: "debug", label: "DEBUG" },
  { id: "info", label: "INFO" },
  { id: "warning", label: "WARNING" },
  { id: "error", label: "ERROR" },
] as const;

type LevelFilter = (typeof LEVELS)[number]["id"];

const LEVEL_COLOR: Record<LogLevel, string> = {
  debug: "#8B8896",
  info: "#60A5FA",
  warning: "#FBBF24",
  error: "#F87171",
};



export function LogsPage() {
  const [entries, setEntries] = useState<LairRuntimeEvent[]>([]);
  const [level, setLevel] = useState<LevelFilter>("all");
  const [project, setProject] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [live, setLive] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);

  const refresh = async () => setEntries(await window.lair.runtime.events("log"));

  useEffect(() => {
    void refresh();
    if (!live) return;
    const timer = window.setInterval(() => void refresh(), 1500);
    return () => window.clearInterval(timer);
  }, [live]);

  const PROJECT_LABELS = useMemo<Record<string, string>>(
    () =>
      Object.fromEntries([
        ["all", "All projects"],
        ...[...new Set(entries.map((entry) => entry.source))].map((name) => [name, name]),
      ]),
    [entries],
  );

  const filtered = useMemo(
    () =>
      entries.filter(
        (entry) =>
          (level === "all" || entry.level === level) &&
          (project === "all" || entry.source === project) &&
          (!query.trim() ||
            entry.summary.toLowerCase().includes(query.trim().toLowerCase())),
      ),
    [entries, level, project, query],
  );

  const errors = entries.filter((entry) => entry.level === "error").length;
  const warnings = entries.filter((entry) => entry.level === "warning").length;

  return (
    <>
      <PageHeader
        eyebrow="Debug"
        title="Logs"
        description="Live tail of laravel.log across every project, with instant level filtering."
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
                void window.lair.runtime.clear("log").then(() => {
                  setEntries([]);
                  toast.warning("Log cleared.");
                });
              }}
            >
              <Trash2Icon data-icon="inline-start" />
              Clear log
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <StatTile label="Lines" value={String(entries.length)} />
        <StatTile label="Errors" value={String(errors)} />
        <StatTile label="Warnings" value={String(warnings)} />
        <StatTile
          label="Projects"
          value={String(new Set(entries.map((entry) => entry.source)).size)}
        />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-mute" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search log lines…"
            className="h-9 pl-9"
            aria-label="Search log lines"
          />
        </div>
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
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setLive(true);
            setLevel("all");
            setProject("all");
            setQuery("");
            toast.success("Following tail.");
          }}
          className="rounded-full border border-coral-500/40 bg-coral-500/10 text-accent-fg"
        >
          <ArrowDownToLineIcon data-icon="inline-start" />
          Follow tail
        </Button>
        {LEVELS.map((item) => (
          <Button
            key={item.id}
            variant="ghost"
            size="sm"
            onClick={() => setLevel(item.id)}
            className={cn(
              "rounded-full border font-mono text-[11px]",
              level === item.id
                ? "border-coral-500/40 bg-coral-500/10 text-accent-fg hover:bg-coral-500/15 hover:text-accent-fg"
                : "border-line text-mute hover:text-ink",
            )}
          >
            {item.label}
          </Button>
        ))}
      </div>

      <Card className="gap-0 overflow-hidden p-0">
        <div className="flex items-center gap-2 border-b border-line bg-surface2 px-4 py-2.5">
          <span className="size-1.5 rounded-full bg-bad pulse-dot" />
          <span className="truncate font-mono text-[12px] font-semibold">
            lair://runtime · terminal · caddy · smtp
          </span>
          <span className="ml-auto shrink-0 font-mono text-[11px] text-mute">
            {filtered.length} of {entries.length} lines
          </span>
        </div>

        <div
          className="console-scroll h-[calc(100vh-390px)] min-h-[360px] overflow-y-auto p-4 font-mono text-[11.5px] leading-[1.9]"
          style={{ background: "#0C0B10" }}
        >
          {filtered.length === 0 ? (
            <div className="py-12 text-center" style={{ color: "#6B6875" }}>
              No log entries match the current filters.
            </div>
          ) : (
            filtered.map((entry) => {
              const open = expanded === entry.id;
              return (
                <div key={entry.id}>
                  <button
                    type="button"
                    disabled={!entry.detail}
                    onClick={() => setExpanded(open ? null : entry.id)}
                    className="flex w-full gap-2.5 rounded px-1 text-left hover:bg-white/[0.04]"
                  >
                    <span className="shrink-0" style={{ color: "#6B6875" }}>
                      {entry.time}
                    </span>
                    <span
                      className="w-[62px] shrink-0 font-bold"
                      style={{ color: LEVEL_COLOR[entry.level] }}
                    >
                      {entry.level.toUpperCase()}
                    </span>
                    <span
                      className="hidden shrink-0 sm:inline"
                      style={{ color: "#A78BFA" }}
                    >
                      {entry.source}
                    </span>
                    <span className="flex-1 break-all" style={{ color: "#E8E6EE" }}>
                      {entry.summary}
                    </span>
                  </button>
                  {open && entry.detail ? (
                    <pre
                      className="my-1 ml-[74px] rounded p-2.5 text-[10.5px] leading-relaxed whitespace-pre-wrap"
                      style={{
                        background: "#17151D",
                        color: "#F8B4B0",
                        border: "1px solid #33262A",
                      }}
                    >
                      {entry.detail}
                    </pre>
                  ) : null}
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center gap-2 border-t border-line bg-surface2 px-4 py-2">
          <StatusPill tone={live ? "bad" : "mute"} live={live}>
            {live ? "Streaming" : "Paused"}
          </StatusPill>
          <span className="font-mono text-[10.5px] text-mute">
            {errors} errors · {warnings} warnings
          </span>
        </div>
      </Card>
    </>
  );
}
