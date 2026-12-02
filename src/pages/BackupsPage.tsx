import { useState } from "react";
import { toast } from "sonner";
import {
  ArchiveIcon,
  DatabaseIcon,
  DownloadIcon,
  PackageIcon,
  PlusIcon,
  RotateCcwIcon,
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
import {
  backups as initialBackups,
  backupSettings,
  type Backup,
} from "@/data/lair";
import { agoLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

const RETENTIONS = { "7": "7 days", "14": "14 days", "30": "30 days", "90": "90 days" };
const SCHEDULES = { hourly: "Hourly", daily: "Daily", weekly: "Weekly" };

export function BackupsPage() {
  const [items, setItems] = useState<Backup[]>(initialBackups);
  const [auto, setAuto] = useState(backupSettings.auto);
  const [retention, setRetention] = useState(String(backupSettings.retention));
  const [schedule, setSchedule] = useState(backupSettings.schedule);

  const totalSize = items.reduce((sum, item) => sum + parseInt(item.size, 10), 0);
  const lastRun = items.length
    ? agoLabel(Date.now() - Math.min(...items.map((item) => item.createdAt)))
    : "never";

  return (
    <>
      <PageHeader
        eyebrow="Tools"
        title="Backups"
        description="Snapshot sites and databases — restore in one click, retention handled automatically."
        actions={
          <>
            <Button variant="outline" onClick={() => toast.info("Backup wizard is not wired yet.")}>
              <PlusIcon data-icon="inline-start" />
              Backup now
            </Button>
            <Button onClick={() => toast.info("Scroll down for backup settings.")}>
              <Settings2Icon data-icon="inline-start" />
              Settings
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <StatTile label="Total backups" value={String(items.length)} />
        <StatTile label="Total size" value={`${totalSize} MB`} />
        <StatTile label="Auto retention" value={`${retention} days`} />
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
                    onClick={() => toast.info(`Restoring ${item.site}…`)}
                  >
                    <RotateCcwIcon data-icon="inline-start" />
                    Restore
                  </Button>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={`Download ${item.site} backup`}
                    onClick={() => toast.info("Downloading…")}
                  >
                    <DownloadIcon />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="hover:text-bad"
                    aria-label={`Delete ${item.site} backup`}
                    onClick={() => {
                      setItems((prev) => prev.filter((entry) => entry.id !== item.id));
                      toast.warning("Backup deleted.");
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

      <Card className="mt-4 p-5">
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
          <Switch checked={auto} onCheckedChange={setAuto} />
        </div>
        <Separator />
        <div className="flex items-center justify-between gap-4 py-2.5">
          <div>
            <div className="text-[13px] font-medium">Retention</div>
            <div className="mt-0.5 text-[11.5px] text-mute">
              Delete backups older than this
            </div>
          </div>
          <Select value={retention} onValueChange={(value) => setRetention(String(value))} items={RETENTIONS}>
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
            value={schedule}
            onValueChange={(value) => setSchedule(value as typeof schedule)}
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
