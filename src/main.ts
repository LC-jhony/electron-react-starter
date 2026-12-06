import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  shell,
  Tray,
} from "electron";
import { autoUpdater } from "electron-updater";
import { spawn, spawnSync, type ChildProcess } from "child_process";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import {
  availableVersions,
  binPath,
  checkToolUpdates,
  devenvSetup,
  devenvVersion,
  iniPath,
  installedTools,
  installTool,
  normalizeChannel,
  readIni,
  saveIni,
  uninstallTool,
} from "./lib/devenv";
import type { IniSettings } from "./lib/devenv";
import {
  backupPath,
  clearEvents,
  clearMail,
  createBackup,
  deleteBackup,
  deleteMail,
  expandHome as expandUserPath,
  listBackups,
  listEvents,
  listMail,
  loadBackupSettings,
  mailStatus,
  pushEvent,
  readSettings,
  restoreBackup,
  saveBackupSettings,
  startMailServer,
  writeSettings,
  stopMailServer,
  type RuntimeKind,
} from "./lib/runtime";

const env = process.env.NODE_ENV;
const OVERLAY_COLOR = "#00000000";
const OVERLAY_HEIGHT = 48;

const iconPath = path.join(app.getAppPath(), "resources", "icon.png");
const appIcon = fs.existsSync(iconPath) ? iconPath : undefined;

// Disable automatic download: the package is downloaded only after user confirmation.
autoUpdater.autoDownload = false;

function sendUpdate(state: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send("lair:update:state", state);
  }
}

function setupUpdater(): void {
  autoUpdater.on("checking-for-update", () => sendUpdate({ status: "checking" }));
  autoUpdater.on("update-available", (info) =>
    sendUpdate({ status: "available", version: info.version }),
  );
  autoUpdater.on("update-not-available", () =>
    sendUpdate({ status: "not-available" }),
  );
  autoUpdater.on("download-progress", (p) =>
    sendUpdate({
      status: "downloading",
      percent: Math.round(p.percent),
    }),
  );
  autoUpdater.on("update-downloaded", (info) =>
    sendUpdate({ status: "downloaded", version: info.version }),
  );
  autoUpdater.on("error", (err) =>
    sendUpdate({ status: "error", message: err.message }),
  );

  ipcMain.handle("lair:update:check", () => autoUpdater.checkForUpdates());

  ipcMain.handle("lair:update:install", async () => {
    await autoUpdater.quitAndInstall();
    return true;
  });
}

// ---------- Binarios empaquetados (resources/bin) ----------

function devenvPath(): string {
  return binPath("devenv");
}

function caddyBinPath(): string {
  return binPath("caddy");
}

// ---------- Caddy: servidor local de los sitios (.test) ----------

type CaddySiteSpec = {
  name: string;
  path: string;
  https: boolean;
};

type CaddyStartResult = { ok: boolean; error?: string; pid?: number };

const CADDY_ADMIN = "localhost:2019";
const CADDY_MAX_SITES = 64;

let caddyProc: ChildProcess | null = null;
let caddyStderr = "";
let caddyConfigPath = "";
let caddySites: CaddySiteSpec[] = [];

function expandHome(p: string): string {
  if (p === "~") return app.getPath("home");
  if (p.startsWith("~/")) return path.join(app.getPath("home"), p.slice(2));
  return p;
}

function siteRoot(p: string): string {
  const expanded = expandHome(p);
  const publicDir = path.join(expanded, "public");
  return fs.existsSync(publicDir) ? publicDir : expanded;
}

/** Convierte el nombre del sitio en un dominio seguro (`mi-sitio.test`). */
function normalizeSiteName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
}

/** Valida lo que llega del renderer: nombres y rutas que acaban en un Caddyfile. */
function parseSites(input: unknown): CaddySiteSpec[] {
  if (!Array.isArray(input)) return [];
  const sites: CaddySiteSpec[] = [];
  for (const raw of input.slice(0, CADDY_MAX_SITES)) {
    if (typeof raw !== "object" || raw === null) continue;
    const { name, path: sitePath, https } = raw as Record<string, unknown>;
    if (typeof name !== "string" || typeof sitePath !== "string") continue;
    const safeName = normalizeSiteName(name);
    if (!safeName || sitePath.trim() === "") continue;
    sites.push({ name: safeName, path: sitePath, https: https === true });
  }
  return sites;
}

function caddyConfigDir(): string {
  const dir = path.join(app.getPath("userData"), "caddy");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function caddyDataDir(): string {
  const dir = path.join(caddyConfigDir(), "data");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** Cita un valor para que rutas con espacios o `{` no rompan el Caddyfile. */
function quoteCaddyValue(value: string): string {
  return JSON.stringify(value);
}

function buildCaddyfile(sites: CaddySiteSpec[]): string {
  const lines: string[] = [
    "{",
    `\tadmin ${CADDY_ADMIN}`,
    `\tstorage file_system ${quoteCaddyValue(caddyDataDir())}`,
    "}",
  ];
  for (const site of sites) {
    lines.push("", `${site.name}.test {`);
    lines.push(`\troot * ${quoteCaddyValue(siteRoot(site.path))}`);
    if (site.https) lines.push("\ttls internal");
    lines.push("\tencode gzip");
    lines.push("\tfile_server");
    lines.push("}");
  }
  return lines.join("\n") + "\n";
}

async function caddyRunning(): Promise<boolean> {
  try {
    const res = await fetch(`http://${CADDY_ADMIN}/config/`, {
      signal: AbortSignal.timeout(1500),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function setupIpc(): void {
  // Run devenv (or a script) safely: no shell, bounded output.
  ipcMain.handle(
    "lair:run",
    async (_event, command: string, args: string[], nodeVersion?: string, cwd?: string) => {
      if (typeof command !== "string" || command.trim() === "") {
        return { ok: false, stdout: "", stderr: "empty command", code: 1 };
      }
      if (!Array.isArray(args) || args.some((a) => typeof a !== "string")) {
        return { ok: false, stdout: "", stderr: "invalid arguments", code: 1 };
      }
      let bin = command;
      if (command === "devenv") {
        bin = devenvPath();
        if (!bin) {
          return {
            ok: false,
            stdout: "",
            stderr: "devenv is not packaged. Run npm run sync:devenv before packaging.",
            code: 1,
          };
        }
      }
      if (command === "lair") {
        bin = binPath("lair");
        if (!bin) {
          return {
            ok: false,
            stdout: "",
            stderr: "lair is not packaged. Run npm run sync:lair before packaging.",
            code: 1,
          };
        }
      }

      // When a specific Node version is requested, its bin folder is placed
      // first in PATH so the manager from that version is used.
      const env = { ...process.env };
      if (typeof nodeVersion === "string" && nodeVersion !== "") {
        const tool = installedTools().find(
          (item) => item.package === "node" && item.version === nodeVersion,
        );
        if (tool) {
          const binDir = path.dirname(tool.binary);
          const pathValue = `${binDir}${path.delimiter}${env.PATH ?? env.Path ?? ""}`;
          env.PATH = pathValue;
          env.Path = pathValue;
        }
      }

      let workDir: string | undefined;
      if (typeof cwd === "string" && cwd.trim() !== "") {
        const candidate = path.resolve(expandUserPath(cwd));
        const home = path.resolve(app.getPath("home"));
        if (candidate.startsWith(home + path.sep) && fs.existsSync(candidate)) {
          workDir = candidate;
        }
      }

      return new Promise((resolve) => {
        const child = spawn(bin, args, {
          env,
          ...(workDir ? { cwd: workDir } : {}),
          windowsHide: true,
        });
        let stdout = "";
        let stderr = "";
        const MAX = 4 * 1024 * 1024; // 4 MiB por salida
        child.stdout.on("data", (chunk: Buffer) => {
          if (stdout.length < MAX) stdout += chunk.toString().slice(0, MAX - stdout.length);
        });
        child.stderr.on("data", (chunk: Buffer) => {
          if (stderr.length < MAX) stderr += chunk.toString().slice(0, MAX - stderr.length);
        });
        child.on("error", (err) =>
          resolve({ ok: false, stdout, stderr: err.message, code: 1 }),
        );
        child.on("close", (code) => {
          const result = { ok: code === 0, stdout, stderr, code };
          pushEvent({
            kind: "log",
            source: "terminal",
            summary: `${command} ${args.join(" ")}`.trim(),
            detail: (stderr || stdout).slice(0, 4000),
            level: result.ok ? "info" : "error",
          });
          resolve(result);
        });
      });
    },
  );
}

function caddyError(): string {
  const detail = caddyStderr.trim();
  const hint = /permission denied|bind: permission/i.test(detail)
    ? " Caddy necesita privilegios para los puertos 80/443."
    : "";
  const message = detail || `caddy did not respond on ${CADDY_ADMIN}`;
  return `${message}${hint}`.slice(0, 800);
}

function stopCaddy(): void {
  const proc = caddyProc;
  caddyProc = null;
  if (proc && proc.exitCode === null && proc.signalCode === null) {
    proc.kill();
  }
}

async function ipcCaddyStart(input: unknown): Promise<CaddyStartResult> {
  const sites = parseSites(input);
  if (sites.length === 0) {
    return { ok: false, error: "no valid sites to serve" };
  }

  const bin = caddyBinPath();
  if (!bin) {
    return {
      ok: false,
      error: "caddy is not packaged. Run npm run sync:devenv before packaging.",
    };
  }
  if (caddyProc) return { ok: false, error: "caddy is already running" };
  if (await caddyRunning()) {
    return { ok: false, error: `ya hay un Caddy respondiendo en ${CADDY_ADMIN}` };
  }

  const dir = caddyConfigDir();
  const caddyfile = path.join(dir, "Caddyfile");
  fs.writeFileSync(caddyfile, buildCaddyfile(sites));
  caddyConfigPath = caddyfile;
  caddySites = sites;

  const check = spawnSync(
    bin,
    ["validate", "--config", caddyfile, "--adapter", "caddyfile"],
    { encoding: "utf8" },
  );
  if (check.status !== 0) {
    const detail = (check.stderr || check.stdout || "Invalid Caddyfile").trim();
    return { ok: false, error: detail.slice(0, 800) };
  }

  caddyStderr = "";
  const proc = spawn(
    bin,
    ["run", "--config", caddyfile, "--adapter", "caddyfile"],
    { cwd: dir, stdio: ["ignore", "ignore", "pipe"], windowsHide: true },
  );
  caddyProc = proc;

  proc.stderr?.on("data", (chunk: Buffer) => {
    const text = chunk.toString().trim();
    caddyStderr = (caddyStderr + text).slice(-2000);
    if (text) {
      pushEvent({
        kind: "log",
        source: "caddy",
        summary: text.split("\n")[0].slice(0, 180),
        detail: text.slice(0, 3000),
        level: "warning",
      });
    }
  });
  proc.on("error", (err) => {
    caddyStderr = err.message;
    if (caddyProc === proc) caddyProc = null;
  });
  proc.on("exit", () => {
    if (caddyProc === proc) caddyProc = null;
  });

  for (let i = 0; i < 40 && caddyProc; i++) {
    if (await caddyRunning()) return { ok: true, pid: proc.pid };
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  if (await caddyRunning()) return { ok: true, pid: proc.pid };

  stopCaddy();
  return { ok: false, error: caddyError() };
}

// ---------- Certificados: PKI interna de Caddy ----------

type CaddyCertInfo = {
  domain: string;
  issuer: string;
  subject: string;
  expires: string;
  fingerprint: string;
  path: string;
};

function caddyStorageDir(): string {
  return path.join(app.getPath("userData"), "caddy", "data");
}

function caddyCaPath(): string {
  return path.join(caddyStorageDir(), "caddy", "pki", "authorities", "local", "root.crt");
}

function trustStatePath(): string {
  return path.join(caddyConfigDir(), "trust-state.json");
}

function readTrustState(): boolean {
  try {
    return JSON.parse(fs.readFileSync(trustStatePath(), "utf8")).trusted === true;
  } catch {
    return false;
  }
}

function writeTrustState(trusted: boolean): void {
  fs.writeFileSync(trustStatePath(), JSON.stringify({ trusted }) + "\n");
}

function x509Info(file: string): Omit<CaddyCertInfo, "domain"> | null {
  try {
    const cert = new crypto.X509Certificate(fs.readFileSync(file));
    const date = new Date(cert.validTo);
    return {
      issuer: cert.issuer,
      subject: cert.subject,
      expires: Number.isNaN(date.getTime()) ? cert.validTo : date.toISOString().slice(0, 10),
      fingerprint: cert.fingerprint,
      path: file,
    };
  } catch {
    return null;
  }
}

function certificateDomains(): string[] {
  const domains = new Set<string>();
  if (caddyConfigPath && fs.existsSync(caddyConfigPath)) {
    const config = fs.readFileSync(caddyConfigPath, "utf8");
    for (const match of config.matchAll(/^([a-z0-9-]+\.test)\s*\{([\s\S]*?)^\}/gm)) {
      if (/tls\s+internal/.test(match[2])) domains.add(match[1]);
    }
  }
  const certRoot = path.join(caddyStorageDir(), "caddy", "certificates", "local");
  if (fs.existsSync(certRoot)) {
    for (const entry of fs.readdirSync(certRoot, { withFileTypes: true })) {
      if (entry.isDirectory()) domains.add(entry.name);
    }
  }
  return [...domains].sort();
}

async function certificateState(): Promise<{
  ok: boolean;
  running: boolean;
  certificates: CaddyCertInfo[];
  ca: (Omit<CaddyCertInfo, "domain"> & { trusted: boolean }) | null;
  error?: string;
}> {
  try {
    const running = await caddyRunning();
    const caInfo = x509Info(caddyCaPath());
    const certRoot = path.join(caddyStorageDir(), "caddy", "certificates", "local");
    const certificates = certificateDomains().map((domain) => {
      const file = path.join(certRoot, domain, `${domain}.crt`);
      const info = x509Info(file);
      return {
        domain,
        issuer: info?.issuer ?? "Caddy local CA",
        subject: info?.subject ?? domain,
        expires: info?.expires ?? "pending",
        fingerprint: info?.fingerprint ?? "",
        path: file,
      };
    });
    return {
      ok: true,
      running,
      certificates,
      ca: caInfo ? { ...caInfo, trusted: readTrustState() } : null,
    };
  } catch (error) {
    return {
      ok: false,
      running: false,
      certificates: [],
      ca: null,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function runCaddy(args: string[]): { ok: boolean; output?: string; error?: string } {
  const bin = caddyBinPath();
  if (!bin) {
    return { ok: false, error: "caddy is not packaged. Run npm run sync:devenv." };
  }
  const result = spawnSync(bin, args, { encoding: "utf8" });
  const output = (result.stderr || result.stdout || "").trim();
  return result.status === 0
    ? { ok: true, output }
    : { ok: false, error: output.slice(0, 800) || `caddy ${args[0]} failed` };
}

function reloadCaddy(): { ok: boolean; output?: string; error?: string } {
  if (!caddyConfigPath || !fs.existsSync(caddyConfigPath)) {
    return { ok: false, error: "No Caddyfile has been generated yet." };
  }
  return runCaddy(["reload", "--config", caddyConfigPath, "--adapter", "caddyfile"]);
}

function trustCa(trusted: boolean): { ok: boolean; output?: string; error?: string } {
  const caPath = caddyCaPath();
  if (!fs.existsSync(caPath)) {
    return { ok: false, error: "Caddy has not created its local CA yet." };
  }
  const result = runCaddy([trusted ? "trust" : "untrust", "--ca", caPath]);
  if (result.ok) writeTrustState(trusted);
  return result;
}

async function regenerateCa(): Promise<{ ok: boolean; error?: string }> {
  try {
    fs.rmSync(path.join(caddyStorageDir(), "caddy", "pki", "authorities", "local"), {
      recursive: true,
      force: true,
    });
    writeTrustState(false);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  if (await caddyRunning()) {
    const reloaded = reloadCaddy();
    return { ok: reloaded.ok, error: reloaded.error };
  }
  if (caddySites.length > 0) {
    const started = await ipcCaddyStart(caddySites);
    return { ok: started.ok, error: started.error };
  }
  return { ok: true };
}

function setupCaddyIpc(): void {
  ipcMain.handle("lair:caddy:start", (_event, sites: unknown) =>
    ipcCaddyStart(sites),
  );
  ipcMain.handle("lair:caddy:stop", () => {
    stopCaddy();
    return { ok: true };
  });
  ipcMain.handle("lair:caddy:status", async () => ({
    running: await caddyRunning(),
    pid: caddyProc?.pid ?? null,
  }));
  ipcMain.handle("lair:caddy:certificates", () => certificateState());
  ipcMain.handle("lair:caddy:trust-ca", (_event, trusted: unknown) =>
    trustCa(trusted !== false),
  );
  ipcMain.handle("lair:caddy:reload", () => reloadCaddy());
  ipcMain.handle("lair:caddy:regenerate-ca", () => regenerateCa());
  ipcMain.handle("lair:caddy:open-ca", async () => {
    const caPath = caddyCaPath();
    if (!fs.existsSync(caPath)) {
      return { ok: false, error: "Caddy has not created its local CA yet." };
    }
    const error = await shell.openPath(caPath);
    return error ? { ok: false, error } : { ok: true, path: caPath };
  });
  ipcMain.handle("lair:caddy:open-certificate", async (_event, domain: unknown) => {
    const name = String(domain);
    if (!/^[a-z0-9-]+\.test$/.test(name) || !certificateDomains().includes(name)) {
      return { ok: false, error: "Dominio no reconocido por Caddy." };
    }
    const file = path.join(
      caddyStorageDir(),
      "caddy",
      "certificates",
      "local",
      name,
      `${name}.crt`,
    );
    if (!fs.existsSync(file)) {
      return { ok: false, error: "Caddy has not issued this certificate yet." };
    }
    const error = await shell.openPath(file);
    return error ? { ok: false, error } : { ok: true, path: file };
  });
}

// ---------- devenv: versiones y manifiestos firmados ----------

function setupDevenvIpc(): void {
  ipcMain.handle("lair:devenv:version", () => devenvVersion());

  ipcMain.handle("lair:devenv:available", async (_event, channel: unknown) => {
    try {
      const { info, versions } = await availableVersions(normalizeChannel(channel));
      return { ok: true, info, versions };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "manifest unavailable",
      };
    }
  });

  ipcMain.handle("lair:devenv:installed", () => installedTools());

  ipcMain.handle(
    "lair:devenv:install",
    (event, name: unknown, version: unknown, channel: unknown) =>
      installTool(String(name), String(version), normalizeChannel(channel), (progress) => {
        if (!event.sender.isDestroyed()) {
          event.sender.send("lair:devenv:progress", {
            package: String(name),
            version: String(version),
            ...progress,
          });
        }
      }),
  );

  ipcMain.handle("lair:devenv:uninstall", (_event, name: unknown, version: unknown) =>
    uninstallTool(String(name), String(version)),
  );

  ipcMain.handle("lair:devenv:read-ini", (_event, name: unknown, version: unknown) =>
    readIni(String(name), String(version)),
  );

  ipcMain.handle(
    "lair:devenv:save-ini",
    (_event, name: unknown, version: unknown, settings: unknown) =>
      saveIni(String(name), String(version), (settings ?? {}) as IniSettings),
  );

  ipcMain.handle(
    "lair:devenv:open-ini",
    async (_event, name: unknown, version: unknown, settings: unknown) => {
      const resolved = iniPath(String(name), String(version));
      if (!resolved.ok || !resolved.path) return resolved;
      // If the version has no php.ini yet, create it with current settings.
      if (!fs.existsSync(resolved.path)) {
        const saved = saveIni(
          String(name),
          String(version),
          (settings ?? {}) as IniSettings,
        );
        if (!saved.ok) return saved;
      }
      const error = await shell.openPath(resolved.path);
      return error
        ? { ok: false, error }
        : { ok: true, path: resolved.path };
    },
  );

  ipcMain.handle("lair:devenv:setup", (_event, tool: unknown) =>
    devenvSetup(String(tool)),
  );
}

function setupRuntimeIpc(): void {
  ipcMain.handle("lair:runtime:events", (_event, kind: unknown) =>
    listEvents(kind ? (String(kind) as RuntimeKind) : undefined),
  );
  ipcMain.handle("lair:runtime:push", (_event, event: unknown) => {
    const raw = (event ?? {}) as Record<string, unknown>;
    if (typeof raw.summary !== "string") return null;
    return pushEvent({
      kind: (["log", "dump", "sql", "http"].includes(String(raw.kind))
        ? String(raw.kind)
        : "log") as RuntimeKind,
      source: String(raw.source ?? "lair"),
      summary: raw.summary.slice(0, 300),
      detail: String(raw.detail ?? "").slice(0, 8000),
      level: (["debug", "info", "warning", "error"].includes(String(raw.level))
        ? String(raw.level)
        : "info") as "debug" | "info" | "warning" | "error",
    });
  });
  ipcMain.handle("lair:runtime:clear", (_event, kind: unknown) => {
    clearEvents(kind ? (String(kind) as RuntimeKind) : undefined);
    return { ok: true };
  });

  ipcMain.handle("lair:mail:status", () => mailStatus());
  ipcMain.handle("lair:mail:list", () => listMail());
  ipcMain.handle("lair:mail:delete", (_event, id: unknown) => {
    deleteMail(String(id));
    return { ok: true };
  });
  ipcMain.handle("lair:mail:clear", () => {
    clearMail();
    return { ok: true };
  });
  ipcMain.handle("lair:mail:open", async (_event, id: unknown) => {
    const safe = String(id);
    if (!/^m\d+$/.test(safe)) return { ok: false, error: "Invalid message" };
    const file = path.join(app.getPath("userData"), "mail", `${safe}.eml`);
    if (!fs.existsSync(file)) return { ok: false, error: "Mensaje no encontrado" };
    const error = await shell.openPath(file);
    return error ? { ok: false, error } : { ok: true, path: file };
  });

  ipcMain.handle("lair:backups:list", () => listBackups());
  ipcMain.handle("lair:backups:create", (_event, source: unknown, label: unknown, type: unknown) =>
    createBackup(String(source), String(label), type === "db" ? "db" : "full"),
  );
  ipcMain.handle("lair:backups:delete", (_event, id: unknown) => {
    deleteBackup(String(id));
    return { ok: true };
  });
  ipcMain.handle("lair:backups:open", async (_event, id: unknown) => {
    const file = backupPath(String(id));
    if (!fs.existsSync(file)) return { ok: false, error: "Backup no encontrado" };
    await shell.showItemInFolder(file);
    return { ok: true };
  });
  ipcMain.handle("lair:backups:restore", (_event, id: unknown, target: unknown) =>
    restoreBackup(String(id), String(target)),
  );
  ipcMain.handle("lair:backups:settings-get", () => loadBackupSettings());
  ipcMain.handle("lair:backups:settings-set", (_event, settings: unknown) =>
    saveBackupSettings(settings as ReturnType<typeof loadBackupSettings>),
  );

  ipcMain.handle("lair:metrics", async () => {
    const memory = process.memoryUsage();
    let gpu = "unknown";
    try {
      const info = (await app.getGPUInfo("basic")) as {
        gpuDevice?: Array<{ deviceString?: string }>;
        auxAttributes?: Record<string, unknown>;
      };
      gpu =
        info.gpuDevice?.[0]?.deviceString ||
        String(info.auxAttributes?.glRenderer ?? "") ||
        "unknown";
    } catch {
      // Some sessions do not expose GPU information.
    }
    return {
      rssMb: Number((memory.rss / 1024 / 1024).toFixed(1)),
      heapMb: Number((memory.heapUsed / 1024 / 1024).toFixed(1)),
      gpu: String(gpu).slice(0, 120),
      uptimeSec: Math.round(process.uptime()),
    };
  });

  ipcMain.handle("lair:services:report", (_event, services: unknown) => {
    if (Array.isArray(services)) {
      reportedServices = services
        .filter((item) => item && typeof item === "object")
        .map((item) => {
          const raw = item as Record<string, unknown>;
          return {
            id: String(raw.id ?? ""),
            type: String(raw.type ?? ""),
            status: String(raw.status ?? "stopped"),
          };
        });
    }
    return { ok: true };
  });
  ipcMain.handle("lair:services:get", () => reportedServices);

  ipcMain.handle("lair:updates:check", () => checkToolUpdates());

  ipcMain.handle("lair:settings:read", () => readSettings());
  ipcMain.handle("lair:settings:write", (_event, patch: unknown) => {
    const next = writeSettings((patch ?? {}) as Partial<ReturnType<typeof readSettings>>);
    if (typeof next.general?.updates === "boolean") {
      autoUpdater.autoDownload = next.general.updates;
    }
    return next;
  });

  ipcMain.handle(
    "lair:project:create",
    (event, request: unknown) => {
      const raw = (request ?? {}) as Record<string, unknown>;
      const name = String(raw.name ?? "");
      if (!/^[a-z0-9][a-z0-9._-]*$/.test(name)) {
        return Promise.resolve({ ok: false, error: "Invalid project name" });
      }
      const bin = binPath("lair");
      if (!bin) {
        return Promise.resolve({
          ok: false,
          error: "lair is not packaged. Run npm run sync:lair.",
        });
      }
      const parent = path.resolve(
        expandUserPath(String(raw.parent || path.join(app.getPath("home"), "Lair"))),
      );
      const home = path.resolve(app.getPath("home"));
      if (!parent.startsWith(home + path.sep)) {
        return Promise.resolve({ ok: false, error: "The parent folder must be inside $HOME" });
      }
      fs.mkdirSync(parent, { recursive: true });

      const args = [
        "new",
        name,
        "--parent",
        parent,
        "--stack",
        String(raw.stack || "blade"),
        "--database",
        String(raw.database || "sqlite"),
        "--db-name",
        String(raw.dbName || `${name.replace(/-/g, "_")}_dev`),
        "--db-host",
        String(raw.dbHost || "127.0.0.1"),
        "--node-manager",
        String(raw.nodeManager || "npm"),
        "--testing",
        String(raw.testing || "pest"),
        "--no-interaction",
      ];
      if (raw.secure === true) args.push("--secure");
      if (raw.createDb !== true) args.push("--no-create-db");
      if (raw.startService !== true) args.push("--no-start");
      if (raw.git === true) args.push("--git");
      if (raw.auth === false) args.push("--no-auth");

      const env = { ...process.env };
      if (typeof raw.dbPassword === "string") env.LAIR_DB_PASSWORD = raw.dbPassword;

      return new Promise<{ ok: boolean; error?: string; stdout?: string; site?: string; path?: string }>(
        (resolve) => {
          const child = spawn(bin, args, {
            env,
            cwd: parent,
            windowsHide: true,
          });
          let stdout = "";
          let stderr = "";
          const emit = (line: string) => {
            const clean = line.trim();
            if (!clean) return;
            const progress = projectPhase(clean);
            if (!event.sender.isDestroyed()) {
              event.sender.send("lair:project:progress", { ...progress, detail: clean });
            }
          };
          child.stdout.on("data", (chunk: Buffer) => {
            const text = chunk.toString();
            stdout += text;
            for (const line of text.split(/\r?\n/)) emit(line);
          });
          child.stderr.on("data", (chunk: Buffer) => {
            const text = chunk.toString();
            stderr += text;
            for (const line of text.split(/\r?\n/)) emit(line);
          });
          child.on("error", (error) =>
            resolve({ ok: false, error: error.message, stdout, site: name }),
          );
          child.on("close", (code) => {
            const output = stdout + stderr;
            const ok = code === 0;
            // Internal CLI-style token so projectPhase reports 100% on success.
            if (ok) emit("Proyecto listo");
            pushEvent({
              kind: "log",
              source: "lair",
              summary: `lair new ${name}`,
              detail: output.slice(0, 4000),
              level: ok ? "info" : "error",
            });
            resolve({
              ok,
              error: ok ? undefined : output.trim().slice(0, 800) || `lair exited ${code}`,
              stdout,
              site: name,
              path: path.join(parent, name),
            });
          });
        },
      );
    },
  );

  ipcMain.handle("lair:dialog:folder", async () => {
    const result = await dialog.showOpenDialog({
      title: "Choose a project folder",
      properties: ["openDirectory"],
    });
    if (result.canceled || !result.filePaths[0]) return { ok: false };
    const folder = result.filePaths[0];
    return {
      ok: true,
      path: folder,
      laravel: fs.existsSync(path.join(folder, "artisan")),
      wordpress: fs.existsSync(path.join(folder, "wp-config.php")),
      node: fs.existsSync(path.join(folder, "package.json")),
    };
  });

  ipcMain.handle("lair:sites:reveal", async (_event, target: unknown) => {
    const candidate = path.resolve(expandUserPath(String(target)));
    const home = path.resolve(app.getPath("home"));
    if (!candidate.startsWith(home + path.sep)) {
      return { ok: false, error: "Route fuera del directorio del usuario" };
    }
    await shell.showItemInFolder(candidate);
    return { ok: true };
  });

  ipcMain.handle("lair:installer:setup", () => {
    try {
      const projects = path.join(app.getPath("home"), "Lair");
      const created = !fs.existsSync(projects);
      fs.mkdirSync(projects, { recursive: true });
      return { ok: true, path: projects, created };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });

  ipcMain.handle("lair:installer:finish", () => {
    writeSettings({ installerDone: true });
    openMainWindow();
    return { ok: true };
  });
  ipcMain.handle("lair:installer:open", () => {
    createInstallerWindow();
    return { ok: true };
  });

  ipcMain.handle("lair:files:save", async (_event, name: unknown, content: unknown) => {
    const safe = String(name)
      .replace(/[^a-z0-9._-]/gi, "_")
      .replace(/^\.+/, "")
      .slice(0, 80);
    if (!safe) return { ok: false, error: "Invalid file name" };
    try {
      const dir = path.join(app.getPath("userData"), "exports");
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, safe);
      fs.writeFileSync(file, String(content ?? ""));
      await shell.showItemInFolder(file);
      return { ok: true, path: file };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  });

  ipcMain.handle("lair:open-external", async (_event, url: unknown) => {
    const value = String(url);
    if (!/^https?:\/\//i.test(value)) return { ok: false, error: "Invalid URL" };
    await shell.openExternal(value);
    return { ok: true };
  });
}

function applyOverlayTheme(win: BrowserWindow, dark: boolean): void {
  if (win.isDestroyed()) return;
  win.setTitleBarOverlay({
    color: OVERLAY_COLOR,
    symbolColor: dark ? "#ffffff" : "#18181b",
    height: OVERLAY_HEIGHT,
  });
}

let mainWindow: BrowserWindow | null = null;
let installerWindow: BrowserWindow | null = null;
let reportedServices: Array<{ id: string; type: string; status: string }> = [];

function installerUrl(): string {
  const query = "?installer=1";
  return env === "development"
    ? `http://localhost:3000${query}`
    : `file://${path.join(__dirname, "../renderer/index.html")}${query}`;
}

function createInstallerWindow(): void {
  if (installerWindow && !installerWindow.isDestroyed()) {
    installerWindow.focus();
    return;
  }
  const win = new BrowserWindow({
    width: 940,
    height: 720,
    minWidth: 760,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    title: "Set up Lair",
    ...(appIcon && process.platform !== "darwin" ? { icon: appIcon } : {}),
    titleBarStyle: "hidden",
    titleBarOverlay: {
      color: OVERLAY_COLOR,
      symbolColor: nativeTheme.shouldUseDarkColors ? "#ffffff" : "#18181b",
      height: OVERLAY_HEIGHT,
    },
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });
  installerWindow = win;
  win.on("closed", () => {
    if (installerWindow === win) installerWindow = null;
  });
  win.on("page-title-updated", (event) => event.preventDefault());
  win.setTitle("");
  win.on("ready-to-show", () => win.show());
  win.webContents.on("did-finish-load", () => {
    applyOverlayTheme(win, nativeTheme.shouldUseDarkColors);
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
  win.loadURL(installerUrl());
}

function openMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
  } else {
    mainWindow.focus();
  }
  if (installerWindow && !installerWindow.isDestroyed()) {
    installerWindow.close();
  }
  installerWindow = null;
}

let tray: Tray | null = null;

function showAppWindow(): void {
  const win = installerWindow && !installerWindow.isDestroyed()
    ? installerWindow
    : mainWindow && !mainWindow.isDestroyed()
      ? mainWindow
      : null;
  if (win) {
    win.show();
    win.focus();
  } else {
    createWindow();
  }
}

function versionsFor(packages: string[]): string {
  const versions = installedTools()
    .filter((tool) => packages.includes(tool.package))
    .map((tool) => tool.version)
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  return versions[0] ?? "not installed";
}

async function refreshTrayMenu(popup = false): Promise<void> {
  if (!tray || tray.isDestroyed()) return;
  const runningServices = reportedServices.filter((service) => service.status === "running");
  const activeService = runningServices[0] ?? reportedServices[0] ?? null;
  const stored = readSettings();
  const sites = Array.isArray(stored.sites) ? stored.sites.length : 0;
  const memory = process.memoryUsage();
  const caddyOn = await caddyRunning();
  let updates = 0;
  try {
    const result = await checkToolUpdates();
    if (result.ok) updates = result.updates.length;
  } catch {
    // The menu remains useful without the catalog.
  }
  let composer = "—";
  const lairBin = binPath("lair");
  if (lairBin) {
    const info = spawnSync(lairBin, ["project", "info"], {
      encoding: "utf8",
      timeout: 4000,
    });
    const text = `${info.stdout ?? ""}\n${info.stderr ?? ""}`;
    composer = /Composer:\s*([^\s]+)/i.exec(text)?.[1] ?? "—";
  }

  const php = versionsFor(["php"]);
  const node = versionsFor(["node"]);
  const serviceLabel = activeService
    ? `${activeService.type}${activeService.status === "running" ? " · running" : " · stopped"}`
    : "none";

  tray.setToolTip(
    `Lair  PHP ${php}  Node ${node}  ${runningServices.length}/${reportedServices.length} services`,
  );
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Lair · Status", enabled: false },
      { label: `PHP      ${php}`, enabled: false },
      { label: `Node     ${node}`, enabled: false },
      { label: `Composer ${composer}`, enabled: false },
      { type: "separator" },
      { label: `Service  ${serviceLabel}`, enabled: false },
      { label: `Caddy    ${caddyOn ? "running" : "stopped"}`, enabled: false },
      { label: `Services ${runningServices.length}/${reportedServices.length} up`, enabled: false },
      { label: `Sites    ${sites}`, enabled: false },
      { type: "separator" },
      { label: `RAM      ${(memory.rss / 1024 / 1024).toFixed(0)} MB`, enabled: false },
      { label: `Updates  ${updates || "none"}`, enabled: false },
      { type: "separator" },
      { label: "Open Lair", click: () => showAppWindow() },
      {
        label: "Check for tool updates",
        click: () => {
          void checkToolUpdates().then((result) => {
            for (const win of BrowserWindow.getAllWindows()) {
              win.webContents.send("lair:updates:state", result);
            }
            void refreshTrayMenu();
          });
        },
      },
      { label: "Refresh status", click: () => void refreshTrayMenu(true) },
      { type: "separator" },
      { label: "Quit", click: () => app.quit() },
    ]),
  );
  if (popup) tray.popUpContextMenu();
}

function createTray(): void {
  if (tray || process.platform === "darwin") return;
  const iconFile = process.platform === "win32" ? "32x32.png" : "16x16.png";
  const icon = nativeImage.createFromPath(
    path.join(app.getAppPath(), "resources", "icons", iconFile),
  );
  if (icon.isEmpty()) return;
  tray = new Tray(icon);
  tray.setToolTip("Lair");
  tray.on("click", () => void refreshTrayMenu(true));
  void refreshTrayMenu();
}

function projectPhase(text: string): { phase: string; percent: number } {
  const value = text.toLowerCase();
  if (value.includes("preparando el instalador")) return { phase: "Preparing installer", percent: 12 };
  // The Go CLI still logs in Spanish; match its text, emit English progress labels.
  if (value.includes("preparando la base")) return { phase: "Preparing database", percent: 28 };
  if (value.includes("laravel new")) return { phase: "Creating project", percent: 45 };
  if (value.includes("guardando la configuración")) return { phase: "Configuring .env", percent: 68 };
  if (value.includes("registrando el sitio")) return { phase: "Registering site", percent: 85 };
  if (value.includes("proyecto listo")) return { phase: "Ready", percent: 100 };
  return { phase: "Working", percent: 35 };
}

async function broadcastUpdates(): Promise<void> {
  const result = await checkToolUpdates();
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send("lair:updates:state", result);
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1000,
    height: 700,
    show: false,
    autoHideMenuBar: true,
    ...(appIcon && process.platform !== "darwin" ? { icon: appIcon } : {}),
    titleBarStyle: "hidden",
    titleBarOverlay: {
      color: OVERLAY_COLOR,
      symbolColor: nativeTheme.shouldUseDarkColors ? "#ffffff" : "#18181b",
      height: OVERLAY_HEIGHT,
    },
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow = win;
  win.on("closed", () => {
    if (mainWindow === win) mainWindow = null;
  });

  // Keeps the native window controls but hides the title text.
  win.on("page-title-updated", (event) => event.preventDefault());
  win.setTitle("");

  win.on("ready-to-show", () => win.show());

  win.webContents.on("did-finish-load", () => {
    applyOverlayTheme(win, nativeTheme.shouldUseDarkColors);
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  if (env === "development") {
    win.loadURL("http://localhost:3000");
    win.webContents.openDevTools();
  } else {
    win.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
}

nativeTheme.on("updated", () => {
  const dark = nativeTheme.shouldUseDarkColors;
  for (const win of BrowserWindow.getAllWindows()) {
    applyOverlayTheme(win, dark);
  }
});

app.whenReady().then(() => {
  if (process.platform === "win32") {
    app.setAppUserModelId("com.lair.app");
  }
  if (process.platform === "darwin" && appIcon) {
    app.dock?.setIcon(appIcon);
  }

  setupIpc();
  setupCaddyIpc();
  setupDevenvIpc();
  setupRuntimeIpc();
  const saved = readSettings();
  if (typeof saved.general?.updates === "boolean") {
    autoUpdater.autoDownload = saved.general.updates;
  }
  setupUpdater();
  createTray();
  if (saved.installerDone) createWindow();
  else createInstallerWindow();
  void broadcastUpdates();
  setInterval(() => void broadcastUpdates(), 30 * 60_000);
  startMailServer();

  // In production, check for updates on startup (after showing the window).
  if (env !== "development") {
    // Do not ask electron-updater to check a repo with no published release:
    // it logs an error on every start. Probe the feed first, silently.
    setTimeout(() => {
      void (async () => {
        try {
          const response = await fetch(
            "https://api.github.com/repos/LC-jhony/lair/releases?per_page=1",
            { signal: AbortSignal.timeout(5_000) },
          );
          const releases = response.ok ? await response.json() : [];
          if (Array.isArray(releases) && releases.length > 0) {
            await autoUpdater.checkForUpdates();
          }
        } catch {
          // No feed or no network: updates are optional.
        }
      })();
    }, 10_000);
  }

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      if (readSettings().installerDone) createWindow();
      else createInstallerWindow();
    }
  });
});

// Caddy and the SMTP inbox run in the main process: stop them on exit.
app.on("before-quit", () => {
  stopCaddy();
  stopMailServer();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

