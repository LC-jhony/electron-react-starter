// Preload: safe bridge between the React renderer and the Electron main process.
// Expone window.lair con: run (ejecutar devenv/scripts), platform, appVersion y
// subscription to update events.
import { contextBridge, ipcRenderer } from "electron";

export type RunResult = {
  ok: boolean;
  stdout: string;
  stderr: string;
  code: number | null;
};

export type UpdateState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "available"; version: string }
  | { status: "not-available" }
  | { status: "downloading"; percent: number }
  | { status: "downloaded"; version: string }
  | { status: "error"; message: string };

export type CaddySiteSpec = {
  name: string;
  path: string;
  https: boolean;
};

export type CaddyStartResult = { ok: boolean; error?: string; pid?: number };

export type CaddyStatus = { running: boolean; pid: number | null };

export type CaddyCertificate = {
  domain: string;
  issuer: string;
  subject: string;
  expires: string;
  fingerprint: string;
  path: string;
};

export type CaddyCa = Omit<CaddyCertificate, "domain"> & { trusted: boolean };

export type CaddyCertificatesState = {
  ok: boolean;
  running: boolean;
  certificates: CaddyCertificate[];
  ca: CaddyCa | null;
  error?: string;
};

export type CaddyActionResult = {
  ok: boolean;
  output?: string;
  path?: string;
  error?: string;
};

export type DevenvChannel = "stable" | "beta" | "experimental";

export type DevenvTool = {
  package: string;
  version: string;
  build: number;
  url: string;
  sha256: string;
  size: number;
  published: string;
  prerelease: boolean;
  lts: boolean;
};

export type DevenvManifestInfo = {
  channel: DevenvChannel;
  generated: string;
  expires: string;
  platform: string;
  packages: string[];
};

export type DevenvInstalledTool = {
  package: string;
  version: string;
  build: number;
  binary: string;
  installedAt: string;
};

export type DevenvInstallProgress = {
  package: string;
  version: string;
  phase: "manifest" | "download" | "verify" | "extract" | "done";
  percent: number;
  detail?: string;
};

export type DevenvIniSettings = {
  limits?: Record<string, string>;
  extensions?: Record<string, boolean>;
};

export type DevenvIniResult = {
  ok: boolean;
  path?: string;
  created?: boolean;
  error?: string;
};

export type RuntimeKind = "log" | "dump" | "sql" | "http";

export type RuntimeEvent = {
  id: string;
  kind: RuntimeKind;
  source: string;
  summary: string;
  detail: string;
  time: string;
  level: "debug" | "info" | "warning" | "error";
};

export type RuntimeEventInput = {
  kind: RuntimeKind;
  source: string;
  summary: string;
  detail: string;
  level: "debug" | "info" | "warning" | "error";
};

export type CapturedMail = {
  id: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  attachments: string[];
  body: string;
  raw: string;
};

export type BackupFile = {
  id: string;
  site: string;
  type: "full" | "db";
  size: string;
  createdAt: number;
  auto: boolean;
};

export type BackupSettings = {
  auto: boolean;
  retention: number;
  schedule: "hourly" | "daily" | "weekly";
};

export type LocalActionResult = {
  ok: boolean;
  error?: string;
  path?: string;
};

export type StoredSettings = {
  dbConnections?: unknown[];
  general?: {
    login?: boolean;
    autostart?: boolean;
    menubar?: boolean;
    updates?: boolean;
    tld?: string;
  };
  sites?: unknown[];
  parkedPaths?: unknown[];
};

export type ToolUpdate = {
  package: string;
  current: string;
  latest: string;
  kind: "update" | "available";
};

export type ToolUpdatesState = {
  ok: boolean;
  updates: ToolUpdate[];
  error?: string;
};

export type ProjectCreateRequest = {
  name: string;
  parent: string;
  stack: string;
  database: string;
  dbName?: string;
  dbHost?: string;
  dbPassword?: string;
  secure?: boolean;
  createDb?: boolean;
  startService?: boolean;
  git?: boolean;
  auth?: boolean;
  nodeManager?: string;
  testing?: string;
};

export type ProjectProgress = {
  phase: string;
  percent: number;
  detail: string;
};

export type ProjectCreateResult = {
  ok: boolean;
  error?: string;
  stdout?: string;
  site?: string;
  path?: string;
};

export type FolderChoice = {
  ok: boolean;
  path?: string;
  laravel?: boolean;
  wordpress?: boolean;
  node?: boolean;
};

const api = {
  /** Runs a devenv command (or script) in the main process and returns its output. */
  run: (
    command: string,
    args: string[] = [],
    nodeVersion?: string,
    cwd?: string,
  ): Promise<RunResult> => ipcRenderer.invoke("lair:run", command, args, nodeVersion, cwd),

  platform: process.platform,
  appVersion: process.env.npm_package_version ?? "1.0.0",

  /** Comprueba actualizaciones; el progreso llega por onUpdate. */
  checkForUpdates: (): Promise<void> => ipcRenderer.invoke("lair:update:check"),

  onUpdate: (callback: (state: UpdateState) => void): (() => void) => {
    const listener = (_event: unknown, state: UpdateState) => callback(state);
    ipcRenderer.on("lair:update:state", listener);
    return () => ipcRenderer.removeListener("lair:update:state", listener);
  },

  /** Caddy serves `.test` sites from the main process. */
  caddy: {
    start: (sites: CaddySiteSpec[]): Promise<CaddyStartResult> =>
      ipcRenderer.invoke("lair:caddy:start", sites),
    stop: (): Promise<{ ok: boolean }> => ipcRenderer.invoke("lair:caddy:stop"),
    status: (): Promise<CaddyStatus> => ipcRenderer.invoke("lair:caddy:status"),
    certificates: (): Promise<CaddyCertificatesState> =>
      ipcRenderer.invoke("lair:caddy:certificates"),
    trustCa: (trusted: boolean): Promise<CaddyActionResult> =>
      ipcRenderer.invoke("lair:caddy:trust-ca", trusted),
    reload: (): Promise<CaddyActionResult> =>
      ipcRenderer.invoke("lair:caddy:reload"),
    regenerateCa: (): Promise<CaddyActionResult> =>
      ipcRenderer.invoke("lair:caddy:regenerate-ca"),
    openCa: (): Promise<CaddyActionResult> =>
      ipcRenderer.invoke("lair:caddy:open-ca"),
    openCertificate: (domain: string): Promise<CaddyActionResult> =>
      ipcRenderer.invoke("lair:caddy:open-certificate", domain),
  },

  /** Signed catalog and installed tools (devenv). */
  devenv: {
    version: (): Promise<{ ok: boolean; version: string; error?: string }> =>
      ipcRenderer.invoke("lair:devenv:version"),
    available: (
      channel: DevenvChannel = "stable",
    ): Promise<{
      ok: boolean;
      info?: DevenvManifestInfo;
      versions?: DevenvTool[];
      error?: string;
    }> => ipcRenderer.invoke("lair:devenv:available", channel),
    installed: (): Promise<DevenvInstalledTool[]> =>
      ipcRenderer.invoke("lair:devenv:installed"),
    install: (
      name: string,
      version: string,
      channel: DevenvChannel = "stable",
    ): Promise<{ ok: boolean; error?: string; tool?: DevenvInstalledTool }> =>
      ipcRenderer.invoke("lair:devenv:install", name, version, channel),
    uninstall: (
      name: string,
      version: string,
    ): Promise<{ ok: boolean; error?: string }> =>
      ipcRenderer.invoke("lair:devenv:uninstall", name, version),
    onInstallProgress: (callback: (progress: DevenvInstallProgress) => void): (() => void) => {
      const listener = (_event: unknown, progress: DevenvInstallProgress) => callback(progress);
      ipcRenderer.on("lair:devenv:progress", listener);
      return () => ipcRenderer.removeListener("lair:devenv:progress", listener);
    },
    readIni: (
      name: string,
      version: string,
    ): Promise<{
      ok: boolean;
      settings?: DevenvIniSettings;
      error?: string;
    }> => ipcRenderer.invoke("lair:devenv:read-ini", name, version),
    saveIni: (
      name: string,
      version: string,
      settings: DevenvIniSettings,
    ): Promise<DevenvIniResult> =>
      ipcRenderer.invoke("lair:devenv:save-ini", name, version, settings),
    openIni: (
      name: string,
      version: string,
      settings: DevenvIniSettings,
    ): Promise<DevenvIniResult> =>
      ipcRenderer.invoke("lair:devenv:open-ini", name, version, settings),
    setup: (tool: string): Promise<RunResult> =>
      ipcRenderer.invoke("lair:devenv:setup", tool),
  },

  /** Eventos de runtime compartidos por Logs, Dumps y Terminal. */
  runtime: {
    events: (kind?: RuntimeKind): Promise<RuntimeEvent[]> =>
      ipcRenderer.invoke("lair:runtime:events", kind),
    push: (event: RuntimeEventInput): Promise<RuntimeEvent> =>
      ipcRenderer.invoke("lair:runtime:push", event),
    clear: (kind?: RuntimeKind): Promise<{ ok: boolean }> =>
      ipcRenderer.invoke("lair:runtime:clear", kind),
  },

  /** SMTP inbox captured on 127.0.0.1:2525. */
  mail: {
    status: (): Promise<{ running: boolean; port: number; error?: string }> =>
      ipcRenderer.invoke("lair:mail:status"),
    list: (): Promise<CapturedMail[]> => ipcRenderer.invoke("lair:mail:list"),
    delete: (id: string): Promise<{ ok: boolean }> =>
      ipcRenderer.invoke("lair:mail:delete", id),
    clear: (): Promise<{ ok: boolean }> => ipcRenderer.invoke("lair:mail:clear"),
    open: (id: string): Promise<LocalActionResult> =>
      ipcRenderer.invoke("lair:mail:open", id),
  },

  /** Snapshots de sitios bajo userData/backups. */
  backups: {
    list: (): Promise<BackupFile[]> => ipcRenderer.invoke("lair:backups:list"),
    create: (
      source: string,
      label: string,
      type: "full" | "db",
    ): Promise<LocalActionResult & { backup?: BackupFile }> =>
      ipcRenderer.invoke("lair:backups:create", source, label, type),
    delete: (id: string): Promise<{ ok: boolean }> =>
      ipcRenderer.invoke("lair:backups:delete", id),
    open: (id: string): Promise<LocalActionResult> =>
      ipcRenderer.invoke("lair:backups:open", id),
    restore: (id: string, target: string): Promise<LocalActionResult> =>
      ipcRenderer.invoke("lair:backups:restore", id, target),
    settings: (): Promise<BackupSettings> =>
      ipcRenderer.invoke("lair:backups:settings-get"),
    setSettings: (settings: BackupSettings): Promise<BackupSettings> =>
      ipcRenderer.invoke("lair:backups:settings-set", settings),
  },

  openExternal: (url: string): Promise<LocalActionResult> =>
    ipcRenderer.invoke("lair:open-external", url),
  saveFile: (name: string, content: string): Promise<LocalActionResult> =>
    ipcRenderer.invoke("lair:files:save", name, content),

  project: {
    create: (request: ProjectCreateRequest): Promise<ProjectCreateResult> =>
      ipcRenderer.invoke("lair:project:create", request),
    onProgress: (callback: (progress: ProjectProgress) => void): (() => void) => {
      const listener = (_event: unknown, progress: ProjectProgress) => callback(progress);
      ipcRenderer.on("lair:project:progress", listener);
      return () => ipcRenderer.removeListener("lair:project:progress", listener);
    },
  },

  settings: {
    read: (): Promise<StoredSettings> => ipcRenderer.invoke("lair:settings:read"),
    write: (patch: Partial<StoredSettings>): Promise<StoredSettings> =>
      ipcRenderer.invoke("lair:settings:write", patch),
  },
  pickFolder: (): Promise<FolderChoice> => ipcRenderer.invoke("lair:dialog:folder"),
  reveal: (target: string): Promise<LocalActionResult> =>
    ipcRenderer.invoke("lair:sites:reveal", target),

  metrics: (): Promise<{
    rssMb: number;
    heapMb: number;
    gpu: string;
    uptimeSec: number;
  }> => ipcRenderer.invoke("lair:metrics"),

  services: {
    report: (services: Array<{ id: string; type: string; status: string }>): Promise<{ ok: boolean }> =>
      ipcRenderer.invoke("lair:services:report", services),
    get: (): Promise<Array<{ id: string; type: string; status: string }>> =>
      ipcRenderer.invoke("lair:services:get"),
  },

  updates: {
    check: (): Promise<ToolUpdatesState> => ipcRenderer.invoke("lair:updates:check"),
    onState: (callback: (state: ToolUpdatesState) => void): (() => void) => {
      const listener = (_event: unknown, state: ToolUpdatesState) => callback(state);
      ipcRenderer.on("lair:updates:state", listener);
      return () => ipcRenderer.removeListener("lair:updates:state", listener);
    },
  },

  /** First-run setup window. */
  installer: {
    setup: (): Promise<{
      ok: boolean;
      path?: string;
      created?: boolean;
      error?: string;
    }> => ipcRenderer.invoke("lair:installer:setup"),
    finish: (): Promise<{ ok: boolean }> =>
      ipcRenderer.invoke("lair:installer:finish"),
    open: (): Promise<{ ok: boolean }> =>
      ipcRenderer.invoke("lair:installer:open"),
  },
};

contextBridge.exposeInMainWorld("lair", api);

export type LairApi = typeof api;
