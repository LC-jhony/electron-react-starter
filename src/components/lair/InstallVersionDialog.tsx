import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { DownloadIcon, Loader2Icon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusBadge } from "@/components/lair/StatusBadge";

type Channel = "stable" | "beta" | "experimental";

const CHANNELS: { id: Channel; label: string }[] = [
  { id: "stable", label: "Stable" },
  { id: "beta", label: "Beta" },
  { id: "experimental", label: "Experimental" },
];

export function InstallVersionDialog({
  open,
  onOpenChange,
  packageName,
  title,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  packageName: string;
  title: string;
}) {
  const [channel, setChannel] = useState<Channel>("stable");
  const [versions, setVersions] = useState<LairToolVersion[]>([]);
  const [installed, setInstalled] = useState<LairInstalledTool[]>([]);
  const [manifest, setManifest] = useState<LairManifestInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catalog, tools] = await Promise.all([
        window.lair.devenv.available(channel),
        window.lair.devenv.installed(),
      ]);
      if (catalog.ok && catalog.versions) {
        setVersions(
          catalog.versions.filter((version) => version.package === packageName),
        );
        setManifest(catalog.info ?? null);
      } else {
        setVersions([]);
        setError(catalog.error ?? "No manifest available.");
      }
      setInstalled(tools);
    } catch (cause) {
      setVersions([]);
      setError(cause instanceof Error ? cause.message : "devenv is unavailable.");
    } finally {
      setLoading(false);
    }
  }, [channel, packageName]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const install = async (tool: LairToolVersion) => {
    const key = `${tool.package}@${tool.version}`;
    setBusy(key);
    try {
      const result = await window.lair.devenv.install(tool.package, tool.version, channel);
      if (result.ok) {
        toast.success(`${tool.package} ${tool.version} installed.`);
        setInstalled(await window.lair.devenv.installed());
      } else {
        toast.error(result.error ?? "Install failed.");
      }
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Install failed.");
    } finally {
      setBusy(null);
    }
  };

  const isInstalled = (tool: LairToolVersion) =>
    installed.some((item) => item.package === tool.package && item.version === tool.version);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Versions come from the signed devenv manifest and are verified before
            unpacking into your local tool store.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-2">
          <Select
            value={channel}
            onValueChange={(value) => setChannel(value as Channel)}
            items={Object.fromEntries(CHANNELS.map((item) => [item.id, item.label]))}
          >
            <SelectTrigger className="h-8 w-36" aria-label="Release channel">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CHANNELS.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-[11.5px] text-mute">
            {manifest
              ? `platform ${manifest.platform} · expires ${manifest.expires.slice(0, 10)}`
              : "manifest not loaded"}
          </span>
        </div>

        <div className="max-h-[360px] overflow-y-auto rounded-xl border border-line">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-[12px] text-mute">
              <Loader2Icon className="size-4 animate-spin" />
              Verifying manifest…
            </div>
          ) : error ? (
            <div className="px-4 py-6 text-[12px]">
              <div className="font-medium text-warn">No catalog available</div>
              <p className="mt-1 text-mute">{error}</p>
              <p className="mt-2 text-mute">
                The interface reads <span className="font-mono">manifest.json</span> from
                the devenv releases. Until those are published, installs cannot run.
              </p>
            </div>
          ) : versions.length === 0 ? (
            <div className="px-4 py-6 text-[12px] text-mute">
              This channel has no {packageName} builds for your platform yet.
            </div>
          ) : (
            versions.map((tool) => (
              <div
                key={`${tool.package}-${tool.version}-${tool.build}`}
                className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5 last:border-0"
              >
                <div className="min-w-[130px] flex-1">
                  <div className="flex items-center gap-1.5 font-mono text-[12.5px] font-semibold">
                    {tool.version}
                    <span className="text-[10px] font-normal text-mute">
                      build {tool.build}
                    </span>
                    {tool.lts ? <Badge variant="secondary">LTS</Badge> : null}
                    {tool.prerelease ? <Badge variant="outline">pre</Badge> : null}
                  </div>
                  <div className="mt-0.5 text-[11px] text-mute">
                    {(tool.size / 1024 / 1024).toFixed(1)} MB ·{" "}
                    {tool.published.slice(0, 10)}
                  </div>
                </div>
                {isInstalled(tool) ? <StatusBadge tone="ok">Installed</StatusBadge> : null}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy !== null}
                  onClick={() => void install(tool)}
                >
                  {busy === `${tool.package}@${tool.version}` ? (
                    <Loader2Icon className="animate-spin" data-icon="inline-start" />
                  ) : (
                    <DownloadIcon data-icon="inline-start" />
                  )}
                  {isInstalled(tool) ? "Reinstall" : "Install"}
                </Button>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
