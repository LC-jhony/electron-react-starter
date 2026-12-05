import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  FolderOpenIcon,
  Loader2Icon,
  PlusIcon,
  PowerIcon,
  RefreshCwIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { PageHeader } from "@/components/lair/PageHeader";
import { StatTile } from "@/components/lair/StatTile";
import { StatusBadge } from "@/components/lair/StatusBadge";

const TLD_LABELS = { test: ".test", localhost: ".localhost", local: ".local" };

type ParkedPath = { id: string; path: string; sites: number };
type GeneralSettings = {
  login: boolean;
  autostart: boolean;
  menubar: boolean;
  updates: boolean;
  tld: keyof typeof TLD_LABELS;
};

const DEFAULTS: GeneralSettings = {
  login: true,
  autostart: true,
  menubar: true,
  updates: true,
  tld: "test",
};

function SettingRow({
  label,
  description,
  children,
}: {
  label: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <div>
        <div className="text-[13.5px] font-medium">{label}</div>
        <div className="mt-0.5 text-[12px] text-mute">{description}</div>
      </div>
      {children}
    </div>
  );
}

export function GeneralPage() {
  const [settings, setSettings] = useState<GeneralSettings>(DEFAULTS);
  const [paths, setPaths] = useState<ParkedPath[]>([]);
  const [platform, setPlatform] = useState(window.lair.platform);
  const [appVersion, setAppVersion] = useState(window.lair.appVersion);
  const [devenvVersion, setDevenvVersion] = useState("");
  const [update, setUpdate] = useState<LairUpdateState>({ status: "idle" });
  const [toolUpdates, setToolUpdates] = useState<LairToolUpdatesState>({
    ok: true,
    updates: [],
  });
  const [checkingTools, setCheckingTools] = useState(false);
  const [metrics, setMetrics] = useState<{
    rssMb: number;
    heapMb: number;
    gpu: string;
    uptimeSec: number;
  } | null>(null);

  useEffect(() => {
    void (async () => {
      const stored = await window.lair.settings.read();
      if (stored.general) {
        setSettings({
          login: stored.general.login ?? DEFAULTS.login,
          autostart: stored.general.autostart ?? DEFAULTS.autostart,
          menubar: stored.general.menubar ?? DEFAULTS.menubar,
          updates: stored.general.updates ?? DEFAULTS.updates,
          tld: (stored.general.tld as keyof typeof TLD_LABELS) ?? DEFAULTS.tld,
        });
      }
      if (Array.isArray(stored.parkedPaths)) {
        setPaths(stored.parkedPaths as ParkedPath[]);
      }
      const version = await window.lair.devenv.version();
      if (version.ok) setDevenvVersion(version.version);
    })();
  }, []);

  useEffect(() => window.lair.onUpdate(setUpdate), []);
  useEffect(() => window.lair.updates.onState(setToolUpdates), []);

  useEffect(() => {
    let alive = true;
    const load = () => {
      void window.lair.metrics().then((value) => {
        if (alive) setMetrics(value);
      });
    };
    load();
    const timer = window.setInterval(load, 3000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  const persist = (next: GeneralSettings, nextPaths = paths) => {
    setSettings(next);
    void window.lair.settings.write({ general: next, parkedPaths: nextPaths });
  };

  const toggle = (key: keyof GeneralSettings) => (checked: boolean) =>
    persist({ ...settings, [key]: checked });

  const addPath = async () => {
    const picked = await window.lair.pickFolder();
    if (!picked.ok || !picked.path) {
      toast.info("Selection cancelled.");
      return;
    }
    if (paths.some((item) => item.path === picked.path)) {
      toast.info("That folder is already added.");
      return;
    }
    const next = [
      ...paths,
      { id: `p${Date.now()}`, path: picked.path, sites: 0 },
    ];
    setPaths(next);
    void window.lair.settings.write({ general: settings, parkedPaths: next });
    toast.success(`${picked.path} added.`);
  };

  const removePath = (id: string) => {
    const next = paths.filter((item) => item.id !== id);
    setPaths(next);
    void window.lair.settings.write({ general: settings, parkedPaths: next });
    toast.warning("Path removed.");
  };

  const updateLabel = useMemo(() => {
    switch (update.status) {
      case "checking":
        return "Checking…";
      case "available":
        return `Available: ${update.version}`;
      case "downloading":
        return `Downloading ${update.percent}%`;
      case "downloaded":
        return "Downloaded";
      case "error":
        return update.message;
      default:
        return "Check for updates";
    }
  }, [update]);

  return (
    <>
      <PageHeader
        eyebrow="Configuration"
        title="General"
        description="Parked directories, local preferences and runtime information."
      />

      <div className="grid items-start gap-5 md:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-5">
          <Card className="p-5">
            <div className="mb-1 flex items-center justify-between">
              <div className="flex items-center gap-2 text-[14px] font-semibold">
                <FolderOpenIcon className="size-4 text-accent-fg" />
                Parked directories
              </div>
              <Button variant="outline" size="sm" onClick={() => void addPath()}>
                <PlusIcon data-icon="inline-start" />
                Add path
              </Button>
            </div>
            <p className="mb-4 text-[12.5px] text-mute">
              Projects served as{" "}
              <span className="font-mono text-accent-fg">name{TLD_LABELS[settings.tld]}</span>.
              Paths are saved in Lair local settings.
            </p>

            <div className="overflow-hidden rounded-xl border border-line">
              {paths.length === 0 ? (
                <div className="px-4 py-8 text-center text-[11.5px] text-mute">
                  No folders added.
                </div>
              ) : (
                paths.map((path) => (
                  <div
                    key={path.id}
                    className="group flex items-center gap-3 border-b border-line bg-surface2 px-4 py-3 transition last:border-0 hover:bg-surface3"
                  >
                    <FolderOpenIcon className="size-4 shrink-0 text-mute" />
                    <span className="flex-1 truncate font-mono text-[12.5px]">
                      {path.path}
                    </span>
                    <span className="text-[11px] text-mute">
                      {path.sites} site{path.sites === 1 ? "" : "s"}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${path.path}`}
                      className="opacity-0 transition group-hover:opacity-100"
                      onClick={() => removePath(path.id)}
                    >
                      <XIcon />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-2 flex items-center gap-2 text-[14px] font-semibold">
              <PowerIcon className="size-4 text-accent-fg" />
              Startup &amp; behavior
            </div>
            <SettingRow
              label="Launch at login"
              description="Preference saved in Lair (native integration unavailable in this build)"
            >
              <Switch checked={settings.login} onCheckedChange={toggle("login")} />
            </SettingRow>
            <Separator />
            <SettingRow
              label="Auto-start services"
              description="Preferencia guardada en Lair"
            >
              <Switch
                checked={settings.autostart}
                onCheckedChange={toggle("autostart")}
              />
            </SettingRow>
            <Separator />
            <SettingRow
              label="Show in menu bar"
              description="Preferencia guardada en Lair"
            >
              <Switch checked={settings.menubar} onCheckedChange={toggle("menubar")} />
            </SettingRow>
            <Separator />
            <SettingRow
              label="Automatic updates"
              description="Controls whether electron-updater downloads new versions"
            >
              <Switch checked={settings.updates} onCheckedChange={toggle("updates")} />
            </SettingRow>
            <Separator />
            <div className="flex items-center justify-between gap-4 pt-3.5">
              <div>
                <Label className="text-[13.5px] font-medium">Local TLD</Label>
                <div className="mt-0.5 text-[12px] text-mute">
                  Sufijo mostrado para los sitios locales
                </div>
              </div>
              <Select
                value={settings.tld}
                onValueChange={(value) =>
                  persist({ ...settings, tld: value as keyof typeof TLD_LABELS })
                }
                items={TLD_LABELS}
              >
                <SelectTrigger className="w-32 font-mono" aria-label="Local TLD">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {Object.entries(TLD_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-5">
          <Card className="p-5">
            <div className="mb-1 flex items-center gap-2 text-[14px] font-semibold">
              <RefreshCwIcon className="size-4 text-accent-fg" />
              Tool updates
            </div>
            <p className="mb-3 text-[11.5px] text-mute">
              PHP, Node, Composer, Laravel Installer and services — compared with the
              signed catalog.
            </p>
            <Button
              variant="outline"
              className="w-full"
              disabled={checkingTools}
              onClick={() => {
                setCheckingTools(true);
                void window.lair.updates
                  .check()
                  .then((result) => {
                    setToolUpdates(result);
                    if (!result.ok) toast.error(result.error ?? "No se pudo comprobar.");
                    else if (result.updates.length === 0) toast.success("Everything is up to date.");
                  })
                  .finally(() => setCheckingTools(false));
              }}
            >
              {checkingTools ? (
                <Loader2Icon className="animate-spin" data-icon="inline-start" />
              ) : (
                <RefreshCwIcon data-icon="inline-start" />
              )}
              Check updates
            </Button>
            <div className="mt-3 flex flex-col gap-1.5">
              {!toolUpdates.ok ? (
                <div className="text-[11px] text-warn">
                  {toolUpdates.error ?? "Catalog unavailable."}
                </div>
              ) : toolUpdates.updates.length === 0 ? (
                <div className="text-[11px] text-mute">Sin novedades.</div>
              ) : (
                toolUpdates.updates.map((item) => (
                  <div
                    key={item.package}
                    className="flex items-center gap-2 rounded-lg border border-line bg-surface2 px-3 py-2"
                  >
                    <span className="min-w-0 flex-1 truncate font-mono text-[11px]">
                      {item.package} · {item.current} → {item.latest}
                    </span>
                    <StatusBadge tone={item.kind === "update" ? "warn" : "info"}>
                      {item.kind === "update" ? "Update" : "Available"}
                    </StatusBadge>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2 text-[14px] font-semibold">
              <PowerIcon className="size-4 text-accent-fg" />
              Runtime usage
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <StatTile label="Lair RAM" value={`${metrics?.rssMb ?? "—"} MB`} />
              <StatTile label="JS heap" value={`${metrics?.heapMb ?? "—"} MB`} />
              <StatTile
                label="Uptime"
                value={
                  metrics
                    ? `${Math.floor(metrics.uptimeSec / 60)}m ${metrics.uptimeSec % 60}s`
                    : "—"
                }
              />
              <StatTile label="GPU" value={metrics?.gpu ?? "—"} />
            </div>
            <p className="mt-3 text-[11px] text-mute">
              Memory of the Lair main process and Electron renderer; no system-wide data.
            </p>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2 text-[14px] font-semibold">
              <SparklesIcon className="size-4 text-accent-fg" />
              About
            </div>
            <div className="flex flex-col gap-1.5 font-mono text-[12.5px] text-mute">
              <div>Lair {appVersion}</div>
              <div>{platform}</div>
              <div>devenv {devenvVersion || "not available"}</div>
              <div>Electron · React · webpack</div>
            </div>
            <Button
              variant="outline"
              className="mt-4 w-full"
              disabled={update.status === "checking" || update.status === "downloading"}
              onClick={() => void window.lair.checkForUpdates()}
            >
              <RefreshCwIcon data-icon="inline-start" />
              {updateLabel}
            </Button>
          </Card>
        </div>
      </div>
    </>
  );
}
