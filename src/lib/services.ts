import { spawn, type ChildProcess } from "child_process";
import type { InstalledTool } from "./devenv";

export interface ServiceProcess {
  id: string;
  proc: ChildProcess;
}

const runningProcesses = new Map<string, ChildProcess>();

export function isProcessRunning(id: string): boolean {
  const proc = runningProcesses.get(id);
  return proc ? proc.exitCode === null : false;
}

export function startProcess(
  id: string,
  binary: string,
  args: string[] = [],
): { ok: boolean; error?: string; pid?: number } {
  if (isProcessRunning(id)) return { ok: false, error: "already running" };
  try {
    const proc = spawn(binary, args, {
      env: process.env,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    runningProcesses.set(id, proc);
    proc.on("exit", () => runningProcesses.delete(id));
    proc.on("error", () => runningProcesses.delete(id));
    return { ok: true, pid: proc.pid };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export function stopProcess(id: string): { ok: boolean } {
  const proc = runningProcesses.get(id);
  if (proc && proc.exitCode === null) {
    proc.kill();
    runningProcesses.delete(id);
    return { ok: true };
  }
  runningProcesses.delete(id);
  return { ok: true };
}

export function getInstalledToolPath(
  tools: InstalledTool[],
  name: string,
  version?: string,
): string | undefined {
  if (version) {
    const tool = tools.find((t) => t.package === name && t.version === version);
    return tool?.binary;
  }
  const tool = tools.find((t) => t.package === name);
  return tool?.binary;
}

export function serviceArgs(name: string): string[] {
  const args: Record<string, string[]> = {
    redis: ["server"],
    valkey: ["server"],
    meilisearch: [],
    caddy: ["run"],
  };
  return args[name] ?? [];
}
