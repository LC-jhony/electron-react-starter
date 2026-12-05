import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CopyIcon,
  DatabaseIcon,
  DownloadIcon,
  GlobeIcon,
  HardDriveIcon,
  Loader2Icon,
  PlayIcon,
  RotateCwIcon,
  SearchIcon,
  Settings2Icon,
  SquareIcon,
  Trash2Icon,
  ZapIcon,
  type LucideIcon,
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

// Package name in the signed devenv catalog for each service.
const SERVICE_PACKAGES: Record<string, string> = {
  MySQL: "mysql",
  MariaDB: "mariadb",
  PostgreSQL: "postgresql",
  MongoDB: "mongodb",
  Redis: "redis",
  Meilisearch: "meilisearch",
  MinIO: "minio",
  Caddy: "caddy",
};

// Per-service icon and color inside its card.
const SERVICE_VISUALS: Record<string, { icon: LucideIcon; tile: string }> = {
  MySQL: { icon: DatabaseIcon, tile: "bg-orange-500/15 text-orange-500" },
  MariaDB: { icon: DatabaseIcon, tile: "bg-sky-500/15 text-sky-500" },
  PostgreSQL: { icon: DatabaseIcon, tile: "bg-blue-500/15 text-blue-500" },
  MongoDB: { icon: DatabaseIcon, tile: "bg-emerald-500/15 text-emerald-500" },
  Redis: { icon: ZapIcon, tile: "bg-red-500/15 text-red-500" },
  Meilisearch: { icon: SearchIcon, tile: "bg-cyan-500/15 text-cyan-500" },
  MinIO: { icon: HardDriveIcon, tile: "bg-amber-500/15 text-amber-500" },
  Caddy: { icon: GlobeIcon, tile: "bg-violet-500/15 text-violet-500" },
};

function packageFor(type: string): string {
  return SERVICE_PACKAGES[type] ?? type.toLowerCase();
}

function versionFor(version: string): string {
  return version.split(/\s+/)[0];
}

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
  onSetAll,
  onRemove,
}: {
  services: Service[];
  onToggle: (id: string) => void;
  onSetAll: (status: "running" | "stopped") => void;
  onRemove: (id: string) => void;
}) {
  const [category, setCategory] = useState<CategoryId>("all");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<Record<string, LairInstallProgress | null>>({});

  useEffect(
    () =>
      window.lair.devenv.onInstallProgress((progress) => {
        const service = services.find((item) => packageFor(item.type) === progress.package);
        if (!service) return;
        setBusy((previous) => ({
          ...previous,
          [service.id]: progress.phase === "done" ? null : progress,
        }));
      }),
    [services],
  );

  const installService = async (service: Service) => {
    const name = packageFor(service.type);
    const version = versionFor(service.version);
    setBusy((previous) => ({
      ...previous,
      [service.id]: { package: name, version, phase: "manifest", percent: 4 },
    }));
    try {
      const result = await window.lair.devenv.install(name, version, "stable");
      if (result.ok) {
        toast.success(`${service.type} ${version} installed.`);
      } else {
        toast.error(result.error ?? "Install failed.");
      }
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Install failed.");
    } finally {
      setBusy((previous) => ({ ...previous, [service.id]: null }));
    }
  };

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
            <Button
              variant="outline"
              onClick={() => {
                onSetAll("running");
                toast.success("All services started.");
              }}
            >
              <PlayIcon data-icon="inline-start" />
              Start all
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                onSetAll("stopped");
                toast.success("All services stopped.");
              }}
            >
              <SquareIcon data-icon="inline-start" />
              Stop all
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
            const visual = SERVICE_VISUALS[service.type] ?? {
              icon: DatabaseIcon,
              tile: "bg-surface3 text-mute",
            };
            const progress = busy[service.id];
            const VisualIcon = visual.icon;
            return (
              <Card key={service.id} className="gap-0 overflow-hidden p-0">
                {progress ? (
                  <div
                    role="progressbar"
                    aria-label={`Installing ${service.type}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progress.percent}
                    className="h-1 w-full bg-surface3"
                  >
                    <div
                      className="h-full bg-accent-fg transition-[width] duration-300"
                      style={{ width: `${progress.percent}%` }}
                    />
                  </div>
                ) : null}
                <div className="flex items-start gap-3 p-4">
                  <span
                    className={cn(
                      "grid size-10 shrink-0 place-items-center rounded-xl",
                      visual.tile,
                    )}
                  >
                    <VisualIcon className="size-5" />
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
                  <div className="flex flex-wrap justify-end gap-1">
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
                      onClick={() => {
                        onToggle(service.id);
                        window.setTimeout(() => onToggle(service.id), 350);
                        toast.success(`${service.type} restarted.`);
                      }}
                    >
                      <RotateCwIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Configure ${service.type}`}
                      onClick={() => {
                        void window.lair.devenv
                          .setup(service.type.toLowerCase())
                          .then((result) => {
                            if (!result.ok) {
                              toast.error(result.stderr || "Setup failed.");
                            } else {
                              toast.success(`${service.type} setup completed.`);
                            }
                          });
                      }}
                    >
                      <Settings2Icon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="hover:text-bad"
                      aria-label={`Delete ${service.type} data`}
                      onClick={() => {
                        if (!window.confirm(`Eliminar ${service.type} de la lista?`)) return;
                        onRemove(service.id);
                        toast.warning(`${service.type} removed.`);
                      }}
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 px-4 pb-3 sm:grid-cols-4">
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
                    variant="outline"
                    size="sm"
                    disabled={Boolean(progress)}
                    onClick={() => void installService(service)}
                  >
                    {progress ? (
                      <Loader2Icon className="animate-spin" data-icon="inline-start" />
                    ) : (
                      <DownloadIcon data-icon="inline-start" />
                    )}
                    {progress ? `${progress.percent}%` : "Install"}
                  </Button>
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
