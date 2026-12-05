import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowUpRightIcon,
  DownloadIcon,
  HexagonIcon,
  InfoIcon,
  Loader2Icon,
  PackageIcon,
  Trash2Icon,
  ZapIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/lair/PageHeader";
import { StatusBadge } from "@/components/lair/StatusBadge";
import { DECLARED_TOOL_VERSIONS, withDeclaredVersions } from "@/data/catalog";
import { cn } from "@/lib/utils";

const MANAGER_NAMES = ["npm", "pnpm", "yarn", "bun"];

type ManagerInfo = { name: string; version: string; isDefault: boolean };

const BUILD_TOOLS = [
  { id: "vite", name: "Vite", version: "5.4.10", note: "Auto-proxied", tile: "bg-gradient-to-br from-purple-500 to-indigo-600", label: "V" },
  { id: "typescript", name: "TypeScript", version: "5.6", note: "Global", tile: "bg-gradient-to-br from-sky-500 to-sky-600", label: "TS" },
  { id: "esbuild", name: "ESBuild", version: "0.24", note: "Bundled", tile: "bg-gradient-to-br from-yellow-400 to-yellow-600", label: "TSC" },
];

type VersionRow = {
  version: string;
  note: string;
  lts: boolean;
  installedTool?: LairInstalledTool;
  availableTool?: LairToolVersion;
};

function globalInstallArgs(manager: string, spec: string): string[] {
  if (manager === "pnpm" || manager === "bun") return ["add", "-g", spec];
  if (manager === "yarn") return ["global", "add", spec];
  return ["install", "-g", spec];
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

export function NodePage() {
  const [globalVersion, setGlobalVersion] = useState("22.21.1");
  const [installed, setInstalled] = useState<LairInstalledTool[]>([]);
  const [available, setAvailable] = useState<LairToolVersion[]>([]);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [busy, setBusy] = useState<Record<string, LairInstallProgress | null>>({});
  const [managers, setManagers] = useState<ManagerInfo[]>([]);
  const [installedManagers, setInstalledManagers] = useState<Record<string, string[]>>({});
  const [installedBuildTools, setInstalledBuildTools] = useState<Record<string, string[]>>({});
  const [runningGlobal, setRunningGlobal] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const [catalog, tools] = await Promise.all([
        window.lair.devenv.available("stable"),
        window.lair.devenv.installed(),
      ]);
      const nodeTools = tools.filter((tool) => tool.package === "node");
      setInstalled(nodeTools);
      setAvailable(
        catalog.ok && catalog.versions
          ? withDeclaredVersions(
              catalog.versions.filter((version) => version.package === "node"),
              "node",
            )
          : DECLARED_TOOL_VERSIONS.filter((version) => version.package === "node"),
      );
      setCatalogError(catalog.ok ? null : catalog.error ?? "Signed catalog unavailable.");
      if (catalog.ok && catalog.versions) {
        setManagers(
          MANAGER_NAMES.map((name) => {
            const latest = catalog.versions
              ?.filter((item) => item.package === name)
              .sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))[0];
            return {
              name,
              version: latest?.version ?? "—",
              isDefault: name === "npm",
            };
          }),
        );
      }
      if (nodeTools.length > 0) {
        setGlobalVersion((previous) => {
          if (nodeTools.some((tool) => tool.version === previous)) return previous;
          return [...nodeTools]
            .sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))[0]
            .version;
        });
      }
    } catch (cause) {
      setCatalogError(cause instanceof Error ? cause.message : "devenv is unavailable.");
      setAvailable(DECLARED_TOOL_VERSIONS.filter((version) => version.package === "node"));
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
        if (progress.package !== "node") return;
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
        lts: previous?.lts ?? false,
        installedTool: tool,
        availableTool: previous?.availableTool,
      });
    }
    for (const tool of available) {
      const previous = byVersion.get(tool.version);
      byVersion.set(tool.version, {
        version: tool.version,
        note: previous?.note ?? (tool.catalogOnly ? "Declared by devenv — install needs a signed catalog" : tool.lts ? "Active LTS" : "Current release"),
        lts: previous?.lts ?? tool.lts,
        installedTool: previous?.installedTool,
        availableTool: tool,
      });
    }
    return [...byVersion.values()].sort((a, b) =>
      b.version.localeCompare(a.version, undefined, { numeric: true }),
    );
  }, [installed, available]);

  const activeVersion = installed.some((tool) => tool.version === globalVersion)
    ? globalVersion
    : installed[0]?.version ?? "";
  const defaultManager = managers.find((manager) => manager.isDefault)?.name ?? "npm";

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

  const startInstall = (version: string) => {
    setBusy((previous) => ({
      ...previous,
      [version]: { package: "node", version, phase: "manifest", percent: 4 },
    }));
  };

  const installVersion = async (version: string) => {
    startInstall(version);
    try {
      const result = await window.lair.devenv.install("node", version, "stable");
      if (result.ok) {
        toast.success(`Node ${version} installed.`);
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
      const result = await window.lair.devenv.install("node", target.version, "stable");
      if (!result.ok) {
        toast.error(result.error ?? "Update failed.");
        return;
      }
      const removed = await window.lair.devenv.uninstall("node", current);
      if (!removed.ok) toast.error(removed.error ?? "Old version could not be removed.");
      if (globalVersion === current) setGlobalVersion(target.version);
      toast.success(`Node ${current} updated to ${target.version}.`);
      await refresh();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Update failed.");
    } finally {
      setBusy((previous) => ({ ...previous, [target.version]: null }));
    }
  };

  const removeVersion = async (version: string) => {
    try {
      const result = await window.lair.devenv.uninstall("node", version);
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
      toast.success(`Node ${version} removed.`);
      await refresh();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Could not remove the version.");
    }
  };

  // Global install runs with the default manager, inside the PATH of
  // the active Node version.
  const installGlobal = async (
    version: string,
    spec: string,
    key: string,
    label: string,
  ): Promise<boolean> => {
    if (
      defaultManager !== "npm" &&
      !(installedManagers[version] ?? []).includes(defaultManager)
    ) {
      toast.error(
        `${defaultManager} is not installed for Node ${version}. Install it first or set npm as default.`,
      );
      return false;
    }
    setRunningGlobal(key);
    try {
      const result = await window.lair.run(
        defaultManager,
        globalInstallArgs(defaultManager, spec),
        version,
      );
      if (!result.ok) {
        toast.error(
          result.stderr.trim() || result.stdout.trim() || `${label} could not be installed.`,
        );
        return false;
      }
      toast.success(`${label} installed for Node ${version}.`);
      return true;
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : `${label} could not be installed.`);
      return false;
    } finally {
      setRunningGlobal(null);
    }
  };

  const installManager = async (name: string, version: string) => {
    if (!activeVersion || !(await installGlobal(activeVersion, `${name}@${version}`, `mgr:${name}`, name))) {
      return;
    }
    setInstalledManagers((previous) => ({
      ...previous,
      [activeVersion]: [...new Set([...(previous[activeVersion] ?? []), name])],
    }));
  };

  const installBuildTool = async (
    id: string,
    name: string,
    version: string,
  ) => {
    if (!activeVersion || !(await installGlobal(activeVersion, `${name}@${version}`, `tool:${id}`, name))) {
      return;
    }
    setInstalledBuildTools((previous) => ({
      ...previous,
      [activeVersion]: [...new Set([...(previous[activeVersion] ?? []), id])],
    }));
  };

  const busyGlobal = runningGlobal !== null;

  return (
    <>
      <PageHeader
        eyebrow="Frontend"
        title="Node"
        description="nvm-managed runtimes for Vite, Inertia and asset pipelines."
      />

      <div className="grid items-start gap-5 md:grid-cols-2">
        <Card className="gap-0 overflow-hidden p-0">
          <div className="flex items-center gap-2 border-b border-line px-5 py-3.5 text-[13.5px] font-semibold">
            <HexagonIcon className="size-4 text-emerald-500" />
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
              No Node versions are installed or published in the catalog.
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
                className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3.5 transition hover:bg-surface2"
              >
                <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-emerald-500/15 font-mono text-[9px] font-bold text-emerald-500">
                  node
                </span>
                <div className="min-w-[130px] flex-1">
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
                    {row.lts ? <StatusBadge tone="pro">LTS</StatusBadge> : null}
                    {target ? <StatusBadge tone="warn">Update available</StatusBadge> : null}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-mute">{row.note}</div>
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
                            toast.success(`Global Node set to ${row.version}.`);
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
                        aria-label={`Remove Node ${row.version}`}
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
          <div className="flex items-center gap-2 bg-surface2 px-5 py-3 text-[11.5px] text-mute">
            <InfoIcon className="size-3.5" />
            Per-site Node versions are configured in Sites → Runtime isolation.
          </div>
        </Card>

        <Card className="gap-0 overflow-hidden p-0">
          <div className="flex items-center gap-2 border-b border-line px-5 py-3.5 text-[13.5px] font-semibold">
            <PackageIcon className="size-4 text-accent-fg" />
            Package managers
            <span className="text-[12px] font-normal text-mute">
              · Node {activeVersion || "—"} · {defaultManager}
            </span>
          </div>
          {managers.length === 0 ? (
            <div className="px-5 py-8 text-center text-[11.5px] text-mute">
              The catalog does not publish package managers for this platform.
            </div>
          ) : null}
          {managers.map((manager) => {
            const bundled = manager.name === "npm";
            const isInstalled =
              bundled || (installedManagers[activeVersion] ?? []).includes(manager.name);
            const key = `mgr:${manager.name}`;
            return (
              <div
                key={manager.name}
                className="flex items-center gap-3 border-b border-line px-5 py-3.5 transition last:border-0 hover:bg-surface2"
              >
                <span className="grid size-[30px] shrink-0 place-items-center rounded-lg bg-surface3 font-mono text-[8px] font-bold text-mute">
                  {manager.name.slice(0, 4)}
                </span>
                <div className="flex-1">
                  <div className="flex items-center gap-2 font-mono text-[13.5px] font-semibold">
                    {manager.name}
                    {manager.isDefault ? <StatusBadge tone="ok">Default</StatusBadge> : null}
                    {bundled ? <StatusBadge tone="mute">Bundled</StatusBadge> : null}
                    {!bundled && isInstalled ? <StatusBadge tone="info">Installed</StatusBadge> : null}
                  </div>
                  <div className="mt-0.5 font-mono text-[11.5px] text-mute">
                    v{manager.version}
                  </div>
                </div>
                {!bundled && !isInstalled ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!activeVersion || busyGlobal}
                    onClick={() => void installManager(manager.name, manager.version)}
                  >
                    {runningGlobal === key ? (
                      <Loader2Icon className="animate-spin" data-icon="inline-start" />
                    ) : (
                      <DownloadIcon data-icon="inline-start" />
                    )}
                    Install
                  </Button>
                ) : null}
                {manager.isDefault ? null : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setManagers((previous) =>
                        previous.map((item) => ({
                          ...item,
                          isDefault: item.name === manager.name,
                        })),
                      );
                      toast.success(`${manager.name} is now default.`);
                    }}
                  >
                    Set default
                  </Button>
                )}
              </div>
            );
          })}
          <div className="flex items-center gap-2 bg-surface2 px-5 py-3 text-[11.5px] text-mute">
            <InfoIcon className="size-3.5" />
            Build tools are installed with {defaultManager} inside the enabled Node version.
          </div>
        </Card>

        <Card className="p-5 md:col-span-2">
          <div className="mb-1 flex items-center gap-2 text-[13.5px] font-semibold">
            <ZapIcon className="size-4 text-accent-fg" />
            Build tools
            <span className="text-[12px] font-normal text-mute">
              · Node {activeVersion || "—"} · global installs with {defaultManager}
            </span>
          </div>
          <p className="mb-4 text-[11px] text-mute">
            Each install runs in the enabled version&apos;s PATH with the default package manager.
          </p>
          {activeVersion ? (
            <div className="grid gap-3 sm:grid-cols-3">
              {BUILD_TOOLS.map((tool) => {
                const key = `tool:${tool.id}`;
                const isInstalled = (installedBuildTools[activeVersion] ?? []).includes(tool.id);
                return (
                  <div
                    key={tool.id}
                    className="flex items-center gap-3 rounded-xl border border-line bg-surface2 p-4"
                  >
                    <span
                      className={cn(
                        "grid size-[34px] shrink-0 place-items-center rounded-[10px] text-[11px] font-black text-white shadow-sm",
                        tool.tile,
                      )}
                    >
                      {tool.label}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold">
                        {tool.name} {tool.version}
                      </div>
                      <div className="mt-0.5 text-[11px] text-mute">
                        {isInstalled ? "Installed" : tool.note}
                      </div>
                    </div>
                    {isInstalled ? (
                      <StatusBadge tone="ok">✓</StatusBadge>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyGlobal}
                        onClick={() => void installBuildTool(tool.id, tool.name, tool.version)}
                      >
                        {runningGlobal === key ? (
                          <Loader2Icon className="animate-spin" data-icon="inline-start" />
                        ) : (
                          <DownloadIcon data-icon="inline-start" />
                        )}
                        Install
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-[11.5px] text-mute">
              Install a Node version to manage build tools.
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
