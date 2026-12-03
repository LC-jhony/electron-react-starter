import { useState } from "react";
import { toast } from "sonner";
import { DownloadIcon, HexagonIcon, InfoIcon, PackageIcon, ZapIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/lair/PageHeader";
import { StatusBadge } from "@/components/lair/StatusBadge";
import { nodeManagers, nodeVersions } from "@/data/lair";
import { cn } from "@/lib/utils";

const BUILD_TOOLS = [
  { name: "Vite 5.4.10", note: "Auto-proxied", tile: "bg-gradient-to-br from-purple-500 to-indigo-600", label: "V" },
  { name: "TypeScript 5.6", note: "Global", tile: "bg-gradient-to-br from-sky-500 to-sky-600", label: "TS" },
  { name: "ESBuild 0.24", note: "Bundled", tile: "bg-gradient-to-br from-yellow-400 to-yellow-600", label: "TSC" },
];

export function NodePage() {
  const [globalVersion, setGlobalVersion] = useState("22.21.1");
  const [managers, setManagers] = useState(nodeManagers);

  return (
    <>
      <PageHeader
        eyebrow="Frontend"
        title="Node"
        description="nvm-managed runtimes for Vite, Inertia and asset pipelines."
        actions={
          <Button onClick={() => window.lair.run("devenv", ["node:install"]).then((res) => {
              if (res.ok) {
                toast.success("Node version installation started.");
              } else {
                toast.error(`Failed: ${res.stderr || res.stderr}`);
              }
            })}>
            <DownloadIcon data-icon="inline-start" />
            Install via nvm
          </Button>
        }
      />

      <div className="grid items-start gap-5 md:grid-cols-2">
        <Card className="gap-0 overflow-hidden p-0">
          <div className="flex items-center gap-2 border-b border-line px-5 py-3.5 text-[13.5px] font-semibold">
            <HexagonIcon className="size-4 text-emerald-500" />
            Installed versions
          </div>
          {nodeVersions.map((version) => {
            const isGlobal = version.version === globalVersion;
            return (
              <div
                key={version.version}
                className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3.5 transition hover:bg-surface2"
              >
                <span className="grid size-[34px] shrink-0 place-items-center rounded-[9px] bg-emerald-500/15 font-mono text-[9px] font-bold text-emerald-500">
                  node
                </span>
                <div className="min-w-[130px] flex-1">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[13.5px] font-semibold">
                    {version.version}
                    {isGlobal ? (
                      <StatusBadge tone="ok">✓ Global</StatusBadge>
                    ) : (
                      <StatusBadge tone="info">Installed</StatusBadge>
                    )}
                    {version.lts ? <StatusBadge tone="pro">LTS</StatusBadge> : null}
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-mute">{version.note}</div>
                </div>
                {isGlobal ? null : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setGlobalVersion(version.version);
                      toast.success(`Global Node set to ${version.version}.`);
                    }}
                  >
                    Set global
                  </Button>
                )}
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
          </div>
          {managers.map((manager) => (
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
                  {manager.isDefault ? (
                    <StatusBadge tone="ok">Default</StatusBadge>
                  ) : null}
                </div>
                <div className="mt-0.5 font-mono text-[11.5px] text-mute">
                  v{manager.version}
                </div>
              </div>
              {manager.isDefault ? null : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setManagers((prev) =>
                      prev.map((item) => ({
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
          ))}
        </Card>

        <Card className="p-5 md:col-span-2">
          <div className="mb-4 flex items-center gap-2 text-[13.5px] font-semibold">
            <ZapIcon className="size-4 text-accent-fg" />
            Build tools
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {BUILD_TOOLS.map((tool) => (
              <div
                key={tool.name}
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
                  <div className="text-[13px] font-semibold">{tool.name}</div>
                  <div className="mt-0.5 text-[11px] text-mute">{tool.note}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
