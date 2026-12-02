import { useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2Icon,
  CrownIcon,
  FolderOpenIcon,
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
import { parkedPaths } from "@/data/lair";

const TLD_LABELS = { test: ".test", localhost: ".localhost", local: ".local" };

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
  const [settings, setSettings] = useState({
    login: true,
    autostart: true,
    menubar: true,
    updates: true,
  });
  const [tld, setTld] = useState<keyof typeof TLD_LABELS>("test");
  const [paths, setPaths] = useState(parkedPaths);

  const toggle = (key: keyof typeof settings) => (checked: boolean) =>
    setSettings((prev) => ({ ...prev, [key]: checked }));

  return (
    <>
      <PageHeader
        eyebrow="Configuration"
        title="General"
        description="Parked directories, startup behavior and your Lair Pro license."
      />

      <div className="grid items-start gap-5 md:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-5">
          <Card className="p-5">
            <div className="mb-1 flex items-center justify-between">
              <div className="flex items-center gap-2 text-[14px] font-semibold">
                <FolderOpenIcon className="size-4 text-accent-fg" />
                Parked directories
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => toast.info("Directory picker is not wired yet.")}
              >
                <PlusIcon data-icon="inline-start" />
                Add path
              </Button>
            </div>
            <p className="mb-4 text-[12.5px] text-mute">
              Every project inside these folders is automatically served as{" "}
              <span className="font-mono text-accent-fg">name{TLD_LABELS[tld]}</span>
            </p>

            <div className="overflow-hidden rounded-xl border border-line">
              {paths.map((path) => (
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
                    onClick={() => {
                      setPaths((prev) => prev.filter((item) => item.id !== path.id));
                      toast.warning("Path removed.");
                    }}
                  >
                    <XIcon />
                  </Button>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-2 flex items-center gap-2 text-[14px] font-semibold">
              <PowerIcon className="size-4 text-accent-fg" />
              Startup &amp; behavior
            </div>
            <SettingRow
              label="Launch at login"
              description="Start Lair automatically when you sign in"
            >
              <Switch checked={settings.login} onCheckedChange={toggle("login")} />
            </SettingRow>
            <Separator />
            <SettingRow
              label="Auto-start services"
              description="Bring every installed service up when Lair launches"
            >
              <Switch
                checked={settings.autostart}
                onCheckedChange={toggle("autostart")}
              />
            </SettingRow>
            <Separator />
            <SettingRow
              label="Show in menu bar"
              description="Keep the quick-access icon in the system tray"
            >
              <Switch checked={settings.menubar} onCheckedChange={toggle("menubar")} />
            </SettingRow>
            <Separator />
            <SettingRow
              label="Automatic updates"
              description="Download new Lair versions in the background"
            >
              <Switch checked={settings.updates} onCheckedChange={toggle("updates")} />
            </SettingRow>
            <Separator />
            <div className="flex items-center justify-between gap-4 pt-3.5">
              <div>
                <Label className="text-[13.5px] font-medium">Local TLD</Label>
                <div className="mt-0.5 text-[12px] text-mute">
                  Domain suffix used for all local sites
                </div>
              </div>
              <Select
                value={tld}
                onValueChange={(value) => setTld(value as keyof typeof TLD_LABELS)}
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
            <div className="mb-4 flex items-center gap-2 text-[14px] font-semibold">
              <CrownIcon className="size-4 text-pro" />
              Lair Pro license
            </div>
            <div className="mb-4 rounded-xl border border-ok/25 bg-ok/8 p-4">
              <div className="mb-2 flex items-center gap-2">
                <CheckCircle2Icon className="size-4 text-ok" />
                <span className="text-[13px] font-bold text-ok">License active</span>
              </div>
              <div className="flex flex-col gap-1 text-[12.5px] text-ink2">
                <div>dev@lair.local</div>
                <div className="font-mono text-[11.5px] text-mute">
                  LAIR-PRO-7F2A-9C1E
                </div>
                <div className="text-[11.5px] text-mute">Renews Nov 30, 2027</div>
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1">
                Manage
              </Button>
              <Button
                variant="destructive"
                onClick={() => toast.warning("License deactivated.")}
              >
                Deactivate
              </Button>
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2 text-[14px] font-semibold">
              <SparklesIcon className="size-4 text-accent-fg" />
              About
            </div>
            <div className="flex flex-col gap-1.5 font-mono text-[12.5px] text-mute">
              <div>Lair 1.0.0 (build 2026.11.30)</div>
              <div>Electron · React 19 · webpack</div>
              <div>PHP-FPM · Nginx · dnsmasq</div>
            </div>
            <Button
              variant="outline"
              className="mt-4 w-full"
              onClick={() => toast.success("Lair 1.0.0 is the latest version.")}
            >
              <RefreshCwIcon data-icon="inline-start" />
              Check for updates
            </Button>
          </Card>
        </div>
      </div>
    </>
  );
}
