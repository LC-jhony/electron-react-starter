import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  ArrowRightIcon,
  BracesIcon,
  CheckIcon,
  CircleCheckIcon,
  DownloadIcon,
  FolderOpenIcon,
  GlobeIcon,
  InfoIcon,
  Loader2Icon,
  PackageIcon,
  TerminalIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge, StatusPill } from "@/components/lair/StatusBadge";
import { cn } from "@/lib/utils";

type LogLevel = "info" | "ok" | "error";
type LogEntry = { time: string; level: LogLevel; message: string };

type Essential = {
  id: string;
  package: string;
  label: string;
  note: string;
  icon: LucideIcon;
};

const ESSENTIALS: Essential[] = [
  { id: "caddy", package: "caddy", label: "Caddy", note: "Virtual hosts and local TLS", icon: GlobeIcon },
  { id: "php", package: "php", label: "PHP", note: "Runtime for PHP sites", icon: TerminalIcon },
  { id: "composer", package: "composer", label: "Composer", note: "PHP dependency manager", icon: PackageIcon },
  { id: "node", package: "node", label: "Node.js", note: "Frontend builds and tooling", icon: BracesIcon },
];

export function InstallerApp() {
  const [versions, setVersions] = useState<Record<string, LairToolVersion>>({});
  const [installed, setInstalled] = useState<string[]>([]);
  const [extraInstalled, setExtraInstalled] = useState<string[]>([]);
  const [busy, setBusy] = useState<Record<string, LairInstallProgress | null>>({});
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [setup, setSetup] = useState<{ path: string; created: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [runningAll, setRunningAll] = useState(false);
  const [lairReady, setLairReady] = useState(false);
  const [finishing, setFinishing] = useState(false);

  const addLog = useCallback((level: LogLevel, message: string) => {
    setLogs((previous) => [
      ...previous.slice(-199),
      { time: new Date().toTimeString().slice(0, 8), level, message },
    ]);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [catalog, tools] = await Promise.all([
        window.lair.devenv.available("stable"),
        window.lair.devenv.installed(),
      ]);
      if (catalog.ok && catalog.versions) {
        const latest: Record<string, LairToolVersion> = {};
        for (const version of catalog.versions) {
          if (ESSENTIALS.some((item) => item.package === version.package) && !latest[version.package]) {
            latest[version.package] = version;
          }
        }
        setVersions(latest);
      } else {
        setVersions({});
        addLog("error", catalog.error ?? "Signed catalog unavailable.");
      }
      setInstalled(
        tools
          .filter((tool) => ESSENTIALS.some((item) => item.package === tool.package))
          .map((tool) => tool.package),
      );
    } catch (cause) {
      addLog("error", cause instanceof Error ? cause.message : "devenv unavailable.");
    } finally {
      setLoading(false);
    }
  }, [addLog]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(
    () =>
      window.lair.devenv.onInstallProgress((progress) => {
        const item = ESSENTIALS.find((entry) => entry.package === progress.package);
        if (!item) return;
        setBusy((previous) => ({
          ...previous,
          [item.id]: progress.phase === "done" ? null : progress,
        }));
      }),
    [],
  );

  const isInstalled = (item: Essential) =>
    installed.includes(item.package) || extraInstalled.includes(item.id);

  const prepareLair = async () => {
    try {
      const result = await window.lair.run("lair", ["install"]);
      if (!result.ok) {
        addLog("error", `lair install: ${(result.stderr || result.stdout || "failed").slice(0, 400)}`);
        return false;
      }
      setLairReady(true);
      addLog("ok", "Lair CLI ready (Composer, SQLite and Node).");
      return true;
    } catch (cause) {
      addLog("error", cause instanceof Error ? cause.message : "Could not prepare Lair CLI.");
      return false;
    }
  };

  const prepare = async () => {
    try {
      const result = await window.lair.installer.setup();
      if (!result.ok || !result.path) {
        addLog("error", `Could not create ~/Lair: ${result.error ?? "unknown error"}`);
        return false;
      }
      setSetup({ path: result.path, created: result.created === true });
      addLog("ok", `${result.path} ${result.created ? "created" : "already exists"}.`);
      return true;
    } catch (cause) {
      addLog("error", cause instanceof Error ? cause.message : "Could not create ~/Lair.");
      return false;
    }
  };

  const install = async (item: Essential) => {
    const target = versions[item.package];
    setBusy((previous) => ({
      ...previous,
      [item.id]: {
        package: item.package,
        version: target?.version ?? "",
        phase: "manifest",
        percent: 4,
      },
    }));
    try {
      if (item.id === "composer" && !target) {
        const result = await window.lair.devenv.setup("composer");
        if (!result.ok) {
          addLog("error", `composer: ${(result.stderr || result.stdout || "setup failed").trim().slice(0, 500)}`);
          return false;
        }
        setExtraInstalled((previous) => [...new Set([...previous, item.id])]);
        addLog("ok", "composer installed with devenv setup.");
        return true;
      }
      if (!target) {
        addLog("error", `${item.label} is not published in the signed catalog.`);
        return false;
      }
      const result = await window.lair.devenv.install(item.package, target.version, "stable");
      if (!result.ok) {
        addLog("error", `${item.label}: ${result.error ?? "install failed"}`);
        return false;
      }
      setInstalled(
        await window.lair.devenv.installed().then((tools) =>
          tools
            .filter((tool) => ESSENTIALS.some((entry) => entry.package === tool.package))
            .map((tool) => tool.package),
        ),
      );
      addLog("ok", `${item.label} ${target.version} installed.`);
      return true;
    } catch (cause) {
      addLog("error", `${item.label}: ${cause instanceof Error ? cause.message : "unexpected error"}`);
      return false;
    } finally {
      setBusy((previous) => ({ ...previous, [item.id]: null }));
    }
  };

  const installAll = async () => {
    if (runningAll) return;
    setRunningAll(true);
    await prepareLair();
    await prepare();
    const failed: string[] = [];
    for (const item of ESSENTIALS) {
      if (!(await isInstalled(item)) && !(await install(item))) failed.push(item.label);
    }
    setRunningAll(false);
    if (failed.length === 0) {
      toast.success("Setup finished. Opening Lair…");
      await finish();
    } else {
      toast.error(`Setup finished with ${failed.length} error(s). Check the log.`);
    }
  };

  const finish = async () => {
    setFinishing(true);
    try {
      await window.lair.installer.finish();
    } catch (cause) {
      setFinishing(false);
      addLog("error", cause instanceof Error ? cause.message : "Could not open Lair.");
    }
  };

  const errors = logs.filter((entry) => entry.level === "error").length;
  const doneCount = (lairReady ? 1 : 0) + (setup ? 1 : 0) + ESSENTIALS.filter(isInstalled).length;
  const partial = Object.values(busy).find((value) => value)?.percent ?? 0;
  const overall = Math.min(100, Math.round(((doneCount + partial / 100) / (ESSENTIALS.length + 2)) * 100));

  const steps = [
    { key: "cli", label: "Lair CLI", done: lairReady },
    { key: "dir", label: "Projects folder", done: Boolean(setup) },
    ...ESSENTIALS.map((item) => ({ key: item.id, label: item.label, done: isInstalled(item) })),
  ];

  return (
    <div className="flex h-screen min-h-[600px]">
      <aside className="flex w-[244px] shrink-0 flex-col border-r border-line bg-surface2">
        <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-line px-4 [-webkit-app-region:drag]">
          <span className="grid size-8 place-items-center rounded-[9px] bg-primary font-mono text-[14px] font-black text-white">
            L
          </span>
          <div className="leading-tight">
            <div className="text-[14px] font-extrabold tracking-tight">Lair</div>
            <div className="font-mono text-[10px] text-mute">setup · v1.0.0</div>
          </div>
        </div>

        <div className="flex flex-1 flex-col px-4 py-5">
          <div className="mb-3 flex items-baseline justify-between">
            <span className="text-[10px] font-bold tracking-[0.14em] text-mute uppercase">Progress</span>
            <span className="font-mono text-[13px] font-bold text-accent-fg">{overall}%</span>
          </div>
          <div className="mb-5 h-1.5 overflow-hidden rounded-full bg-surface3">
            <div
              className="h-full rounded-full bg-accent-fg transition-[width] duration-300"
              style={{ width: `${overall}%` }}
            />
          </div>
          <div className="flex flex-col gap-1">
            {steps.map((step, index) => (
              <div key={step.key} className="flex items-center gap-2.5 rounded-lg px-2 py-2">
                <span
                  className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-full border text-[10px] font-bold",
                    step.done ? "border-ok/30 bg-ok/10 text-ok" : "border-line text-mute",
                  )}
                >
                  {step.done ? <CheckIcon className="size-3" /> : index + 1}
                </span>
                <span className={cn("truncate text-[12px]", step.done ? "text-ink" : "text-mute")}>
                  {step.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-start gap-2 border-t border-line p-4 text-[10.5px] leading-relaxed text-mute">
          <InfoIcon className="mt-0.5 size-3.5 shrink-0 text-accent-fg" />
          Packages are verified from the signed manifest before they are unpacked.
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-6 pr-[140px] [-webkit-app-region:drag]">
          <FolderOpenIcon className="size-4 text-accent-fg" />
          <span className="truncate font-mono text-[12px] font-semibold">~/Lair</span>
          <div className="ml-auto flex items-center gap-2 [-webkit-app-region:no-drag]">
            <Button variant="ghost" size="sm" disabled={finishing} onClick={() => void finish()}>
              Skip for now
            </Button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          <div className="mb-5 flex flex-wrap items-start gap-4">
            <div className="min-w-[280px] flex-1">
              <h1 className="text-[24px] font-bold tracking-tight">Welcome to Lair</h1>
              <p className="mt-1 max-w-[620px] text-[12.5px] text-mute">
                Install the essentials and create the folder where your projects will live.
                You can always finish this later from each tab.
              </p>
            </div>
            {errors > 0 ? (
              <div className="flex items-center gap-2 rounded-lg border border-bad/25 bg-bad/5 px-3 py-2 text-[11.5px] text-bad">
                <TriangleAlertIcon className="size-3.5" />
                {errors} error{errors === 1 ? "" : "s"} in log
              </div>
            ) : (
              <StatusPill tone="ok" live>
                No errors
              </StatusPill>
            )}
          </div>

          <div className="grid items-start gap-5 xl:grid-cols-[1fr_320px]">
            <Card className="gap-0 overflow-hidden p-0">
              <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
                <DownloadIcon className="size-4 text-accent-fg" />
                <span className="text-[13.5px] font-semibold">Essential tools</span>
                {loading ? <Loader2Icon className="ml-2 size-3.5 animate-spin text-mute" /> : null}
                <Button
                  size="sm"
                  className="ml-auto"
                  disabled={runningAll || loading}
                  onClick={() => void installAll()}
                >
                  {runningAll ? <Loader2Icon className="animate-spin" data-icon="inline-start" /> : <DownloadIcon data-icon="inline-start" />}
                  Install essentials
                </Button>
              </div>

              {ESSENTIALS.map((item) => {
                const Icon = item.icon;
                const version = versions[item.package];
                const installedNow = isInstalled(item);
                const progress = busy[item.id];
                return (
                  <div key={item.id} className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3.5 last:border-0">
                    <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-surface3 text-mute">
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-[180px] flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[13px] font-semibold">
                        {item.label}
                        {version ? <span className="font-mono text-[11px] font-normal text-mute">{version.version}</span> : null}
                        {installedNow ? <StatusBadge tone="ok">Installed</StatusBadge> : null}
                      </div>
                      <div className="mt-0.5 text-[11px] text-mute">{item.note}</div>
                      {progress ? (
                        <div className="mt-2 flex items-center gap-2">
                          <div className="h-1 flex-1 overflow-hidden rounded-full bg-surface3">
                            <div className="h-full bg-accent-fg" style={{ width: `${progress.percent}%` }} />
                          </div>
                          <span className="font-mono text-[10px] text-mute">{progress.percent}%</span>
                        </div>
                      ) : null}
                    </div>
                    {installedNow ? (
                      <CircleCheckIcon className="size-5 text-ok" />
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={runningAll || Boolean(progress)}
                        onClick={() => void install(item)}
                      >
                        <DownloadIcon data-icon="inline-start" />
                        Install
                      </Button>
                    )}
                  </div>
                );
              })}
            </Card>

            <div className="flex flex-col gap-5">
              <Card className="p-5">
                <div className="mb-3 flex items-center gap-2 text-[13px] font-semibold">
                  <FolderOpenIcon className="size-4 text-accent-fg" />
                  Projects folder
                </div>
                <div className="rounded-xl border border-line bg-surface2 p-3 font-mono text-[11.5px]">
                  {setup?.path ?? "~/Lair"}
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-mute">
                  {setup
                    ? setup.created
                      ? "Folder created. New Laravel projects will live here."
                      : "Folder already exists and is ready to use."
                    : "The installer will create this folder before tools are installed."}
                </p>
              </Card>

              <Card className="gap-0 overflow-hidden p-0">
                <div className="flex items-center gap-2 border-b border-line bg-surface2 px-4 py-2.5 text-[11.5px] font-semibold">
                  <TerminalIcon className="size-3.5 text-accent-fg" />
                  Installation log
                  <span className="ml-auto font-mono text-[10px] font-normal text-mute">
                    {logs.length} lines
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-[10px]"
                    disabled={logs.length === 0}
                    onClick={() => setLogs([])}
                  >
                    Clear
                  </Button>
                </div>
                <div
                  className="console-scroll h-56 overflow-y-auto p-3 font-mono text-[11px] leading-[1.7]"
                  style={{ background: "#0C0B10", color: "#E8E6EE" }}
                >
                  {logs.length === 0 ? (
                    <span style={{ color: "#6B6875" }}>Waiting for setup…</span>
                  ) : (
                    logs.map((entry, index) => (
                      <div key={index} className="flex gap-2">
                        <span style={{ color: "#6B6875" }}>{entry.time}</span>
                        <span style={{ color: entry.level === "error" ? "#F87171" : entry.level === "ok" ? "#34D399" : "#60A5FA" }}>
                          {entry.level.toUpperCase()}
                        </span>
                        <span className="break-all">{entry.message}</span>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            </div>
          </div>

          <div className="mt-6 flex items-center gap-3">
            <p className="flex-1 text-[11px] text-mute">
              Ready to start? You can skip and run setup again later.
            </p>
            <Button variant="ghost" disabled={finishing} onClick={() => void finish()}>
              Skip
            </Button>
            <Button disabled={finishing} onClick={() => void finish()}>
              {finishing ? <Loader2Icon className="animate-spin" data-icon="inline-start" /> : <ArrowRightIcon data-icon="inline-start" />}
              Open Lair
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
