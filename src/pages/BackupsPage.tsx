import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ArchiveIcon,
  DatabaseIcon,
  DownloadIcon,
  PackageIcon,
  PlusIcon,
  RotateCcwIcon,
  RotateCwIcon,
  Settings2Icon,
  Trash2Icon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { PageHeader } from "@/components/lair/PageHeader";
import { StatTile } from "@/components/lair/StatTile";
import { StatusBadge } from "@/components/lair/StatusBadge";
import type { Site } from "@/data/lair";
import { agoLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

const RETENTIONS = { "7": "7 days", "14": "14 days", "30": "30 days", "90": "90 days" };
const SCHEDULES = { hourly: "Hourly", daily: "Daily", weekly: "Weekly" };

export function BackupsPage() {
  const [items, setItems] = useState<LairBackupFile[]>([]);
  const [settings, setSettings] = useState<LairBackupSettings>({
    auto: false,
    retention: 14,
    schedule: "daily",
  });
  const [sites, setSites] = useState<Site[]>([]);
  const [source, setSource] = useState("~/Lair");
  const [kind, setKind] = useState<"full" | "db">("full");
  const [busy, setBusy] = useState<string | null>(null);
  const settingsRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    setItems(await window.lair.backups.list());
  }, []);

  useEffect(() => {
    void refresh();
    void window.lair.backups.settings().then(setSettings);
    void window.lair.settings.read().then((stored) => {
      if (Array.isArray(stored.sites)) setSites(stored.sites as Site[]);
    });
  }, [refresh]);

  const updateSettings = (next: LairBackupSettings) => {
    setSettings(next);
    void window.lair.backups.setSettings(next);
  };

  const createNow = async () => {
    const site = sites.find((item) => item.path === source);
    setBusy("create");
    try {
      const result = await window.lair.backups.create(source, site?.name ?? "site", kind);
      if (!result.ok) toast.error(result.error ?? "No se pudo crear el backup.");
      else {
        toast.success(`Backup of ${site?.name ?? source} created.`);
        await refresh();
      }
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "No se pudo crear el backup.");
    } finally {
      setBusy(null);
    }
  };

  const totalSize = items.reduce((sum, item) => sum + parseInt(item.size, 10), 0);
  const lastRun = items.length
    ? agoLabel(Date.now() - Math.max(...items.map((item) => item.createdAt)))
    : "never";

  return (
    <>
      <PageHeader
        eyebrow="Tools"
        title="Backups"
        description="Snapshot sites and databases — restore in one click, retention handled automatically."
        actions={
          <>
            <Button
              variant="outline"
              disabled={busy !== null}
              onClick={() => void createNow()}
            >
              {busy === "create" ? (
                <RotateCwIcon className="animate-spin" data-icon="inline-start" />
              ) : (
                <PlusIcon data-icon="inline-start" />
              )}
              Backup now
            </Button>
            <Button
              onClick={() => {
                settingsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
            >
              <Settings2Icon data-icon="inline-start" />
              Settings
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Select
          value={source}
          onValueChange={(value) => setSource(String(value))}
          items={{
            "~/Lair": "Lair workspace",
            ...Object.fromEntries(sites.map((site) => [site.path, site.name])),
          }}
        >
          <SelectTrigger className="h-9 w-56" aria-label="Backup source">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="~/Lair">Lair workspace</SelectItem>
              {sites.map((site) => (
                <SelectItem key={site.id} value={site.path}>
                  {site.name}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <Select
          value={kind}
          onValueChange={(value) => setKind(value as "full" | "db")}
          items={{ full: "Full site", db: "Database" }}
        >
          <SelectTrigger className="h-9 w-36" aria-label="Backup type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              <SelectItem value="full">Full site</SelectItem>
              <SelectItem value="db">Database</SelectItem>
            </SelectGroup>
          </SelectContent>
        </Select>
        <span className="truncate font-mono text-[11px] text-mute">{source}</span>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <StatTile label="Total backups" value={String(items.length)} />
        <StatTile label="Total size" value={`${totalSize} MB`} />
        <StatTile label="Auto retention" value={`${settings.retention} days`} />
        <StatTile label="Last run" value={lastRun} />
      </div>

      <Card className="gap-0 overflow-hidden p-0">
        <div className="flex items-center gap-2 border-b border-line bg-surface2 px-5 py-3.5">
          <span className="flex items-center gap-2 text-[13.5px] font-semibold">
            <ArchiveIcon className="size-4 text-accent-fg" />
            Backup history
          </span>
          <span className="ml-auto font-mono text-[11px] text-mute">
            {items.length} backups
          </span>
        </div>

        {items.length === 0 ? (
          <Empty className="border-0 py-14">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ArchiveIcon />
              </EmptyMedia>
              <EmptyTitle>No backups yet</EmptyTitle>
              <EmptyDescription>
                Create your first backup to protect your local data.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          items.map((item) => {
            const full = item.type === "full";
            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4 transition last:border-0 hover:bg-surface2"
              >
                <span
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-[10px]",
                    full ? "bg-pro/10 text-pro" : "bg-info/10 text-info",
                  )}
                >
                  {full ? (
                    <PackageIcon className="size-4" />
                  ) : (
                    <DatabaseIcon className="size-4" />
                  )}
                </span>
                <div className="min-w-[180px] flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[13px] font-semibold">
                    {item.site}
                    <StatusBadge tone={full ? "pro" : "info"}>
                      {full ? "Full site" : "Database"}
                    </StatusBadge>
                    <StatusBadge tone={item.auto ? "mute" : "coral"}>
                      {item.auto ? "Auto" : "Manual"}
                    </StatusBadge>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-mute">
                    {item.size} · {agoLabel(Date.now() - item.createdAt)} ago
                  </div>
                </div>
                <div className="ml-auto flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy !== null}
                    onClick={() => {
                      if (!window.confirm(`Restaurar ${item.id} sobre ${source}?`)) return;
                      void (async () => {
                        setBusy(item.id);
                        try {
                          const result = await window.lair.backups.restore(item.id, source);
                          if (!result.ok) toast.error(result.error ?? "Restore failed.");
                          else toast.success(`Backup restaurado en ${source}.`);
                        } catch (cause) {
                          toast.error(cause instanceof Error ? cause.message : "Restore failed.");
                        } finally {
                          setBusy(null);
                        }
                      })();
                    }}
                  >
                    <RotateCcwIcon data-icon="inline-start" />
                    Restore
                  </Button>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={`Open ${item.site} backup folder`}
                    onClick={() => {
                      void window.lair.backups.open(item.id).then((result) => {
                        if (!result.ok) toast.error(result.error ?? "No se pudo abrir.");
                      });
                    }}
                  >
                    <DownloadIcon />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="hover:text-bad"
                    aria-label={`Delete ${item.site} backup`}
                    disabled={busy !== null}
                    onClick={() => {
                      void (async () => {
                        await window.lair.backups.delete(item.id);
                        await refresh();
                        toast.warning("Backup deleted.");
                      })();
                    }}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </Card>

      <Card ref={settingsRef} className="mt-4 p-5">
        <div className="mb-3 flex items-center gap-2 text-[13.5px] font-semibold">
          <Settings2Icon className="size-4 text-accent-fg" />
          Automatic backups
        </div>
        <div className="flex items-center justify-between gap-4 py-2.5">
          <div>
            <div className="text-[13px] font-medium">Enable auto backups</div>
            <div className="mt-0.5 text-[11.5px] text-mute">
              Create daily snapshots of all sites and databases
            </div>
          </div>
          <Switch
            checked={settings.auto}
            onCheckedChange={(value) => updateSettings({ ...settings, auto: value })}
          />
        </div>
        <Separator />
        <div className="flex items-center justify-between gap-4 py-2.5">
          <div>
            <div className="text-[13px] font-medium">Retention</div>
            <div className="mt-0.5 text-[11.5px] text-mute">
              Delete backups older than this
            </div>
          </div>
          <Select
            value={String(settings.retention)}
            onValueChange={(value) =>
              updateSettings({ ...settings, retention: Number(value) })
            }
            items={RETENTIONS}
          >
            <SelectTrigger className="w-32" aria-label="Retention">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {Object.entries(RETENTIONS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
        <Separator />
        <div className="flex items-center justify-between gap-4 py-2.5">
          <div>
            <div className="text-[13px] font-medium">Schedule</div>
            <div className="mt-0.5 text-[11.5px] text-mute">
              When to run automatic backups
            </div>
          </div>
          <Select
            value={settings.schedule}
            onValueChange={(value) =>
              updateSettings({
                ...settings,
                schedule: value as LairBackupSettings["schedule"],
              })
            }
            items={SCHEDULES}
          >
            <SelectTrigger className="w-32" aria-label="Schedule">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {Object.entries(SCHEDULES).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </Card>
    </>
  );
}
