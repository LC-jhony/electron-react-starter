import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeftIcon,
  CheckIcon,
  CircleAlertIcon,
  DownloadIcon,
  Loader2Icon,
  PlayIcon,
  ServerIcon,
  ShieldCheckIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/lair/PageHeader";
import { StatusBadge, StatusPill } from "@/components/lair/StatusBadge";
import type { Site } from "@/data/lair";
import { cn } from "@/lib/utils";

const STACKS = ["blade", "react", "vue", "svelte", "livewire"];
const NODE_MANAGERS = ["npm", "pnpm", "bun", "yarn", "none"];
const TESTINGS = ["pest", "phpunit"];
const DATABASES = [
  { id: "sqlite", port: "", package: "" },
  { id: "mysql", port: "3306", package: "mysql" },
  { id: "mariadb", port: "3306", package: "mariadb" },
  { id: "pgsql", port: "5432", package: "postgresql" },
  { id: "mongodb", port: "27017", package: "mongodb" },
  { id: "sqlsrv", port: "1433", package: "" },
];

type Form = {
  name: string;
  parent: string;
  stack: string;
  database: string;
  dbName: string;
  dbHost: string;
  dbPort: string;
  dbPassword: string;
  nodeManager: string;
  testing: string;
  secure: boolean;
  createDb: boolean;
  startService: boolean;
  git: boolean;
  auth: boolean;
};

type Environment = {
  composer: string;
  laravel: string;
  php: string;
  node: string;
  databases: string[];
  parent: string;
};

type ServiceRow = { id: string; type: string; status: string };

export function NewSitePage({
  onBack,
  onDone,
}: {
  onBack: () => void;
  onDone: () => void;
}) {
  const [form, setForm] = useState<Form>({
    name: "",
    parent: "~/Lair",
    stack: "blade",
    database: "sqlite",
    dbName: "",
    dbHost: "127.0.0.1",
    dbPort: "",
    dbPassword: "",
    nodeManager: "npm",
    testing: "pest",
    secure: false,
    createDb: true,
    startService: true,
    git: true,
    auth: true,
  });
  const [environment, setEnvironment] = useState<Environment | null>(null);
  const [services, setServices] = useState<ServiceRow[]>([]);
  const [tools, setTools] = useState<string[]>([]);
  const [existing, setExisting] = useState<Site[]>([]);
  const [caddy, setCaddy] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [progress, setProgress] = useState<LairProjectProgress | null>(null);
  const [creating, setCreating] = useState(false);
  const [preparing, setPreparing] = useState(false);

  const load = useCallback(async () => {
    const [cli, installed, reported, stored, status] = await Promise.all([
      window.lair.run("lair", ["project", "info"]),
      window.lair.devenv.installed(),
      window.lair.services.get(),
      window.lair.settings.read(),
      window.lair.caddy.status(),
    ]);
    const text = `${cli.stdout}\n${cli.stderr}`;
    setEnvironment({
      composer: /Composer:\s*([^\s]+)/i.exec(text)?.[1] ?? "—",
      // The Go CLI prints Spanish labels; normalize them for the English UI.
      laravel: (/Instalador Laravel:\s*([^\n]+)/i.exec(text)?.[1] ?? "—")
        .trim()
        .replace(/^sí$/i, "yes"),
      php: (/PHP:\s*([^\n]+)/i.exec(text)?.[1] ?? "—").split(/\s{2,}/)[0].trim(),
      node: /Node \(nvm\):\s*([^\n]+)/i.exec(text)?.[1]?.trim() ?? "—",
      databases: (/Bases de datos:\s*([^\n]+)/i.exec(text)?.[1] ?? "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
      parent: /Carpeta de proyectos:\s*([^\n]+)/i.exec(text)?.[1]?.trim() ?? "~/Lair",
    });
    setTools(installed.map((tool) => tool.package));
    setServices(reported);
    setExisting(Array.isArray(stored.sites) ? (stored.sites as Site[]) : []);
    setCaddy(status.running);
    setForm((previous) => ({ ...previous, parent: previous.parent || environment?.parent || "~/Lair" }));
  }, [environment?.parent]);

  useEffect(() => {
    void load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () =>
      window.lair.project.onProgress((value) => {
        setProgress(value);
        setLogs((previous) => [...previous.slice(-99), value.detail]);
      }),
    [],
  );

  const availableDatabases = useMemo(() => {
    const serviceTypes = services.map((service) => service.type.toLowerCase());
    return DATABASES.filter((item) => {
      if (item.id === "sqlite") return true;
      const inCli = environment?.databases.includes(item.id) ?? false;
      const inTools = item.package ? tools.includes(item.package) : false;
      const inServices =
        item.id === "mysql" || item.id === "mariadb"
          ? serviceTypes.some((type) => type.includes("mysql") || type.includes("mariadb"))
          : serviceTypes.some((type) => type.includes(item.id));
      return inCli || inTools || inServices;
    });
  }, [services, tools, environment]);

  const selectedDatabase = DATABASES.find((item) => item.id === form.database);
  const cliReady =
    environment?.composer !== "—" && !environment?.laravel.toLowerCase().startsWith("no");
  const nameError =
    form.name.length > 0 && !/^[a-z0-9][a-z0-9._-]*$/.test(form.name)
      ? "Use lowercase letters, digits, dots and dashes."
      : existing.some((site) => site.name === form.name)
        ? "Ya existe un sitio con ese nombre."
        : "";
  const dbError =
    form.database !== "sqlite" && form.createDb && !form.dbPassword.trim()
      ? "A database password is required to create the database."
      : "";
  const canCreate = Boolean(form.name.trim()) && !nameError && !dbError && !creating && cliReady;

  const update = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  const chooseDatabase = (id: string) => {
    const db = DATABASES.find((item) => item.id === id);
    setForm((previous) => ({
      ...previous,
      database: id,
      dbPort: db?.port ?? "",
      dbName: id === "sqlite" ? "" : `${previous.name.replace(/-/g, "_") || "app"}_dev`,
    }));
  };

  const prepareCli = async () => {
    setPreparing(true);
    try {
      const result = await window.lair.run("lair", ["install"]);
      if (!result.ok) toast.error(result.stderr || "No se pudo preparar Lair CLI.");
      else {
        toast.success("Lair CLI preparado.");
        await load();
      }
    } finally {
      setPreparing(false);
    }
  };

  const startCaddy = async () => {
    const result = await window.lair.caddy.start(
      existing.map((site) => ({ name: site.name, path: site.path, https: site.https })),
    );
    if (!result.ok) toast.error(result.error ?? "Caddy no pudo iniciarse.");
    else {
      setCaddy(true);
      toast.success("Caddy iniciado.");
    }
  };

  const create = async () => {
    if (!canCreate) return;
    setCreating(true);
    setLogs([]);
    setProgress(null);
    try {
      const result = await window.lair.project.create({
        ...form,
        dbName: form.database === "sqlite" ? "" : form.dbName,
      });
      if (!result.ok) {
        toast.error(result.error ?? "No se pudo crear el proyecto.");
        setLogs((previous) => [...previous, result.error ?? "Install failed"]);
        return;
      }
      const site: Site = {
        id: `s${Date.now()}`,
        name: result.site ?? form.name,
        path: result.path ?? form.parent,
        framework: "Laravel 12",
        php: environment?.php.split(",")[0]?.trim() || "8.4.14",
        node: environment?.node.split(",")[0]?.trim() || "22.21.1",
        https: form.secure,
        xdebug: false,
        mail: false,
        branch: "main",
        requests: 0,
        addedAt: Date.now(),
        env: [],
        workspaces: [],
      };
      const stored = await window.lair.settings.read();
      const sites = Array.isArray(stored.sites) ? (stored.sites as Site[]) : [];
      await window.lair.settings.write({ sites: [...sites, site] });
      if (caddy) await window.lair.caddy.reload();
      toast.success(`Site ${site.name} created and registered.`);
      onDone();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "No se pudo crear el proyecto.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Applications / New site"
        title="New Laravel site"
        description="Create a Laravel project with the official installer and register it as a .test host."
        actions={
          <Button variant="outline" onClick={onBack}>
            <ArrowLeftIcon data-icon="inline-start" />
            Back to Sites
          </Button>
        }
      />

      {!cliReady ? (
        <Card className="mb-4 flex flex-wrap items-center gap-3 border-warn/30 bg-warn/5 p-4">
          <TriangleAlertIcon className="size-4 text-warn" />
          <div className="min-w-[260px] flex-1 text-[12px] text-mute">
            Lair CLI is not ready: PHP, Composer and the Laravel installer are required.
          </div>
          <Button variant="outline" size="sm" disabled={preparing} onClick={() => void prepareCli()}>
            {preparing ? <Loader2Icon className="animate-spin" data-icon="inline-start" /> : <DownloadIcon data-icon="inline-start" />}
            Prepare CLI
          </Button>
        </Card>
      ) : null}

      <div className="grid items-start gap-5 md:grid-cols-[1fr_360px]">
        <Card className="p-5">
          <div className="mb-4 text-[13.5px] font-semibold">Project details</div>
          <div className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="site-name">Project / site name</Label>
              <Input
                id="site-name"
                value={form.name}
                onChange={(event) => update("name", event.target.value)}
                placeholder="mi-proyecto"
                className="font-mono"
                disabled={creating}
              />
              {nameError ? <span className="text-[11px] text-bad">{nameError}</span> : null}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="site-parent">Parent folder</Label>
              <Input
                id="site-parent"
                value={form.parent}
                onChange={(event) => update("parent", event.target.value)}
                className="font-mono text-[12px]"
                disabled={creating}
              />
              <span className="text-[11px] text-mute">Must be inside your home directory.</span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label>Stack</Label>
                <Select value={form.stack} onValueChange={(value) => update("stack", String(value ?? "blade"))} items={Object.fromEntries(STACKS.map((item) => [item, item]))}>
                  <SelectTrigger aria-label="Stack"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectGroup>{STACKS.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectGroup></SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Database</Label>
                <Select value={form.database} onValueChange={(value) => chooseDatabase(String(value ?? "sqlite"))} items={Object.fromEntries(availableDatabases.map((item) => [item.id, item.id]))}>
                  <SelectTrigger aria-label="Database"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectGroup>{availableDatabases.map((item) => <SelectItem key={item.id} value={item.id}>{item.id}</SelectItem>)}</SelectGroup></SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Node manager</Label>
                <Select value={form.nodeManager} onValueChange={(value) => update("nodeManager", String(value ?? "npm"))} items={Object.fromEntries(NODE_MANAGERS.map((item) => [item, item]))}>
                  <SelectTrigger aria-label="Node manager"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectGroup>{NODE_MANAGERS.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectGroup></SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label>Testing</Label>
                <Select value={form.testing} onValueChange={(value) => update("testing", String(value ?? "pest"))} items={Object.fromEntries(TESTINGS.map((item) => [item, item]))}>
                  <SelectTrigger aria-label="Testing"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectGroup>{TESTINGS.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectGroup></SelectContent>
                </Select>
              </div>
            </div>

            {form.database !== "sqlite" ? (
              <div className="grid gap-3 rounded-xl border border-line bg-surface2 p-4 sm:grid-cols-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="db-name">Database name</Label>
                  <Input id="db-name" value={form.dbName} onChange={(event) => update("dbName", event.target.value.replace(/[^a-z0-9_]/gi, ""))} className="font-mono text-[12px]" />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="db-host">Host</Label>
                  <Input id="db-host" value={form.dbHost} onChange={(event) => update("dbHost", event.target.value)} className="font-mono text-[12px]" />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="db-port">Port</Label>
                  <Input id="db-port" value={form.dbPort} onChange={(event) => update("dbPort", event.target.value.replace(/\D/g, ""))} className="font-mono text-[12px]" />
                </div>
                {form.createDb ? (
                  <div className="grid gap-1.5 sm:col-span-3">
                    <Label htmlFor="db-password">Database password</Label>
                    <Input id="db-password" type="password" value={form.dbPassword} onChange={(event) => update("dbPassword", event.target.value)} />
                    {dbError ? <span className="text-[11px] text-bad">{dbError}</span> : null}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-col gap-1 rounded-xl border border-line px-4">
              {(
                [
                  ["secure", "Issue HTTPS certificate", "Caddy will issue the certificate with tls internal"],
                  ["createDb", "Create the database", form.database === "sqlite" ? "SQLite is created with the project" : "Creates the DB in the selected service"],
                  ["startService", "Start the database service", "If the service is stopped"],
                  ["git", "Initialize Git", "git init en el proyecto"],
                  ["auth", "Laravel authentication", "Disable it to pass --no-authentication"],
                ] as const
              ).map(([key, label, description], index) => (
                <div key={key} className={cn("flex items-center justify-between gap-3 py-3", index > 0 && "border-t border-line")}>
                  <div>
                    <div className="text-[12.5px] font-medium">{label}</div>
                    <div className="text-[11px] text-mute">{description}</div>
                  </div>
                  <Switch checked={form[key]} onCheckedChange={(checked) => update(key, checked)} disabled={creating} />
                </div>
              ))}
            </div>

            {form.secure && !caddy ? (
              <div className="flex items-center gap-3 rounded-xl border border-warn/30 bg-warn/5 px-4 py-3">
                <ShieldCheckIcon className="size-4 text-warn" />
                <span className="flex-1 text-[11.5px] text-mute">Caddy is stopped; the site will not serve HTTPS until it is started.</span>
                <Button variant="outline" size="sm" onClick={() => void startCaddy()}>Start Caddy</Button>
              </div>
            ) : null}

            <div className="flex justify-end gap-2">
              <Button variant="ghost" disabled={creating} onClick={onBack}>Cancel</Button>
              <Button disabled={!canCreate} onClick={() => void create()}>
                {creating ? <Loader2Icon className="animate-spin" data-icon="inline-start" /> : <PlayIcon data-icon="inline-start" />}
                {creating ? "Creating…" : "Create site"}
              </Button>
            </div>
          </div>
        </Card>

        <div className="flex flex-col gap-5">
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2 text-[13.5px] font-semibold">
              <ServerIcon className="size-4 text-accent-fg" />
              Installed environment
            </div>
            <div className="flex flex-col gap-2 font-mono text-[11.5px]">
              <div className="flex justify-between"><span className="text-mute">PHP</span><span>{environment?.php ?? "—"}</span></div>
              <div className="flex justify-between"><span className="text-mute">Node</span><span>{environment?.node ?? "—"}</span></div>
              <div className="flex justify-between"><span className="text-mute">Composer</span><span>{environment?.composer ?? "—"}</span></div>
              <div className="flex justify-between"><span className="text-mute">Laravel</span><span>{environment?.laravel ?? "—"}</span></div>
              <div className="flex justify-between"><span className="text-mute">Projects dir</span><span className="truncate">{environment?.parent ?? "—"}</span></div>
            </div>
            <div className="mt-4 border-t border-line pt-3">
              <div className="mb-2 text-[10px] font-semibold tracking-wider text-mute uppercase">Database services</div>
              <div className="flex flex-col gap-1.5">
                {DATABASES.map((item) => {
                  const available = availableDatabases.some((db) => db.id === item.id);
                  const running = services.some((service) => service.status === "running" && service.type.toLowerCase().includes(item.id));
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!available}
                      onClick={() => chooseDatabase(item.id)}
                      className={cn(
                        "flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-left font-mono text-[11.5px] transition",
                        form.database === item.id ? "border-coral-500/50 bg-coral-500/10" : "border-line bg-surface2",
                        !available && "cursor-not-allowed opacity-40",
                      )}
                    >
                      {available ? <CheckIcon className="size-3 text-ok" /> : <CircleAlertIcon className="size-3 text-mute" />}
                      <span className="flex-1">{item.id}</span>
                      {available ? <StatusPill tone={running ? "ok" : "mute"}>{running ? "running" : "installed"}</StatusPill> : <StatusBadge tone="mute">missing</StatusBadge>}
                    </button>
                  );
                })}
              </div>
            </div>
          </Card>

          <Card className="gap-0 overflow-hidden p-0">
            <div className="border-b border-line bg-surface2 px-4 py-2.5 text-[12px] font-semibold">Creation log</div>
            <div className="console-scroll h-52 overflow-y-auto p-3 font-mono text-[11px] leading-[1.7]" style={{ background: "#0C0B10", color: "#E8E6EE" }}>
              {logs.length === 0 ? (
                <span style={{ color: "#6B6875" }}>Waiting for creation…</span>
              ) : (
                logs.map((line, index) => <div key={index} className="break-all">{line}</div>)
              )}
            </div>
            {progress ? (
              <div className="border-t border-line px-4 py-2.5">
                <div className="mb-1 flex justify-between font-mono text-[10px] text-mute">
                  <span>{progress.phase}</span><span>{progress.percent}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface3">
                  <div className="h-full rounded-full bg-accent-fg" style={{ width: `${progress.percent}%` }} />
                </div>
              </div>
            ) : null}
          </Card>
        </div>
      </div>
    </>
  );
}
