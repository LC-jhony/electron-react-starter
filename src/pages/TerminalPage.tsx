import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PlayIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/lair/PageHeader";
import { frameworkMeta } from "@/components/lair/framework";
import { toneTile } from "@/components/lair/tones";
import { terminalPresets, type Site, type TerminalEntry } from "@/data/lair";
import { nowTime } from "@/lib/format";
import { cn } from "@/lib/utils";

let entrySequence = 0;

const ALLOWED_COMMANDS = new Set([
  "devenv", "caddy", "php", "node", "npm", "npx", "pnpm", "yarn",
  "composer", "git", "ls", "pwd", "cat", "echo", "tar",
]);

function parseCommand(input: string): string[] {
  const parts: string[] = [];
  for (const match of input.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)) {
    parts.push(match[1] ?? match[2] ?? match[3]);
  }
  return parts;
}

export function TerminalPage({ initialSite }: { initialSite?: string }) {
  const [sessions, setSessions] = useState<Site[]>([]);
  const [selected, setSelected] = useState(initialSite ?? "");
  const [history, setHistory] = useState<TerminalEntry[]>([]);
  const [draft, setDraft] = useState("");
  const [running, setRunning] = useState(false);

  useEffect(() => {
    void window.lair.settings.read().then((stored) => {
      const list = Array.isArray(stored.sites) ? (stored.sites as Site[]) : [];
      setSessions(list);
      setSelected((current) =>
        current ||
        (initialSite && list.some((item) => item.name === initialSite)
          ? initialSite
          : list[0]?.name ?? ""),
      );
    });
  }, [initialSite]);

  useEffect(() => {
    if (initialSite) setSelected(initialSite);
  }, [initialSite]);

  const site = sessions.find((item) => item.name === selected) ?? sessions[0] ?? null;
  const entries = history.filter((entry) => entry.site === selected);

  const append = (cmd: string, out: string) => {
    entrySequence += 1;
    setHistory((prev) => [
      {
        id: `t${entrySequence}`,
        cmd,
        out,
        site: selected,
        time: nowTime(),
      },
      ...prev,
    ]);
  };

  const run = async () => {
    const cmd = draft.trim();
    if (!cmd) {
      toast.warning("Type a command first.");
      return;
    }
    if (!site) {
      toast.error("Link a site before running commands.");
      return;
    }
    const [binary, ...args] = parseCommand(cmd);
    if (!binary || !ALLOWED_COMMANDS.has(binary)) {
      append(cmd, `lair: command not allowed: ${binary ?? "(empty)"}`);
      toast.error(`Command not allowed: ${binary ?? "empty"}`);
      setDraft("");
      return;
    }
    setRunning(true);
    setDraft("");
    try {
      const result = await window.lair.run(binary, args, undefined, site.path);
      const output = [result.stdout, result.stderr].filter(Boolean).join("\n") || "(no output)";
      append(cmd, output);
      if (result.ok) toast.success(`${binary} exited 0.`);
      else toast.error(`${binary} exited ${result.code ?? 1}.`);
    } catch (cause) {
      append(cmd, cause instanceof Error ? cause.message : "Execution failed.");
      toast.error("No se pudo ejecutar el comando.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Tools"
        title="Terminal"
        description="A per-project shell with command history and instant output — no context switching."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setHistory((prev) => prev.filter((entry) => entry.site !== selected));
                toast.info("Session cleared.");
              }}
            >
              <Trash2Icon data-icon="inline-start" />
              Clear
            </Button>
            <Button
              onClick={() => {
                if (sessions.length < 2) {
                  toast.info("Link more sites to create sessions.");
                  return;
                }
                const index = sessions.findIndex((item) => item.name === selected);
                const next = sessions[(index + 1) % sessions.length];
                setSelected(next.name);
                setDraft("");
                toast.info(`Session: ${next.name}.`);
              }}
            >
              <PlusIcon data-icon="inline-start" />
              New session
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-4 md:grid-cols-[240px_1fr]">
        <Card className="gap-0 overflow-hidden p-0">
          <div className="border-b border-line bg-surface2 px-3 py-2.5 text-[10.5px] font-semibold tracking-wider text-mute uppercase">
            Sessions
          </div>
          {sessions.length === 0 ? (
            <div className="px-3 py-8 text-center text-[11.5px] text-mute">
              Link a site to open a session.
            </div>
          ) : null}
          {sessions.map((item) => {
            const { Icon, tone } = frameworkMeta(item.framework);
            const active = item.name === selected;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelected(item.name)}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-2.5 border-b border-line px-3 py-2.5 text-left transition last:border-0",
                  active
                    ? "bg-coral-500/[0.08] shadow-[inset_3px_0_0_0_var(--color-coral-500)]"
                    : "hover:bg-surface2",
                )}
              >
                <span
                  className={cn(
                    "grid size-[22px] shrink-0 place-items-center rounded-[6px]",
                    toneTile[tone],
                  )}
                >
                  <Icon className="size-3" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[12.5px] font-semibold">
                    {item.name}
                    <span
                      className={cn(
                        "size-1.5 rounded-full",
                        item.https ? "bg-ok" : "bg-mute",
                      )}
                    />
                  </span>
                  <span className="mt-0.5 block truncate font-mono text-[10.5px] text-mute">
                    {item.path}
                  </span>
                </span>
              </button>
            );
          })}
        </Card>

        <Card className="gap-0 overflow-hidden p-0">
          <div className="flex shrink-0 items-center gap-2 border-b border-line bg-surface2 px-4 py-2.5">
            <span className="size-2 rounded-full bg-ok pulse-dot" />
            <span className="truncate font-mono text-[12px] font-semibold">
              {site?.path ?? "~/Lair"}
            </span>
            <span className="ml-auto font-mono text-[11px] text-mute">{selected}</span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Clear session"
              onClick={() => {
                setHistory((prev) => prev.filter((entry) => entry.site !== selected));
                toast.info("Session cleared.");
              }}
            >
              <Trash2Icon />
            </Button>
          </div>

          <div
            className="console-scroll flex h-[calc(100vh-330px)] min-h-[420px] flex-col overflow-y-auto p-4 font-mono text-[12px] leading-[1.7]"
            style={{ background: "#0C0B10", color: "#E8E6EE" }}
          >
            {entries.length === 0 ? (
              <div className="py-8 text-center" style={{ color: "#6B6875" }}>
                No commands yet in this session.
              </div>
            ) : (
              entries.map((entry) => (
                <div key={entry.id} className="mb-3">
                  <div className="flex items-center gap-1.5">
                    <span style={{ color: "#60A5FA" }}>➜</span>
                    <span style={{ color: "#FBBF24" }}>{entry.site}</span>
                    <span style={{ color: "#8B8896" }}>{entry.time}</span>
                  </div>
                  <div className="flex gap-1.5">
                    <span style={{ color: "#34D399" }}>$</span>
                    <span style={{ color: "#F4F3F1" }}>{entry.cmd}</span>
                  </div>
                  <pre
                    className="mt-1.5 whitespace-pre-wrap"
                    style={{ color: "#B8B5BD" }}
                  >
                    {entry.out}
                  </pre>
                </div>
              ))
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2 border-t border-line bg-surface2 p-3">
            <span className="self-center font-mono text-[12px] text-accent-fg">$</span>
            <Input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void run();
                }
              }}
              placeholder="Type a command and press Enter…"
              className="border-0 bg-transparent font-mono text-[12.5px] shadow-none focus-visible:ring-0 dark:bg-transparent"
              aria-label="Terminal command"
            />
            <Button size="sm" disabled={running} onClick={() => void run()}>
              <PlayIcon data-icon="inline-start" />
              {running ? "Running…" : "Run"}
            </Button>
          </div>

          <div className="flex shrink-0 flex-wrap gap-1.5 border-t border-line bg-surface3 px-3 py-2">
            {terminalPresets.map((preset) => (
              <Button
                key={preset}
                variant="ghost"
                size="sm"
                className="h-6 rounded-full border border-line px-2.5 font-mono text-[11px] text-mute hover:text-ink"
                onClick={() => setDraft(preset)}
              >
                {preset}
              </Button>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
