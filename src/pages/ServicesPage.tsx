import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CopyIcon,
  PlayIcon,
  PlusIcon,
  RotateCwIcon,
  SearchIcon,
  Settings2Icon,
  SquareIcon,
  Trash2Icon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { PageHeader } from "@/components/lair/PageHeader";
import { StatTile } from "@/components/lair/StatTile";
import { StatusPill } from "@/components/lair/StatusBadge";
import type { Service } from "@/data/lair";
import { cn } from "@/lib/utils";

const CATEGORIES = [
  { id: "all", label: "All" },
  { id: "db", label: "Databases" },
  { id: "cache", label: "Cache & queues" },
  { id: "search", label: "Search" },
  { id: "storage", label: "Storage" },
] as const;

type CategoryId = (typeof CATEGORIES)[number]["id"];

export function agoLabel(ms: number) {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

export function ServicesPage({
  services,
  onToggle,
}: {
  services: Service[];
  onToggle: (id: string) => void;
}) {
  const [category, setCategory] = useState<CategoryId>("all");
  const [query, setQuery] = useState("");

  const list = useMemo(
    () =>
      services.filter(
        (service) =>
          (category === "all" || service.category === category) &&
          (!query.trim() ||
            service.type.toLowerCase().includes(query.trim().toLowerCase())),
      ),
    [services, category, query],
  );

  return (
    <>
      <PageHeader
        eyebrow="Services"
        title="Services"
        description="Native background services — no Docker, no containers, no port chaos."
        actions={
          <>
            <Button variant="outline">
              <PlayIcon data-icon="inline-start" />
              Start all
            </Button>
            <Button variant="outline">
              <SquareIcon data-icon="inline-start" />
              Stop all
            </Button>
            <Button>
              <PlusIcon data-icon="inline-start" />
              Install service
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-mute" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search services…"
            className="h-9 pl-9"
            aria-label="Search services"
          />
        </div>
        {CATEGORIES.map((item) => (
          <Button
            key={item.id}
            variant="ghost"
            size="sm"
            onClick={() => setCategory(item.id)}
            className={cn(
              "rounded-full border",
              category === item.id
                ? "border-coral-500/40 bg-coral-500/10 text-accent-fg hover:bg-coral-500/15 hover:text-accent-fg"
                : "border-line text-mute hover:text-ink",
            )}
          >
            {item.label}
          </Button>
        ))}
      </div>

      {list.length === 0 ? (
        <Card className="p-0">
          <Empty className="border-0 py-16">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SearchIcon />
              </EmptyMedia>
              <EmptyTitle>No services found</EmptyTitle>
              <EmptyDescription>
                Install a database, cache or search engine to get started.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((service) => {
            const running = service.status === "running";
            return (
              <Card key={service.id} className="gap-0 overflow-hidden p-0">
                <div className="flex items-start gap-3 p-4">
                  <span
                    className={cn(
                      "grid size-10 shrink-0 place-items-center rounded-xl font-mono text-[11px] font-bold",
                      running
                        ? "bg-ok/10 text-ok"
                        : "bg-surface3 text-mute",
                    )}
                  >
                    {service.type.slice(0, 3).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] font-bold tracking-tight">
                      {service.type}{" "}
                      <span className="font-mono text-[12px] font-medium text-mute">
                        {service.version}
                      </span>
                    </div>
                    <div className="mt-1">
                      {running ? (
                        <StatusPill tone="ok" live>
                          Running
                        </StatusPill>
                      ) : (
                        <StatusPill tone="mute">Stopped</StatusPill>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      variant={running ? "outline" : "default"}
                      size="sm"
                      onClick={() => {
                        onToggle(service.id);
                        toast.success(
                          `${service.type} ${running ? "stopped" : "running"}.`,
                        );
                      }}
                    >
                      {running ? (
                        <SquareIcon data-icon="inline-start" />
                      ) : (
                        <PlayIcon data-icon="inline-start" />
                      )}
                      {running ? "Stop" : "Start"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Restart ${service.type}`}
                      disabled={!running}
                      onClick={() => toast.info(`Restarting ${service.type}…`)}
                    >
                      <RotateCwIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Configure ${service.type}`}
                    >
                      <Settings2Icon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="hover:text-bad"
                      aria-label={`Delete ${service.type} data`}
                      onClick={() => toast.warning("Data wipe is not wired yet.")}
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 px-4 pb-3">
                  <StatTile label="Port" value={String(service.port)} />
                  {service.stats.map((stat) => (
                    <StatTile key={stat.label} label={stat.label} value={stat.value} />
                  ))}
                </div>

                <Separator />
                <div className="flex items-center gap-2 bg-surface2 px-4 py-2.5">
                  <code className="flex-1 truncate font-mono text-[11px] text-mute">
                    {service.connection}
                  </code>
                  {running ? (
                    <span className="shrink-0 font-mono text-[10.5px] text-mute">
                      {agoLabel(Date.now() - service.startedAt)}
                    </span>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Copy connection string"
                    onClick={() => {
                      void navigator.clipboard.writeText(service.connection);
                      toast.success("Connection string copied.");
                    }}
                  >
                    <CopyIcon />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
