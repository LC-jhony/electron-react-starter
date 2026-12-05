declare module "*.css";

// API expuesta por src/preload.ts mediante contextBridge (window.lair).
interface LairRunResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  code: number | null;
}

type LairUpdateState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "available"; version: string }
  | { status: "not-available" }
  | { status: "downloading"; percent: number }
  | { status: "downloaded"; version: string }
  | { status: "error"; message: string };

interface LairCaddySite {
  name: string;
  path: string;
  https: boolean;
}

interface LairCaddyStartResult {
  ok: boolean;
  error?: string;
  pid?: number;
}

interface LairCaddyStatus {
  running: boolean;
  pid: number | null;
}

interface LairCaddyCertificate {
  domain: string;
  issuer: string;
  subject: string;
  expires: string;
  fingerprint: string;
  path: string;
}

interface LairCaddyCa extends Omit<LairCaddyCertificate, "domain"> {
  trusted: boolean;
}

interface LairCaddyCertificatesState {
  ok: boolean;
  running: boolean;
  certificates: LairCaddyCertificate[];
  ca: LairCaddyCa | null;
  error?: string;
}

interface LairCaddyActionResult {
  ok: boolean;
  output?: string;
  path?: string;
  error?: string;
}

type LairChannel = "stable" | "beta" | "experimental";

interface LairToolVersion {
  package: string;
  version: string;
  build: number;
  url: string;
  sha256: string;
  size: number;
  published: string;
  prerelease: boolean;
  lts: boolean;
  /** Declared in the local devenv versions.json, but not installable without a signed manifest. */
  catalogOnly?: boolean;
}

interface LairManifestInfo {
  channel: LairChannel;
  generated: string;
  expires: string;
  platform: string;
  packages: string[];
}

interface LairInstalledTool {
  package: string;
  version: string;
  build: number;
  binary: string;
  installedAt: string;
}

interface LairInstallProgress {
  package: string;
  version: string;
  phase: "manifest" | "download" | "verify" | "extract" | "done";
  percent: number;
  detail?: string;
}

interface LairIniSettings {
  limits?: Record<string, string>;
  extensions?: Record<string, boolean>;
}

interface LairIniResult {
  ok: boolean;
  path?: string;
  created?: boolean;
  error?: string;
}

type LairRuntimeKind = "log" | "dump" | "sql" | "http";

interface LairRuntimeEvent {
  id: string;
  kind: LairRuntimeKind;
  source: string;
  summary: string;
  detail: string;
  time: string;
  level: "debug" | "info" | "warning" | "error";
}

interface LairRuntimeEventInput {
  kind: LairRuntimeKind;
  source: string;
  summary: string;
  detail: string;
  level: "debug" | "info" | "warning" | "error";
}

interface LairCapturedMail {
  id: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  attachments: string[];
  body: string;
  raw: string;
}

interface LairBackupFile {
  id: string;
  site: string;
  type: "full" | "db";
  size: string;
  createdAt: number;
  auto: boolean;
}

interface LairBackupSettings {
  auto: boolean;
  retention: number;
  schedule: "hourly" | "daily" | "weekly";
}

interface LairLocalActionResult {
  ok: boolean;
  error?: string;
  path?: string;
}

interface LairStoredSettings {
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
}

interface LairToolUpdate {
  package: string;
  current: string;
  latest: string;
  kind: "update" | "available";
}

interface LairToolUpdatesState {
  ok: boolean;
  updates: LairToolUpdate[];
  error?: string;
}

interface LairProjectCreateRequest {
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
}

interface LairProjectProgress {
  phase: string;
  percent: number;
  detail: string;
}

interface LairProjectCreateResult {
  ok: boolean;
  error?: string;
  stdout?: string;
  site?: string;
  path?: string;
}

interface LairFolderChoice {
  ok: boolean;
  path?: string;
  laravel?: boolean;
  wordpress?: boolean;
  node?: boolean;
}

interface Window {
  lair: {
    run(
      command: string,
      args?: string[],
      nodeVersion?: string,
      cwd?: string,
    ): Promise<LairRunResult>;
    platform: string;
    appVersion: string;
    checkForUpdates(): Promise<void>;
    onUpdate(callback: (state: LairUpdateState) => void): () => void;
    caddy: {
      start(sites: LairCaddySite[]): Promise<LairCaddyStartResult>;
      stop(): Promise<{ ok: boolean }>;
      status(): Promise<LairCaddyStatus>;
      certificates(): Promise<LairCaddyCertificatesState>;
      trustCa(trusted: boolean): Promise<LairCaddyActionResult>;
      reload(): Promise<LairCaddyActionResult>;
      regenerateCa(): Promise<LairCaddyActionResult>;
      openCa(): Promise<LairCaddyActionResult>;
      openCertificate(domain: string): Promise<LairCaddyActionResult>;
    };
    devenv: {
      version(): Promise<{ ok: boolean; version: string; error?: string }>;
      available(channel?: LairChannel): Promise<{
        ok: boolean;
        info?: LairManifestInfo;
        versions?: LairToolVersion[];
        error?: string;
      }>;
      installed(): Promise<LairInstalledTool[]>;
      install(
        name: string,
        version: string,
        channel?: LairChannel,
      ): Promise<{ ok: boolean; error?: string; tool?: LairInstalledTool }>;
      uninstall(name: string, version: string): Promise<{ ok: boolean; error?: string }>;
      onInstallProgress(callback: (progress: LairInstallProgress) => void): () => void;
      readIni(
        name: string,
        version: string,
      ): Promise<{
        ok: boolean;
        settings?: LairIniSettings;
        error?: string;
      }>;
      saveIni(
        name: string,
        version: string,
        settings: LairIniSettings,
      ): Promise<LairIniResult>;
      openIni(
        name: string,
        version: string,
        settings: LairIniSettings,
      ): Promise<LairIniResult>;
      setup(tool: string): Promise<LairRunResult>;
    };
    runtime: {
      events(kind?: LairRuntimeKind): Promise<LairRuntimeEvent[]>;
      push(event: LairRuntimeEventInput): Promise<LairRuntimeEvent>;
      clear(kind?: LairRuntimeKind): Promise<{ ok: boolean }>;
    };
    mail: {
      status(): Promise<{ running: boolean; port: number; error?: string }>;
      list(): Promise<LairCapturedMail[]>;
      delete(id: string): Promise<{ ok: boolean }>;
      clear(): Promise<{ ok: boolean }>;
      open(id: string): Promise<LairLocalActionResult>;
    };
    backups: {
      list(): Promise<LairBackupFile[]>;
      create(
        source: string,
        label: string,
        type: "full" | "db",
      ): Promise<LairLocalActionResult & { backup?: LairBackupFile }>;
      delete(id: string): Promise<{ ok: boolean }>;
      open(id: string): Promise<LairLocalActionResult>;
      restore(id: string, target: string): Promise<LairLocalActionResult>;
      settings(): Promise<LairBackupSettings>;
      setSettings(settings: LairBackupSettings): Promise<LairBackupSettings>;
    };
    openExternal(url: string): Promise<LairLocalActionResult>;
    saveFile(name: string, content: string): Promise<LairLocalActionResult>;
    project: {
      create(request: LairProjectCreateRequest): Promise<LairProjectCreateResult>;
      onProgress(callback: (progress: LairProjectProgress) => void): () => void;
    };
    settings: {
      read(): Promise<LairStoredSettings>;
      write(patch: Partial<LairStoredSettings>): Promise<LairStoredSettings>;
    };
    pickFolder(): Promise<LairFolderChoice>;
    reveal(target: string): Promise<LairLocalActionResult>;
    metrics(): Promise<{
      rssMb: number;
      heapMb: number;
      gpu: string;
      uptimeSec: number;
    }>;
    services: {
      report(services: Array<{ id: string; type: string; status: string }>): Promise<{ ok: boolean }>;
      get(): Promise<Array<{ id: string; type: string; status: string }>>;
    };
    updates: {
      check(): Promise<LairToolUpdatesState>;
      onState(callback: (state: LairToolUpdatesState) => void): () => void;
    };
    installer: {
      setup(): Promise<{
        ok: boolean;
        path?: string;
        created?: boolean;
        error?: string;
      }>;
      finish(): Promise<{ ok: boolean }>;
      open(): Promise<{ ok: boolean }>;
    };
  };
}

