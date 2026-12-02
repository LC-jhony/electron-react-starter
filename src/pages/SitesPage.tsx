import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  BugIcon,
  CopyIcon,
  ExternalLinkIcon,
  FileCodeIcon,
  FolderIcon,
  FolderPlusIcon,
  GitBranchIcon,
  InfoIcon,
  LockIcon,
  MailIcon,
  PlusIcon,
  SearchIcon,
  TerminalIcon,
  Trash2Icon,
  ZapIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/lair/PageHeader";
import { StatTile } from "@/components/lair/StatTile";
import { StatusBadge, StatusPill } from "@/components/lair/StatusBadge";
import { frameworkMeta } from "@/components/lair/framework";
import { toneTile } from "@/components/lair/tones";
import {
  phpVersions,
  sites as initialSites,
  caddyVersion,
  type Site,
  type SiteEnvRow,
} from "@/data/lair";
import { cn } from "@/lib/utils";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "https", label: "HTTPS" },
  { id: "xdebug", label: "Xdebug" },
  { id: "laravel", label: "Laravel" },
  { id: "wordpress", label: "WordPress" },
] as const;

type FilterId = (typeof FILTERS)[number]["id"];

const SORT_LABELS = {
  custom: "Custom order",
  name: "Name A–Z",
  php: "PHP version",
  newest: "Recently added",
};

const NODE_VERSIONS = ["24.11.0", "22.21.1", "20.19.5"];

function siteUrl(site: Site) {
  return `http${site.https ? "s" : ""}://${site.name}.test`;
}

function FeatureRow({
  icon: Icon,
  label,
  description,
  checked,
  onCheckedChange,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <div className="flex items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-surface3 text-mute">
          <Icon className="size-4" />
        </span>
        <div>
          <div className="text-[13.5px] font-medium">{label}</div>
          <div className="mt-0.5 text-[12px] text-mute">{description}</div>
        </div>
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

export function SitesPage() {
  const [sitesList, setSitesList] = useState<Site[]>(initialSites);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterId>("all");
  const [sort, setSort] = useState<keyof typeof SORT_LABELS>("custom");
  const [selectedId, setSelectedId] = useState(initialSites[0].id);
  const [tab, setTab] = useState("overview");

  const filtered = useMemo(() => {
    let list = [...sitesList];
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (site) =>
          site.name.toLowerCase().includes(q) ||
          site.framework.toLowerCase().includes(q),
      );
    }
    if (filter === "https") list = list.filter((site) => site.https);
    if (filter === "xdebug") list = list.filter((site) => site.xdebug);
    if (filter === "laravel")
      list = list.filter((site) => site.framework.startsWith("Laravel"));
    if (filter === "wordpress")
      list = list.filter((site) => site.framework.startsWith("WordPress"));
    if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "php")
      list.sort((a, b) => b.php.localeCompare(a.php, undefined, { numeric: true }));
    if (sort === "newest") list.sort((a, b) => b.addedAt - a.addedAt);
    return list;
  }, [sitesList, query, filter, sort]);

  const selected = sitesList.find((site) => site.id === selectedId) ?? null;

  const updateSite = (id: string, patch: Partial<Site>) => {
    setSitesList((prev) =>
      prev.map((site) => (site.id === id ? { ...site, ...patch } : site)),
    );
  };

  return (
    <>
      <PageHeader
        eyebrow="Applications"
        title="Sites"
        description="Local projects on .test — HTTPS, isolated runtimes and Git workspaces."
        actions={
          <>
            <Button variant="outline">
              <FolderPlusIcon data-icon="inline-start" />
              Link folder
            </Button>
            <Button onClick={() => toast.info("New site flow is not wired yet.")}>
              <PlusIcon data-icon="inline-start" />
              New site
            </Button>
          </>
        }
      />

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-mute" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search sites…"
            className="h-9 pl-9"
            aria-label="Search sites"
          />
        </div>
        <Select
          value={sort}
          onValueChange={(value) => setSort(value as keyof typeof SORT_LABELS)}
          items={SORT_LABELS}
        >
          <SelectTrigger className="h-9 w-44" aria-label="Sort sites">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {Object.entries(SORT_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {FILTERS.map((item) => (
          <Button
            key={item.id}
            variant="ghost"
            size="sm"
            onClick={() => setFilter(item.id)}
            className={cn(
              "rounded-full border",
              filter === item.id
                ? "border-coral-500/40 bg-coral-500/10 text-accent-fg hover:bg-coral-500/15 hover:text-accent-fg"
                : "border-line text-mute hover:text-ink",
            )}
          >
            {item.id === "https" ? <LockIcon data-icon="inline-start" /> : null}
            {item.id === "xdebug" ? <BugIcon data-icon="inline-start" /> : null}
            {item.label}
          </Button>
        ))}
      </div>

      <div className="grid items-start gap-4 md:grid-cols-[280px_1fr]">
        <Card className="overflow-hidden p-0">
          <div className="max-h-[560px] overflow-y-auto scrollbar-thin">
            {filtered.length === 0 ? (
              <Empty className="border-0 py-14">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <SearchIcon />
                  </EmptyMedia>
                  <EmptyTitle>No sites match</EmptyTitle>
                  <EmptyDescription>
                    Try a different search term or filter.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              filtered.map((site) => {
                const { Icon, tone } = frameworkMeta(site.framework);
                const active = site.id === selectedId;
                return (
                  <button
                    key={site.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(site.id);
                      setTab("overview");
                    }}
                    className={cn(
                      "flex w-full cursor-pointer items-center gap-2 border-b border-line px-3 py-3 text-left transition last:border-0",
                      active
                        ? "bg-coral-500/[0.08] shadow-[inset_3px_0_0_0_var(--color-coral-500)]"
                        : "hover:bg-surface2",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-[26px] shrink-0 place-items-center rounded-[7px]",
                        toneTile[tone],
                      )}
                    >
                      <Icon className="size-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[13px] font-semibold">
                          {site.name}
                        </span>
                        {site.https ? (
                          <LockIcon className="size-2.5 shrink-0 text-ok" />
                        ) : null}
                        {site.xdebug ? (
                          <BugIcon className="size-2.5 shrink-0 text-warn" />
                        ) : null}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-mute">
                        PHP {site.php}
                        {site.branch !== "main" ? (
                          <span className="font-mono text-pro">· {site.branch}</span>
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        <div className="min-w-0">
          {selected ? (
            <Card className="p-5">
              <div className="mb-4 flex flex-wrap items-start gap-3 border-b border-line pb-4">
                <DetailIcon framework={selected.framework} />
                <div className="min-w-[200px] flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[19px] font-bold tracking-tight">
                      {selected.name}
                    </span>
                    <StatusBadge tone={frameworkMeta(selected.framework).tone}>
                      {selected.framework}
                    </StatusBadge>
                    {selected.branch !== "main" ? (
                      <StatusBadge tone="pro">
                        <GitBranchIcon className="size-3" />
                        {selected.branch}
                      </StatusBadge>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(siteUrl(selected));
                      toast.success("URL copied to clipboard.");
                    }}
                    className="mt-1.5 flex cursor-pointer items-center gap-1.5 font-mono text-[12.5px] text-info hover:underline"
                  >
                    {siteUrl(selected)}
                    <CopyIcon className="size-3" />
                  </button>
                </div>
                <div className="flex gap-1.5">
                  <Button variant="outline" size="sm">
                    <ExternalLinkIcon data-icon="inline-start" />
                    Open
                  </Button>
                  <Button variant="outline" size="icon-sm" aria-label="Reveal in file manager">
                    <FolderIcon />
                  </Button>
                  <Button variant="outline" size="icon-sm" aria-label="Open terminal here">
                    <TerminalIcon />
                  </Button>
                  <Button
                    variant="destructive"
                    size="icon-sm"
                    aria-label="Unlink site"
                    onClick={() => toast.warning(`${selected.name} was not unlinked.`)}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
              </div>

              <Tabs value={tab} onValueChange={(value) => setTab(String(value))}>
                <TabsList variant="line" className="mb-5 w-full justify-start border-b border-line">
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="env">Environment</TabsTrigger>
                  <TabsTrigger value="workspaces">Workspaces</TabsTrigger>
                </TabsList>

                <TabsContent value="overview" className="flex flex-col gap-4">
                  <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
                    <StatTile label="PHP" value={selected.php} />
                    <StatTile label="Node" value={selected.node} />
                    <StatTile label="Framework" value={selected.framework} />
                    <StatTile
                      label="Requests today"
                      value={selected.requests.toLocaleString()}
                    />
                  </div>

                  <div className="flex items-center gap-2 rounded-xl border border-line bg-surface2 px-3.5 py-2.5 text-[12px]">
                    <ZapIcon className="size-3.5 text-ok" />
                    <span className="font-medium">Serving via Caddy</span>
                    <span className="font-mono text-mute">v{caddyVersion}</span>
                    <span className="ml-auto text-mute">
                      {siteUrl(selected).replace(/^https?:\/\//, "")}
                    </span>
                    <StatusBadge tone="ok">Active</StatusBadge>
                  </div>

                  <Card className="p-5">
                    <div className="mb-1 flex items-center gap-2 text-[13.5px] font-semibold">
                      <ZapIcon className="size-4 text-accent-fg" />
                      Runtime isolation
                    </div>
                    <p className="mb-4 text-[12px] text-mute">
                      Override the global versions for this site only — other
                      projects are unaffected.
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="flex flex-col gap-1.5">
                        <Label
                          htmlFor="site-php"
                          className="text-[11px] font-semibold tracking-wider text-mute uppercase"
                        >
                          PHP version
                        </Label>
                        <Select
                          value={selected.php}
                          onValueChange={(value) =>
                            updateSite(selected.id, { php: String(value) })
                          }
                        >
                          <SelectTrigger id="site-php" className="w-full font-mono">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {phpVersions.map((version) => (
                                <SelectItem key={version.version} value={version.version}>
                                  {version.version}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <Label
                          htmlFor="site-node"
                          className="text-[11px] font-semibold tracking-wider text-mute uppercase"
                        >
                          Node version
                        </Label>
                        <Select
                          value={selected.node}
                          onValueChange={(value) =>
                            updateSite(selected.id, { node: String(value) })
                          }
                        >
                          <SelectTrigger id="site-node" className="w-full font-mono">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {NODE_VERSIONS.map((version) => (
                                <SelectItem key={version} value={version}>
                                  {version}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </Card>

                  <Card className="p-5">
                    <div className="mb-2 flex items-center gap-2 text-[13.5px] font-semibold">
                      <ZapIcon className="size-4 text-accent-fg" />
                      Features
                    </div>
                    <FeatureRow
                      icon={LockIcon}
                      label="HTTPS"
                      description="Trusted local certificate via Lair CA"
                      checked={selected.https}
                      onCheckedChange={(checked) => {
                        updateSite(selected.id, { https: checked });
                        toast.success(
                          checked
                            ? `Certificate issued for ${selected.name}.`
                            : "HTTPS removed.",
                        );
                      }}
                    />
                    <Separator />
                    <FeatureRow
                      icon={BugIcon}
                      label="Xdebug"
                      description="Step debugging for this site only — zero overhead elsewhere"
                      checked={selected.xdebug}
                      onCheckedChange={(checked) => {
                        updateSite(selected.id, { xdebug: checked });
                        toast.info(`Xdebug ${checked ? "enabled" : "disabled"}.`);
                      }}
                    />
                    <Separator />
                    <FeatureRow
                      icon={MailIcon}
                      label="Mail interception"
                      description="Route outgoing mail to the Mail tab"
                      checked={selected.mail}
                      onCheckedChange={(checked) => {
                        updateSite(selected.id, { mail: checked });
                        toast.info(`Mail interception ${checked ? "on" : "off"}.`);
                      }}
                    />
                  </Card>
                </TabsContent>

                <TabsContent value="env">
                  <EnvTab site={selected} />
                </TabsContent>

                <TabsContent value="workspaces">
                  <WorkspacesTab site={selected} />
                </TabsContent>
              </Tabs>
            </Card>
          ) : (
            <Card className="p-0">
              <Empty className="border-0 py-16">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <FileCodeIcon />
                  </EmptyMedia>
                  <EmptyTitle>No site selected</EmptyTitle>
                  <EmptyDescription>
                    Pick a site from the list or create a new one.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function DetailIcon({ framework }: { framework: string }) {
  const { Icon, tone } = frameworkMeta(framework);
  return (
    <span
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-xl",
        toneTile[tone],
      )}
    >
      <Icon className="size-5" />
    </span>
  );
}

function EnvTab({ site }: { site: Site }) {
  const [rows, setRows] = useState<SiteEnvRow[]>(site.env);

  const setRow = (index: number, patch: Partial<SiteEnvRow>) => {
    setRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  };

  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="rounded-md border border-line bg-surface3 px-2 py-1 font-mono text-[12px]">
          .env
        </span>
        <span className="text-[12px] text-mute">{rows.length} variables</span>
        <div className="ml-auto flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void navigator.clipboard.writeText(
                rows.map((row) => `${row.key}=${row.value}`).join("\n"),
              );
              toast.success("Environment copied.");
            }}
          >
            <CopyIcon data-icon="inline-start" />
            Copy all
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRows((prev) => [...prev, { key: "NEW_KEY", value: "" }])}
          >
            <PlusIcon data-icon="inline-start" />
            Add
          </Button>
          <Button
            size="sm"
            onClick={() => toast.success("Environment saved · PHP-FPM pool restarted.")}
          >
            Save
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {rows.map((row, index) => (
          <div key={`${row.key}-${index}`} className="flex items-center gap-2">
            <Input
              value={row.key}
              onChange={(event) => setRow(index, { key: event.target.value })}
              className="h-8 w-[42%] font-mono text-[12px] uppercase"
              aria-label={`Variable name ${index + 1}`}
            />
            <Input
              value={row.value}
              onChange={(event) => setRow(index, { value: event.target.value })}
              className="h-8 flex-1 font-mono text-[12px]"
              aria-label={`Variable value ${index + 1}`}
            />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove variable ${row.key}`}
              onClick={() => setRows((prev) => prev.filter((_, i) => i !== index))}
            >
              <Trash2Icon />
            </Button>
          </div>
        ))}
      </div>

      <p className="mt-4 flex items-center gap-1.5 text-[11.5px] text-mute">
        <InfoIcon className="size-3.5" />
        Saving writes the file and restarts this site&apos;s PHP-FPM pool automatically.
      </p>
    </Card>
  );
}

function WorkspacesTab({ site }: { site: Site }) {
  return (
    <Card className="p-5">
      <div className="mb-1 flex items-center justify-between">
        <div className="flex items-center gap-2 text-[13.5px] font-semibold">
          <GitBranchIcon className="size-4 text-pro" />
          Workspaces
        </div>
        <Button variant="outline" size="sm">
          <PlusIcon data-icon="inline-start" />
          New workspace
        </Button>
      </div>
      <p className="mb-4 text-[12px] text-mute">
        Isolated environments per Git branch — each with its own database and URL.
      </p>

      <div className="flex flex-col gap-2.5">
        {site.workspaces.map((workspace) => {
          const slug = workspace.branch.replace(/\//g, "-");
          return (
            <div
              key={workspace.id}
              className={cn(
                "flex flex-wrap items-center gap-3 rounded-xl border p-4 transition",
                workspace.active
                  ? "border-pro/40 bg-pro/[0.06]"
                  : "border-line bg-surface2",
              )}
            >
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-lg",
                  workspace.active ? "bg-pro/15 text-pro" : "bg-surface3 text-mute",
                )}
              >
                <GitBranchIcon className="size-4" />
              </span>
              <div className="min-w-[160px] flex-1">
                <div className="flex items-center gap-2 font-mono text-[13px] font-semibold">
                  {workspace.branch}
                  {workspace.active ? <StatusBadge tone="pro">Active</StatusBadge> : null}
                </div>
                <div className="mt-1 font-mono text-[11.5px] text-mute">
                  {slug}.{site.name}.test · db: {workspace.database}
                </div>
              </div>
              {workspace.active ? (
                <StatusPill tone="ok" live>
                  Serving
                </StatusPill>
              ) : (
                <Button variant="outline" size="sm">
                  Switch
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
