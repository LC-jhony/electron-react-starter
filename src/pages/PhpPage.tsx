import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowUpRightIcon,
  DownloadIcon,
  FileCodeIcon,
  Loader2Icon,
  PuzzleIcon,
  RotateCwIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/lair/PageHeader";
import { StatusBadge } from "@/components/lair/StatusBadge";
import { DECLARED_TOOL_VERSIONS, withDeclaredVersions } from "@/data/catalog";
import { cn } from "@/lib/utils";

const EXTENSIONS = [
  { id: "opcache", label: "OPcache", description: "Bytecode cache for faster requests", defaultEnabled: true },
  { id: "xdebug", label: "Xdebug", description: "Step debugging & profiling", defaultEnabled: false },
  { id: "redis", label: "Redis", description: "Native Redis client", defaultEnabled: false },
  { id: "imagick", label: "Imagick", description: "Image processing", defaultEnabled: false },
  { id: "intl", label: "Intl", description: "Internationalization", defaultEnabled: true },
  { id: "pcov", label: "PCOV", description: "Code coverage driver", defaultEnabled: false },
];

// Only extensions that are not enabled by default are listed.
const OPTIONAL_EXTENSIONS = EXTENSIONS.filter((extension) => !extension.defaultEnabled);

const LIMITS = [
  { id: "memory", iniKey: "memory_limit", label: "memory_limit", min: 128, max: 1024, step: 128, unit: "M", hint: "Max memory per script", initial: 512 },
  { id: "exec", iniKey: "max_execution_time", label: "max_execution_time", min: 30, max: 300, step: 30, unit: "s", hint: "Script timeout", initial: 60 },
  { id: "upload", iniKey: "upload_max_filesize", label: "upload_max_filesize", min: 2, max: 256, step: 2, unit: "M", hint: "Largest uploaded file", initial: 64 },
  { id: "post", iniKey: "post_max_size", label: "post_max_size", min: 2, max: 256, step: 2, unit: "M", hint: "Largest POST body", initial: 64 },
];

type VersionRow = {
  version: string;
  note: string;
  released: string;
  installedTool?: LairInstalledTool;
  availableTool?: LairToolVersion;
};

type VersionExtensions = Record<string, Record<string, boolean>>;
type VersionLimits = Record<string, Record<string, number>>;

function defaultLimits(): Record<string, number> {
  return Object.fromEntries(LIMITS.map((limit) => [limit.id, limit.initial]));
}

function isNewer(candidate: string, current: string): boolean {
  return candidate.localeCompare(current, undefined, { numeric: true }) > 0;
}

function seriesOf(version: string): string {
  return version.split(".").slice(0, 2).join(".");
}

function InstallBar({ progress }: { progress: LairInstallProgress }) {
  return (
    <div className="w-44 shrink-0">
      <div className="mb-1 flex items-center justify-between gap-2 text-[10px] text-mute">
        <span className="truncate">{progress.detail ?? progress.phase}</span>
        <span className="font-mono">{progress.percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-label="Installation progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
        className="h-1.5 overflow-hidden rounded-full bg-surface3"
      >
        <div
          className="h-full rounded-full bg-accent-fg transition-[width] duration-300"
          style={{ width: `${progress.percent}%` }}
        />
      </div>
    </div>
  );
}

export function PhpPage() {
  const [globalVersion, setGlobalVersion] = useState("8.4.14");
  const [installed, setInstalled] = useState<LairInstalledTool[]>([]);
  const [available, setAvailable] = useState<LairToolVersion[]>([]);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [busy, setBusy] = useState<Record<string, LairInstallProgress | null>>({});
  const [extensions, setExtensions] = useState<VersionExtensions>({});
  const [limits, setLimits] = useState<VersionLimits>({});

  function applyIniSettings(version: string, settings: LairIniSettings) {
    const parsedLimits: Record<string, number> = {};
    for (const limit of LIMITS) {
      const raw = settings.limits?.[limit.iniKey];
      if (raw === undefined) continue;
      const value = Number(raw.replace(/[^0-9.]/g, ""));
      if (Number.isFinite(value)) {
        parsedLimits[limit.id] = Math.min(limit.max, Math.max(limit.min, value));
      }
    }
    const parsedExtensions: Record<string, boolean> = {};
    for (const extension of OPTIONAL_EXTENSIONS) {
      const value = settings.extensions?.[extension.id];
      if (typeof value === "boolean") parsedExtensions[extension.id] = value;
    }
    if (Object.keys(parsedLimits).length > 0) {
      setLimits((previous) => ({
        ...previous,
        [version]: { ...(previous[version] ?? defaultLimits()), ...parsedLimits },
      }));
    }
    if (Object.keys(parsedExtensions).length > 0) {
      setExtensions((previous) => ({
        ...previous,
        [version]: { ...(previous[version] ?? {}), ...parsedExtensions },
      }));
    }
  }

  const refresh = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const [catalog, tools] = await Promise.all([
        window.lair.devenv.available("stable"),
        window.lair.devenv.installed(),
      ]);
      const phpTools = tools.filter((tool) => tool.package === "php");
      setInstalled(phpTools);
      await Promise.all(
        phpTools.map(async (tool) => {
          try {
            const config = await window.lair.devenv.readIni("php", tool.version);
            if (config.ok && config.settings) applyIniSettings(tool.version, config.settings);
          } catch {
            // A missing or unreadable php.ini does not block the catalog.
          }
        }),
      );
      setAvailable(
        catalog.ok && catalog.versions
          ? withDeclaredVersions(
              catalog.versions.filter((version) => version.package === "php"),
              "php",
            )
          : DECLARED_TOOL_VERSIONS.filter((version) => version.package === "php"),
      );
      setCatalogError(catalog.ok ? null : catalog.error ?? "Signed catalog unavailable.");
      if (phpTools.length > 0) {
        setGlobalVersion((previous) => {
          if (phpTools.some((tool) => tool.version === previous)) return previous;
          return [...phpTools]
            .sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))[0]
            .version;
        });
      }
    } catch (cause) {
      setCatalogError(cause instanceof Error ? cause.message : "devenv is unavailable.");
      setAvailable(
        DECLARED_TOOL_VERSIONS.filter((version) => version.package === "php"),
      );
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
        if (progress.package !== "php") return;
        setBusy((previous) => ({
          ...previous,
          [progress.version]: progress.phase === "done" ? null : progress,
        }));
      }),
    [],
  );

  const rows = useMemo<VersionRow[]>(() => {
    const byVersion = new Map<string, VersionRow>();
    for (const tool of installed) {
      const previous = byVersion.get(tool.version);
      byVersion.set(tool.version, {
        version: tool.version,
        note: previous?.note ?? "Installed locally",
        released: previous?.released ?? tool.installedAt.slice(0, 10),
        installedTool: tool,
        availableTool: previous?.availableTool,
      });
    }
    for (const tool of available) {
      const previous = byVersion.get(tool.version);
      byVersion.set(tool.version, {
        version: tool.version,
        note:
          previous?.note ??
          (tool.catalogOnly
            ? "Declared by devenv — install needs a signed catalog"
            : tool.lts
              ? "LTS release"
              : tool.prerelease
                ? "Pre-release"
                : "Stable release"),
        released: previous?.released ?? tool.published.slice(0, 10),
        installedTool: previous?.installedTool,
        availableTool: tool,
      });
    }
    return [...byVersion.values()].sort((a, b) =>
      b.version.localeCompare(a.version, undefined, { numeric: true }),
    );
  }, [installed, available]);

  // The "active" version is the global one among installed versions.
  const activeVersion = installed.some((tool) => tool.version === globalVersion)
    ? globalVersion
    : installed[0]?.version ?? "";

  const updateTargetFor = (version: string) => {
    const series = seriesOf(version);
    return available
      .filter(
        (tool) =>
          !tool.catalogOnly &&
          seriesOf(tool.version) === series &&
          isNewer(tool.version, version),
      )
      .sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))[0];
  };

  const enabledExtensions = (version: string) => extensions[version] ?? {};
  const currentLimits = (version: string) => limits[version] ?? defaultLimits();

  const iniSettingsFor = (version: string): LairIniSettings => {
    const values = currentLimits(version);
    return {
      limits: Object.fromEntries(
        LIMITS.map((limit) => [
          limit.iniKey,
          limit.unit === "s" ? String(values[limit.id]) : `${values[limit.id]}${limit.unit}`,
        ]),
      ),
      extensions: enabledExtensions(version),
    };
  };

  const startInstall = (version: string) => {
    setBusy((previous) => ({
      ...previous,
      [version]: { package: "php", version, phase: "manifest", percent: 4 },
    }));
  };

  const installVersion = async (version: string) => {
    startInstall(version);
    try {
      const result = await window.lair.devenv.install("php", version, "stable");
      if (result.ok) {
        toast.success(`PHP ${version} installed.`);
        await refresh();
      } else {
        toast.error(result.error ?? "Install failed.");
      }
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Install failed.");
    } finally {
      setBusy((previous) => ({ ...previous, [version]: null }));
    }
  };

  const updateVersion = async (current: string) => {
    const target = updateTargetFor(current);
    if (!target) return;
    startInstall(target.version);
    try {
      const result = await window.lair.devenv.install("php", target.version, "stable");
      if (!result.ok) {
        toast.error(result.error ?? "Update failed.");
        return;
      }
      const removed = await window.lair.devenv.uninstall("php", current);
      if (!removed.ok) toast.error(removed.error ?? "Old version could not be removed.");
      if (globalVersion === current) setGlobalVersion(target.version);
      toast.success(`PHP ${current} updated to ${target.version}.`);
      await refresh();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Update failed.");
    } finally {
      setBusy((previous) => ({ ...previous, [target.version]: null }));
    }
  };

  const removeVersion = async (version: string) => {
    try {
      const result = await window.lair.devenv.uninstall("php", version);
      if (!result.ok) {
        toast.error(result.error ?? "Could not remove the version.");
        return;
      }
      if (globalVersion === version) {
        const remaining = installed
          .filter((tool) => tool.version !== version)
          .sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }));
        setGlobalVersion(remaining[0]?.version ?? "");
      }
      toast.success(`PHP ${version} removed.`);
      await refresh();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not remove the version.");
    }
  };

  const editIni = async () => {
    if (!activeVersion) {
      toast.error("Install a PHP version before editing its php.ini.");
      return;
    }
    try {
      const result = await window.lair.devenv.openIni(
        "php",
        activeVersion,
        iniSettingsFor(activeVersion),
      );
      if (!result.ok) toast.error(result.error ?? "Could not open php.ini.");
      else toast.success(`php.ini for PHP ${activeVersion} opened.`);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not open php.ini.");
    }
  };

  const applyLimits = async () => {
    if (!activeVersion) {
      toast.error("Install a PHP version before changing its limits.");
      return;
    }
    try {
      const result = await window.lair.devenv.saveIni(
        "php",
        activeVersion,
        iniSettingsFor(activeVersion),
      );
      if (!result.ok) toast.error(result.error ?? "Could not save php.ini.");
      else toast.success(`php.ini saved for PHP ${activeVersion}.`);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not save php.ini.");
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Runtimes"
        title="PHP"
        description="Multiple versions side by side — switch globally or per site, tune limits live."
        actions={
          <Button variant="outline" disabled={!activeVersion} onClick={() => void editIni()}>
            <FileCodeIcon data-icon="inline-start" />
            Edit php.ini
          </Button>
        }
      />

      <div className="grid items-start gap-5 md:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-5">
          <Card className="gap-0 overflow-hidden p-0">
            <div className="flex items-center gap-2 border-b border-line px-5 py-3.5 text-[13.5px] font-semibold">
              <PuzzleIcon className="size-4 text-accent-fg" />
              Versions
              <span className="text-[12px] font-normal text-mute">
                · installed and available from the signed catalog
              </span>
              {loadingCatalog ? (
                <Loader2Icon className="ml-auto size-3.5 animate-spin text-mute" />
              ) : null}
            </div>
            {catalogError ? (
              <div className="border-b border-line bg-warn/5 px-5 py-2 text-[11px] text-warn">
                {catalogError} · installs are unavailable until the catalog loads.
              </div>
            ) : null}
            {rows.length === 0 && !loadingCatalog ? (
              <div className="px-5 py-8 text-center text-[11.5px] text-mute">
                No PHP versions are installed or published in the catalog.
              </div>
            ) : null}
            {rows.map((row) => {
              const isGlobal = row.installedTool && row.version === activeVersion;
              const isInstalled = Boolean(row.installedTool);
              const target = isInstalled ? updateTargetFor(row.version) : undefined;
              const progress = busy[row.version] ?? (target ? busy[target.version] : null);
              return (
                <div
                  key={row.version}
                  className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3.5 transition last:border-0 hover:bg-surface2"
                >
                  <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-violet-500/15 font-mono text-[10px] font-bold text-violet-500">
                    php
                  </span>
                  <div className="min-w-[140px] flex-1">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[13.5px] font-semibold">
                      {row.version}
                      {isGlobal ? (
                        <StatusBadge tone="ok">✓ Global</StatusBadge>
                      ) : isInstalled ? (
                        <StatusBadge tone="info">Installed</StatusBadge>
                      ) : row.availableTool?.catalogOnly ? (
                        <StatusBadge tone="warn">Catalog only</StatusBadge>
                      ) : target ? null : (
                        <StatusBadge tone="mute">Available</StatusBadge>
                      )}
                      {target ? <StatusBadge tone="warn">Update available</StatusBadge> : null}
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-mute">
                      {row.note}
                      {row.released ? ` · ${row.released}` : ""}
                    </div>
                  </div>
                  {progress ? <InstallBar progress={progress} /> : null}
                  <div className="flex items-center gap-1.5">
                    {isInstalled ? (
                      <>
                        {isGlobal ? null : (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setGlobalVersion(row.version);
                              toast.success(`Global PHP set to ${row.version}.`);
                            }}
                          >
                            Set global
                          </Button>
                        )}
                        {target ? (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={Boolean(busy[target.version])}
                            onClick={() => void updateVersion(row.version)}
                          >
                            <ArrowUpRightIcon data-icon="inline-start" />
                            Update
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Remove PHP ${row.version}`}
                          title={isGlobal ? "The global version cannot be removed" : undefined}
                          disabled={Boolean(isGlobal)}
                          onClick={() => void removeVersion(row.version)}
                        >
                          <Trash2Icon />
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={
                          !row.availableTool ||
                          row.availableTool.catalogOnly ||
                          Boolean(catalogError) ||
                          Boolean(progress)
                        }
                        title={
                          row.availableTool?.catalogOnly || catalogError
                            ? "Signed catalog unavailable — installs are disabled"
                            : row.availableTool
                              ? undefined
                              : "Not published in the signed catalog"
                        }
                        onClick={() => void installVersion(row.version)}
                      >
                        <DownloadIcon data-icon="inline-start" />
                        Install
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </Card>

          <Card className="p-5">
            <div className="mb-1 flex items-center gap-2 text-[13.5px] font-semibold">
              <PuzzleIcon className="size-4 text-accent-fg" />
              Extensions
              <span className="text-[12px] font-normal text-mute">
                · PHP {activeVersion || "—"}
              </span>
            </div>
            <p className="mb-4 text-[11px] text-mute">
              Only extensions that are not enabled by default can be toggled here.
            </p>
            {activeVersion ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {OPTIONAL_EXTENSIONS.map((extension) => (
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
                      checked={enabledExtensions(activeVersion)[extension.id] ?? false}
                      onCheckedChange={(checked) =>
                        setExtensions((previous) => ({
                          ...previous,
                          [activeVersion]: {
                            ...enabledExtensions(activeVersion),
                            [extension.id]: checked,
                          },
                        }))
                      }
                      aria-label={extension.label}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-[11.5px] text-mute">
                Install a PHP version to configure its extensions.
              </div>
            )}
          </Card>
        </div>

        <Card className="p-5 md:sticky md:top-0">
          <div className="mb-1 flex items-center gap-2 text-[13.5px] font-semibold">
            <SlidersHorizontalIcon className="size-4 text-accent-fg" />
            Global limits
          </div>
          <p className="mb-5 text-[11px] text-mute">
            php.ini · PHP {activeVersion || "—"}
          </p>
          {activeVersion ? (
            <div className="flex flex-col gap-6">
              {LIMITS.map((limit) => (
                <div key={limit.id}>
                  <div className="mb-2 flex items-baseline justify-between">
                    <Label className="text-[12px] font-semibold tracking-wider text-mute uppercase">
                      {limit.label}
                    </Label>
                    <span className="font-mono text-[13px] font-bold text-accent-fg">
                      {currentLimits(activeVersion)[limit.id]}
                      {limit.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={limit.min}
                    max={limit.max}
                    step={limit.step}
                    value={currentLimits(activeVersion)[limit.id]}
                    onChange={(event) =>
                      setLimits((previous) => ({
                        ...previous,
                        [activeVersion]: {
                          ...currentLimits(activeVersion),
                          [limit.id]: Number(event.target.value),
                        },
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
          ) : (
            <div className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-[11.5px] text-mute">
              Install a PHP version to tune its php.ini.
            </div>
          )}
          <Button className="mt-6 w-full" disabled={!activeVersion} onClick={() => void applyLimits()}>
            <RotateCwIcon data-icon="inline-start" />
            Apply to PHP {activeVersion || "—"}
          </Button>
          <p className="mt-3 text-center text-[11px] text-mute">
            Writes the Lair-managed block in this version&apos;s php.ini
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
