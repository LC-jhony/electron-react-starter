import { useCallback, useEffect, useMemo, useState } from "react";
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
import {
  SERVICE_CATALOG,
  serviceDefinition,
  type ServiceDefinition,
} from "@/data/catalog";
import type { Service } from "@/data/lair";
import { cn } from "@/lib/utils";

const CATEGORIES = [
  { id: "all", label: "All" },
  { id: "db", label: "Databases" },
  { id: "cache", label: "Cache & queues" },
  { id: "search", label: "Search" },
  { id: "storage", label: "Storage" },
  { id: "web", label: "Web" },
] as const;

type CategoryId = (typeof CATEGORIES)[number]["id"];

// Per-service icon and color inside its card, keyed by devenv package name.
const SERVICE_VISUALS: Record<string, { icon: LucideIcon; tile: string }> = {
  mysql: { icon: DatabaseIcon, tile: "bg-orange-500/15 text-orange-500" },
  mariadb: { icon: DatabaseIcon, tile: "bg-sky-500/15 text-sky-500" },
  postgres: { icon: DatabaseIcon, tile: "bg-blue-500/15 text-blue-500" },
  mongodb: { icon: DatabaseIcon, tile: "bg-emerald-500/15 text-emerald-500" },
  redis: { icon: ZapIcon, tile: "bg-red-500/15 text-red-500" },
  valkey: { icon: ZapIcon, tile: "bg-amber-500/15 text-amber-500" },
  meilisearch: { icon: SearchIcon, tile: "bg-cyan-500/15 text-cyan-500" },
  typesense: { icon: SearchIcon, tile: "bg-teal-500/15 text-teal-500" },
  rustfs: { icon: HardDriveIcon, tile: "bg-amber-500/15 text-amber-500" },
  caddy: { icon: GlobeIcon, tile: "bg-violet-500/15 text-violet-500" },
};

function packageFor(type: string): string {
  return serviceDefinition(type)?.package ?? type.toLowerCase();
}

export function agoLabel(ms: number) {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

type ServiceRow = {
  definition: ServiceDefinition;
  service: Service;
  availableTool?: LairToolVersion;
};

export function ServicesPage({
  services,
  onToggle,
  onSetAll,
  onRemove,
  onInstalled,
}: {
  services: Service[];
  onToggle: (id: string) => void;
  onSetAll: (status: "running" | "stopped") => void;
  onRemove: (id: string) => void;
  onInstalled: () => void;
}) {
  const [category, setCategory] = useState<CategoryId>("all");
  const [query, setQuery] = useState("");
  const [available, setAvailable] = useState<LairToolVersion[]>([]);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [busy, setBusy] = useState<Record<string, LairInstallProgress | null>>({});

  const refresh = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const catalog = await window.lair.devenv.available("stable");
      if (catalog.ok && catalog.versions) {
        setAvailable(
          catalog.versions.filter((version) =>
            SERVICE_CATALOG.some((item) => item.package === version.package),
          ),
        );
        setCatalogError(null);
      } else {
        setAvailable([]);
        setCatalogError(catalog.error ?? "Signed catalog unavailable.");
      }
    } catch (cause) {
      setAvailable([]);
      setCatalogError(cause instanceof Error ? cause.message : "devenv is unavailable.");
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(
    () =>
      window.lair.devenv.onInstallProgress((progress) => {
        if (!serviceDefinition(progress.package)) return;
        setBusy((previous) => ({
          ...previous,
          [progress.package]: progress.phase === "done" ? null : progress,
        }));
      }),
    [],
  );

  const installService = async (row: ServiceRow) => {
    const name = row.definition.package;
    const version = row.availableTool?.version;
    setBusy((previous) => ({
      ...previous,
      [name]: {
        package: name,
        version: version ?? "",
        phase: "manifest",
        percent: 8,
        detail: "Installing with the Lair CLI",
      },
    }));
    try {
      const args = version
        ? ["services", "install", name, version]
        : ["services", "install", name];
      const result = await window.lair.run("lair", args);
      const installedNow = await window.lair
        .run("lair", ["status", "--json"])
        .then((status) => {
          if (!status.ok) return false;
          try {
            const data = JSON.parse(status.stdout) as {
              services?: Record<string, { installed?: unknown[] }>;
            };
            return (data.services?.[name]?.installed?.length ?? 0) > 0;
          } catch {
            return false;
          }
        })
        .catch(() => false);
      if (installedNow) {
        toast.success(
          `${row.definition.label}${version ? ` ${version}` : ""} installed.`,
        );
        onInstalled();
      } else {
        toast.error(
          (result.stderr || result.stdout || "Install failed.").slice(0, 500),
        );
      }
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Install failed.");
    } finally {
      setBusy((previous) => ({ ...previous, [name]: null }));
    }
  };

  // The catalog is the source of what can be installed; `services` is the
  // source of what is already installed. Showing both means the tab is never
  // empty just because nothing has been installed yet.
  const rows = useMemo<ServiceRow[]>(() => {
    const latestFor = (packageName: string) =>
      available
        .filter((tool) => tool.package === packageName && !tool.prerelease)
        .sort((a, b) =>
          b.version.localeCompare(a.version, undefined, { numeric: true }),
        )[0];

    const installedByPackage = new Map<string, Service>();
    for (const service of services) installedByPackage.set(packageFor(service.type), service);

    const result: ServiceRow[] = SERVICE_CATALOG.map((definition) => {
      const installedService = installedByPackage.get(definition.package);
      const availableTool = latestFor(definition.package);
      return {
        definition,
        availableTool,
        service:
          installedService ?? {
            id: definition.package,
            type: definition.label,
            version: availableTool?.version ?? "",
            category: definition.category,
            port: definition.port,
            status: "stopped",
            startedAt: 0,
            stats: [],
            connection: definition.connection,
          },
      };
    });

    // Keep services coming from older state even if devenv drops them.
    for (const service of services) {
      if (serviceDefinition(service.type)) continue;
      result.push({
        definition: {
          package: packageFor(service.type),
          label: service.type,
          category: service.category,
          port: service.port,
          connection: service.connection,
          note: "Service from your current setup",
        },
        service,
      });
    }
    return result;
  }, [services, available]);

  const filtered = rows.filter(
    (row) =>
      (category === "all" || row.service.category === category) &&
      (!query.trim() || row.service.type.toLowerCase().includes(query.trim().toLowerCase())),
  );

  const countFor = (id: CategoryId) =>
    id === "all" ? rows.length : rows.filter((row) => row.service.category === id).length;

  const isInstalled = (row: ServiceRow) =>
    services.some((service) => packageFor(service.type) === row.definition.package);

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
            <span className="ml-1 font-mono text-[10px] opacity-70">{countFor(item.id)}</span>
          </Button>
        ))}
        {loadingCatalog ? <Loader2Icon className="size-3.5 animate-spin text-mute" /> : null}
      </div>

      {catalogError ? (
        <div className="mb-4 rounded-lg border border-warn/25 bg-warn/5 px-4 py-2 text-[11.5px] text-warn">
          {catalogError} · version hints are unavailable; installs still work through the Lair CLI.
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <Card className="p-0">
          <Empty className="border-0 py-16">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SearchIcon />
              </EmptyMedia>
              <EmptyTitle>No services found</EmptyTitle>
              <EmptyDescription>
                Try another category or search term.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((row) => {
            const { definition, service, availableTool } = row;
            const installedNow = isInstalled(row);
            const running = installedNow && service.status === "running";
            const visual = SERVICE_VISUALS[definition.package] ?? {
              icon: DatabaseIcon,
              tile: "bg-surface3 text-mute",
            };
            const progress = busy[definition.package];
            const VisualIcon = visual.icon;
            const canInstall = !installedNow && !Boolean(progress);
            return (
              <Card key={definition.package} className="gap-0 overflow-hidden p-0">
                {progress ? (
                  <div
                    role="progressbar"
                    aria-label={`Installing ${definition.label}`}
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
                      {definition.label}{" "}
                      <span className="font-mono text-[12px] font-medium text-mute">
                        {service.version || "available"}
                      </span>
                    </div>
                    <div className="mt-1">
                      {installedNow ? (
                        running ? (
                          <StatusPill tone="ok" live>
                            Running
                          </StatusPill>
                        ) : (
                          <StatusPill tone="mute">Stopped</StatusPill>
                        )
                      ) : (
                        <StatusPill tone="info">Installable</StatusPill>
                      )}
                    </div>
                    <div className="mt-1 text-[11px] text-mute">
                      {installedNow
                        ? definition.note
                        : availableTool
                          ? `Signed catalog · ${availableTool.version}`
                          : "Install with the Lair CLI"}
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1">
                    <Button
                      variant={running ? "outline" : "default"}
                      size="sm"
                      disabled={!installedNow}
                      title={installedNow ? undefined : "Install this service first"}
                      onClick={() => {
                        onToggle(service.id);
                        toast.success(
                          `${definition.label} ${running ? "stopped" : "running"}.`,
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
                      aria-label={`Restart ${definition.label}`}
                      disabled={!running}
                      onClick={() => {
                        onToggle(service.id);
                        window.setTimeout(() => onToggle(service.id), 350);
                        toast.success(`${definition.label} restarted.`);
                      }}
                    >
                      <RotateCwIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Configure ${definition.label}`}
                      onClick={() => {
                        void window.lair.devenv
                          .setup(definition.package)
                          .then((result) => {
                            if (!result.ok) {
                              toast.error(result.stderr || "Setup failed.");
                            } else {
                              toast.success(`${definition.label} setup completed.`);
                              onInstalled();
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
                      aria-label={`Remove ${definition.label}`}
                      disabled={!installedNow}
                      onClick={() => {
                        if (!window.confirm(`Remove ${definition.label} from the list?`)) return;
                        onRemove(service.id);
                        toast.warning(`${definition.label} removed.`);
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
                    disabled={!canInstall || Boolean(progress)}
                    title={
                      installedNow
                        ? "Already installed"
                        : `Install ${definition.label} with the Lair CLI`
                    }
                    onClick={() => void installService(row)}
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
