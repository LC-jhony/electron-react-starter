import { useState } from "react";
import { toast } from "sonner";
import { DownloadIcon, FileCodeIcon, PuzzleIcon, RotateCwIcon, SlidersHorizontalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/lair/PageHeader";
import { StatusBadge } from "@/components/lair/StatusBadge";
import { phpVersions } from "@/data/lair";
import { cn } from "@/lib/utils";

const EXTENSIONS = [
  { id: "opcache", label: "OPcache", description: "Bytecode cache for faster requests" },
  { id: "xdebug", label: "Xdebug", description: "Step debugging & profiling" },
  { id: "redis", label: "Redis", description: "Native Redis client" },
  { id: "imagick", label: "Imagick", description: "Image processing" },
  { id: "intl", label: "Intl", description: "Internationalization" },
  { id: "pcov", label: "PCOV", description: "Code coverage driver" },
];

const LIMITS = [
  { id: "memory", label: "memory_limit", min: 128, max: 1024, step: 128, unit: "M", hint: "Max memory per script", initial: 512 },
  { id: "exec", label: "max_execution_time", min: 30, max: 300, step: 30, unit: "s", hint: "Script timeout", initial: 60 },
  { id: "upload", label: "upload_max_filesize", min: 2, max: 256, step: 2, unit: "M", hint: "Largest uploaded file", initial: 64 },
  { id: "post", label: "post_max_size", min: 2, max: 256, step: 2, unit: "M", hint: "Largest POST body", initial: 64 },
];

export function PhpPage() {
  const [globalVersion, setGlobalVersion] = useState("8.4.14");
  const [extensions, setExtensions] = useState<Record<string, boolean>>({
    opcache: true,
    xdebug: true,
    redis: true,
    imagick: false,
    intl: true,
    pcov: false,
  });
  const [limits, setLimits] = useState<Record<string, number>>(
    Object.fromEntries(LIMITS.map((limit) => [limit.id, limit.initial])),
  );

  return (
    <>
      <PageHeader
        eyebrow="Runtimes"
        title="PHP"
        description="Multiple versions side by side — switch globally or per site, tune limits live."
        actions={
          <>
            <Button variant="outline">
              <FileCodeIcon data-icon="inline-start" />
              Edit php.ini
            </Button>
            <Button onClick={() => window.lair.run("devenv", ["php:install"]).then((res) => {
              if (res.ok) {
                toast.success("PHP version installation started.");
              } else {
                toast.error(`Failed: ${res.stderr || res.stderr}`);
              }
            })}>
              <DownloadIcon data-icon="inline-start" />
              Install version
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-5 md:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-5">
          <Card className="gap-0 overflow-hidden p-0">
            <div className="flex items-center gap-2 border-b border-line px-5 py-3.5 text-[13.5px] font-semibold">
              <PuzzleIcon className="size-4 text-accent-fg" />
              Installed versions
            </div>
            {phpVersions.map((version) => {
              const isGlobal = version.version === globalVersion;
              return (
                <div
                  key={version.version}
                  className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3.5 transition last:border-0 hover:bg-surface2"
                >
                  <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-violet-500/15 font-mono text-[10px] font-bold text-violet-500">
                    php
                  </span>
                  <div className="min-w-[140px] flex-1">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[13.5px] font-semibold">
                      {version.version}
                      {isGlobal ? (
                        <StatusBadge tone="ok">✓ Global</StatusBadge>
                      ) : (
                        <StatusBadge tone="info">Installed</StatusBadge>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-mute">
                      {version.note} · {version.released}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isGlobal ? null : (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setGlobalVersion(version.version);
                            toast.success(`Global PHP set to ${version.version}.`);
                          }}
                        >
                          Set global
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Remove PHP ${version.version}`}
                        >
                          <FileCodeIcon />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </Card>

          <Card className="p-5">
            <div className="mb-4 flex items-center gap-2 text-[13.5px] font-semibold">
              <PuzzleIcon className="size-4 text-accent-fg" />
              Extensions
              <span className="text-[12px] font-normal text-mute">
                · global PHP {globalVersion}
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {EXTENSIONS.map((extension) => (
                <div
                  key={extension.id}
                  className="flex items-center gap-3 rounded-xl border border-line bg-surface2 p-3.5"
                >
                  <div className="flex-1">
                    <div className="font-mono text-[12.5px] font-semibold">
                      {extension.label}
                    </div>
                    <div className="mt-0.5 text-[11px] text-mute">
                      {extension.description}
                    </div>
                  </div>
                  <Switch
                    checked={extensions[extension.id]}
                    onCheckedChange={(checked) =>
                      setExtensions((prev) => ({ ...prev, [extension.id]: checked }))
                    }
                    aria-label={extension.label}
                  />
                </div>
              ))}
            </div>
          </Card>
        </div>

        <Card className="p-5 md:sticky md:top-0">
          <div className="mb-5 flex items-center gap-2 text-[13.5px] font-semibold">
            <SlidersHorizontalIcon className="size-4 text-accent-fg" />
            Global limits
          </div>
          <div className="flex flex-col gap-6">
            {LIMITS.map((limit) => (
              <div key={limit.id}>
                <div className="mb-2 flex items-baseline justify-between">
                  <Label className="text-[12px] font-semibold tracking-wider text-mute uppercase">
                    {limit.label}
                  </Label>
                  <span className="font-mono text-[13px] font-bold text-accent-fg">
                    {limits[limit.id]}
                    {limit.unit}
                  </span>
                </div>
                <input
                  type="range"
                  min={limit.min}
                  max={limit.max}
                  step={limit.step}
                  value={limits[limit.id]}
                  onChange={(event) =>
                    setLimits((prev) => ({
                      ...prev,
                      [limit.id]: Number(event.target.value),
                    }))
                  }
                  className={cn("h-1.5 w-full cursor-pointer appearance-none rounded-full accent-coral-500")}
                  style={{ background: "var(--surface3)" }}
                  aria-label={limit.label}
                />
                <div className="mt-1.5 text-[11px] text-mute">{limit.hint}</div>
              </div>
            ))}
          </div>
          <Button
            className="mt-6 w-full"
            onClick={() => toast.success("php.ini saved · PHP-FPM restarted.")}
          >
            <RotateCwIcon data-icon="inline-start" />
            Apply &amp; restart PHP
          </Button>
          <p className="mt-3 text-center text-[11px] text-mute">
            Restarts all PHP-FPM pools · sites stay reachable
          </p>
          <Separator className="my-4" />
          <p className="text-[11.5px] leading-relaxed text-mute">
            Composer 2.8.4 · 24 global packages
          </p>
        </Card>
      </div>
    </>
  );
}
