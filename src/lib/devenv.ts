// Lair-side devenv client: locates the packaged binary and verifies the
// signed manifests (Ed25519) and downloads/installs platform-specific tools.
//
// devenv is the factory: it publishes manifest.json + .sig + manifest.pub. Lair is the
// client: it validates the signature with the binary before installing anything.
import { app } from "electron";
import { spawn, spawnSync } from "child_process";
import crypto from "crypto";
import fs from "fs";
import path from "path";

export type RunResult = {
  ok: boolean;
  stdout: string;
  stderr: string;
  code: number | null;
};

export type ToolPlatform =
  | "macos-arm64"
  | "linux-x64"
  | "linux-arm64"
  | "windows-x64";

export type Channel = "stable" | "beta" | "experimental";

export type ManifestEntry = {
  build: number;
  url: string;
  sha256: string;
  size: number;
  published: string;
  prerelease?: boolean;
  lts?: boolean;
  yanked?: Record<string, string>;
};

export type Manifest = {
  schema: number;
  channel: string;
  serial: number;
  generated: string;
  expires: string;
  packages: Record<string, Record<string, Record<string, ManifestEntry>>>;
};

export type AvailableTool = {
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

export type InstalledTool = {
  package: string;
  version: string;
  build: number;
  binary: string;
  installedAt: string;
};

export type ManifestInfo = {
  channel: Channel;
  generated: string;
  expires: string;
  platform: ToolPlatform;
  packages: string[];
};

/** Install progress sent to the renderer while downloading. */
export type InstallProgress = {
  phase: "manifest" | "download" | "verify" | "extract" | "done";
  percent: number;
  detail?: string;
};

/** Settings Lair manages in php.ini for an installed version. */
export type IniSettings = {
  limits?: Record<string, string>;
  extensions?: Record<string, boolean>;
};

export type ToolUpdate = {
  package: string;
  current: string;
  latest: string;
  kind: "update" | "available";
};

const MANIFEST_FILES: Record<Channel, string> = {
  stable: "manifest.json",
  beta: "manifest-beta.json",
  experimental: "manifest-experimental.json",
};

// The "latest release" is often a tool release (e.g. node-26.14.0) without
// manifest assets, so use the stable manifests branch documented by devenv.
const DEFAULT_MANIFEST_BASE =
  "https://raw.githubusercontent.com/LC-jhony/devenv/manifests";

const NAME_PATTERN = /^[a-z0-9][a-z0-9._-]*$/i;
const MAX_OUTPUT = 4 * 1024 * 1024;

// ---------- Binarios empaquetados (resources/bin) ----------

export function binDirs(): string[] {
  // When packaged, `process.resourcesPath` is already the resources folder; in
  // desarrollo los binarios viven en el repo (resources/bin).
  return [
    path.join(process.resourcesPath, "bin"),
    path.join(app.getAppPath(), "resources", "bin"),
  ];
}

export function binPath(name: string): string {
  const exe = process.platform === "win32" ? `${name}.exe` : name;
  for (const dir of binDirs()) {
    const candidate = path.join(dir, exe);
    if (fs.existsSync(candidate)) return candidate;
  }
  return "";
}

// ---------- Platform and state ----------

export function currentPlatform(): ToolPlatform {
  if (process.platform === "darwin") return "macos-arm64";
  if (process.platform === "win32") return "windows-x64";
  return process.arch === "arm64" ? "linux-arm64" : "linux-x64";
}

function devenvDir(): string {
  const dir = path.join(app.getPath("userData"), "devenv");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function toolsDir(): string {
  const dir = path.join(app.getPath("userData"), "tools");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function statePath(): string {
  return path.join(devenvDir(), "state.json");
}

function readState(): InstalledTool[] {
  try {
    const raw = JSON.parse(fs.readFileSync(statePath(), "utf8")) as {
      tools?: InstalledTool[];
    };
    return Array.isArray(raw.tools) ? raw.tools : [];
  } catch {
    return [];
  }
}

function writeState(tools: InstalledTool[]): void {
  fs.writeFileSync(statePath(), JSON.stringify({ tools }, null, 2) + "\n");
}

function toolDir(name: string, version: string): string {
  return path.join(toolsDir(), name, version);
}

function assertName(value: string, label: string): string {
  if (typeof value !== "string" || !NAME_PATTERN.test(value)) {
    throw new Error(`invalid ${label}: ${String(value)}`);
  }
  return value;
}

// ---------- Binary execution ----------

export function runDevenv(args: string[], timeoutMs = 10 * 60_000): Promise<RunResult> {
  const bin = binPath("devenv");
  if (!bin) {
    return Promise.resolve({
      ok: false,
      stdout: "",
      stderr:
        "devenv is not packaged. Run npm run sync:devenv before packaging.",
      code: 1,
    });
  }
  return new Promise((resolve) => {
    const child = spawn(bin, args, { env: process.env, windowsHide: true });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const finish = (result: RunResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => {
      child.kill();
      finish({ ok: false, stdout, stderr: "devenv timed out", code: null });
    }, timeoutMs);

    child.stdout?.on("data", (chunk: Buffer) => {
      if (stdout.length < MAX_OUTPUT) {
        stdout += chunk.toString().slice(0, MAX_OUTPUT - stdout.length);
      }
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      if (stderr.length < MAX_OUTPUT) {
        stderr += chunk.toString().slice(0, MAX_OUTPUT - stderr.length);
      }
    });
    child.on("error", (error) =>
      finish({ ok: false, stdout, stderr: error.message, code: 1 }),
    );
    child.on("close", (code) => finish({ ok: code === 0, stdout, stderr, code }));
  });
}

export async function devenvVersion(): Promise<{
  ok: boolean;
  version: string;
  error?: string;
}> {
  const result = await runDevenv(["version"], 15_000);
  if (!result.ok) {
    return { ok: false, version: "", error: (result.stderr || result.stdout).trim() };
  }
  return { ok: true, version: result.stdout.trim() };
}

/** Install tasks handled by devenv (`devenv setup <tool>`). */
export async function devenvSetup(tool: string): Promise<RunResult> {
  return runDevenv(["setup", assertName(tool, "tool")]);
}

// ---------- Manifiestos firmados ----------

function manifestBase(): string {
  return (process.env.LAIR_MANIFEST_BASE ?? DEFAULT_MANIFEST_BASE).replace(/\/+$/, "");
}

export function normalizeChannel(channel: unknown): Channel {
  return channel === "beta" || channel === "experimental" ? channel : "stable";
}

async function fetchBytes(
  url: string,
  onProgress?: (percent: number) => void,
  timeoutMs = 30_000,
): Promise<Buffer> {
  let lastError: Error | null = null;
  // One retry covers transient network drops without tripling a long download.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, {
        redirect: "follow",
        signal: AbortSignal.timeout(timeoutMs),
        headers: { "user-agent": `Lair/${app.getVersion()}` },
      });
      if (!response.ok) {
        // HTTP errors are deterministic: retrying would not help.
        throw new Error(`${url} responded with HTTP ${response.status}`);
      }

      // Sin cuerpo en streaming (o sin callback) mantenemos el comportamiento original.
      if (!onProgress || !response.body) {
        return Buffer.from(await response.arrayBuffer());
      }

      const total = Number(response.headers.get("content-length") ?? 0);
      const reader = response.body.getReader();
      const chunks: Buffer[] = [];
      let received = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(Buffer.from(value));
          received += value.byteLength;
        }
        if (total > 0) onProgress(Math.min(99, Math.round((received / total) * 100)));
      }
      return Buffer.concat(chunks);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (lastError.message.includes("responded with HTTP")) throw lastError;
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new Error(`could not download ${url}: ${lastError?.message ?? "network error"}`);
}

/**
 * Descarga `manifest[-channel].json`, su `.sig` y `manifest.pub`, y deja que el
 * propio binario compruebe firma, canal y caducidad antes de leer nada.
 */
export async function fetchManifest(
  channel: Channel = "stable",
): Promise<{ manifest: Manifest; info: ManifestInfo }> {
  const bin = binPath("devenv");
  if (!bin) {
    throw new Error(
      "devenv is not packaged. Run npm run sync:devenv before packaging.",
    );
  }

  const dir = devenvDir();
  const name = MANIFEST_FILES[channel];
  const base = manifestBase();
  const [manifestBytes, sigBytes, pubBytes] = await Promise.all([
    fetchBytes(`${base}/${name}`),
    fetchBytes(`${base}/${name}.sig`),
    fetchBytes(`${base}/manifest.pub`),
  ]);

  const manifestPath = path.join(dir, name);
  const sigPath = `${manifestPath}.sig`;
  const pubPath = path.join(dir, "manifest.pub");
  fs.writeFileSync(manifestPath, manifestBytes);
  fs.writeFileSync(sigPath, sigBytes);
  fs.writeFileSync(pubPath, pubBytes);

  const verify = spawnSync(
    bin,
    ["release", "verify", "-pub", pubPath, "-channel", channel, manifestPath, sigPath],
    { encoding: "utf8" },
  );
  if (verify.status !== 0) {
    const detail = (verify.stderr || verify.stdout || "manifest not verified").trim();
    throw new Error(detail.slice(0, 800));
  }

  const manifest = JSON.parse(manifestBytes.toString("utf8")) as Manifest;
  return {
    manifest,
    info: {
      channel,
      generated: manifest.generated,
      expires: manifest.expires,
      platform: currentPlatform(),
      packages: Object.keys(manifest.packages ?? {}).sort(),
    },
  };
}

export async function availableVersions(channel: Channel = "stable"): Promise<{
  info: ManifestInfo;
  versions: AvailableTool[];
}> {
  const { manifest, info } = await fetchManifest(channel);
  const platform = info.platform;
  const versions: AvailableTool[] = [];

  for (const [name, byVersion] of Object.entries(manifest.packages ?? {})) {
    for (const [version, byPlatform] of Object.entries(byVersion ?? {})) {
      const entry = byPlatform?.[platform];
      if (!entry) continue;
      if (entry.yanked && Object.keys(entry.yanked).length > 0) continue;
      versions.push({
        package: name,
        version,
        build: entry.build,
        url: entry.url,
        sha256: entry.sha256,
        size: entry.size,
        published: entry.published,
        prerelease: entry.prerelease === true,
        lts: entry.lts === true,
      });
    }
  }

  versions.sort((a, b) =>
    a.package === b.package
      ? b.version.localeCompare(a.version, undefined, { numeric: true })
      : a.package.localeCompare(b.package),
  );
  return { info, versions };
}

// ---------- Installation ----------

function verifySha256(file: string, expected: string): void {
  const actual = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  if (actual !== expected.toLowerCase()) {
    throw new Error(`sha256 no coincide (esperado ${expected}, obtenido ${actual})`);
  }
}

function extract(archive: string, destination: string): string {
  fs.mkdirSync(destination, { recursive: true });
  const isZip = archive.toLowerCase().endsWith(".zip");
  const commands: Array<[string, string[]]> = isZip
    ? [
        ["unzip", ["-o", "-q", archive, "-d", destination]],
        ["tar", ["-xf", archive, "-C", destination]],
      ]
    : [["tar", ["-xzf", archive, "-C", destination]]];

  const errors: string[] = [];
  for (const [command, args] of commands) {
    const result = spawnSync(command, args, { encoding: "utf8" });
    if (!result.error && result.status === 0) return command;
    errors.push(`${command}: ${(result.stderr || result.error?.message || "").trim()}`);
  }
  throw new Error(`could not unpack the archive (${errors.join("; ")})`);
}

function findBinary(root: string, name: string): string {
  const wanted = process.platform === "win32" ? `${name}.exe` : name;
  const queue = [root];
  let fallback = "";
  while (queue.length > 0) {
    const current = queue.shift() as string;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        queue.push(full);
        continue;
      }
      if (entry.name === wanted) return full;
      if (!fallback && entry.name.startsWith(name)) fallback = full;
    }
  }
  return fallback;
}

export async function installTool(
  name: string,
  version: string,
  channel: Channel = "stable",
  onProgress?: (progress: InstallProgress) => void,
): Promise<{ ok: boolean; error?: string; tool?: InstalledTool }> {
  let tempDir = "";
  const report = (phase: InstallProgress["phase"], percent: number, detail?: string) =>
    onProgress?.({ phase, percent, detail });
  try {
    assertName(name, "package");
    assertName(version, "version");

    report("manifest", 4, "Verificando manifiesto firmado");
    const { versions } = await availableVersions(channel);
    const target = versions.find((item) => item.package === name && item.version === version);
    if (!target) {
      throw new Error(`${name} ${version} is not in the ${channel} channel for ${currentPlatform()}`);
    }

    const destination = toolDir(name, version);
    if (fs.existsSync(destination)) fs.rmSync(destination, { recursive: true, force: true });

    tempDir = fs.mkdtempSync(path.join(toolsDir(), ".download-"));
    const archive = path.join(tempDir, path.basename(new URL(target.url).pathname) || "asset");
    report("download", 8, "Downloading package");
    // Tool assets are tens of MB; a 30s cap aborts them on slower links.
    const bytes = await fetchBytes(
      target.url,
      (percent) => report("download", 8 + Math.round(percent * 0.8), "Downloading package"),
      10 * 60_000,
    );
    fs.writeFileSync(archive, bytes);
    report("verify", 90, "Comprobando sha256");
    verifySha256(archive, target.sha256);
    report("extract", 94, "Descomprimiendo");
    extract(archive, destination);

    const binary = findBinary(destination, name);
    if (!binary) throw new Error(`the archive for ${name} does not contain the expected binary`);
    if (process.platform !== "win32") fs.chmodSync(binary, 0o755);

    const tool: InstalledTool = {
      package: name,
      version,
      build: target.build,
      binary,
      installedAt: new Date().toISOString(),
    };
    writeState([
      ...readState().filter(
        (item) => !(item.package === name && item.version === version),
      ),
      tool,
    ]);
    report("done", 100, "Instalado");
    return { ok: true, tool };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

export function installedTools(): InstalledTool[] {
  const tools = readState();
  const alive = tools.filter((tool) => {
    try {
      fs.accessSync(tool.binary, fs.constants.X_OK);
      return true;
    } catch {
      return fs.existsSync(tool.binary);
    }
  });
  if (alive.length !== tools.length) writeState(alive);
  return alive.sort((a, b) => a.package.localeCompare(b.package));
}

const WATCHED_TOOLS = [
  "php",
  "node",
  "caddy",
  "composer",
  "laravel-installer",
  "mysql",
  "mariadb",
  "postgresql",
  "mongodb",
  "redis",
];

function newerVersion(a: string, b: string): boolean {
  return a.localeCompare(b, undefined, { numeric: true }) > 0;
}

/** Compares the signed catalog with installed tools. */
export async function checkToolUpdates(): Promise<{
  ok: boolean;
  updates: ToolUpdate[];
  error?: string;
}> {
  try {
    const { versions } = await availableVersions("stable");
    const installed = installedTools();
    const updates: ToolUpdate[] = [];
    for (const name of WATCHED_TOOLS) {
      const latest = versions
        .filter((item) => item.package === name)
        .sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))[0];
      if (!latest) continue;
      const current = installed
        .filter((item) => item.package === name)
        .sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))[0];
      if (!current) {
        updates.push({ package: name, current: "not installed", latest: latest.version, kind: "available" });
      } else if (newerVersion(latest.version, current.version)) {
        updates.push({ package: name, current: current.version, latest: latest.version, kind: "update" });
      }
    }
    return { ok: true, updates };
  } catch (error) {
    return {
      ok: false,
      updates: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export function uninstallTool(
  name: string,
  version: string,
): { ok: boolean; error?: string } {
  try {
    assertName(name, "package");
    assertName(version, "version");
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  fs.rmSync(toolDir(name, version), { recursive: true, force: true });
  writeState(
    readState().filter((item) => !(item.package === name && item.version === version)),
  );
  return { ok: true };
}

// ---------- php.ini per installed version ----------

const INI_BEGIN = "# >>> lair-managed";
const INI_END = "# <<< lair-managed";

function findFileNamed(root: string, fileName: string): string {
  const queue: Array<[string, number]> = [[root, 0]];
  while (queue.length > 0) {
    const [current, depth] = queue.shift() as [string, number];
    if (depth > 5) continue;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        queue.push([full, depth + 1]);
      } else if (entry.name === fileName) {
        return full;
      }
    }
  }
  return "";
}

/** Resolves php.ini for an installed version (created on save, not here). */
export function iniPath(
  name: string,
  version: string,
): { ok: boolean; path?: string; error?: string } {
  try {
    assertName(name, "package");
    assertName(version, "version");
    const dir = toolDir(name, version);
    if (!fs.existsSync(dir)) {
      return { ok: false, error: `${name} ${version} is not installed` };
    }
    const file = `${name}.ini`;
    return { ok: true, path: findFileNamed(dir, file) || path.join(dir, file) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** Reads the Lair-managed block to restore per-version UI state. */
export function readIni(
  name: string,
  version: string,
): { ok: boolean; settings?: IniSettings; error?: string } {
  const resolved = iniPath(name, version);
  if (!resolved.ok || !resolved.path) {
    return { ok: false, error: resolved.error ?? "php.ini unavailable" };
  }
  const limits: Record<string, string> = {};
  const extensions: Record<string, boolean> = {};
  if (!fs.existsSync(resolved.path)) return { ok: true, settings: { limits, extensions } };
  try {
    const lines = fs.readFileSync(resolved.path, "utf8").split(/\r?\n/);
    const start = lines.indexOf(INI_BEGIN);
    const end = start >= 0 ? lines.indexOf(INI_END, start + 1) : -1;
    if (start >= 0 && end > start) {
      for (const line of lines.slice(start + 1, end)) {
        const text = line.trim();
        const enabled = /^extension=([a-z0-9_]+)$/i.exec(text);
        if (enabled) {
          extensions[enabled[1]] = true;
          continue;
        }
        const disabled = /^;\s*extension=([a-z0-9_]+)/i.exec(text);
        if (disabled) {
          extensions[disabled[1]] = false;
          continue;
        }
        const pair = /^([a-z0-9_]+)\s*=\s*(.+)$/i.exec(text);
        if (pair) limits[pair[1]] = pair[2].trim();
      }
    }
    return { ok: true, settings: { limits, extensions } };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Escribe (o actualiza) el bloque administrado por Lair dentro del php.ini de
 * for that version. The rest of the file is preserved as-is.
 */
export function saveIni(
  name: string,
  version: string,
  settings: IniSettings = {},
): { ok: boolean; path?: string; created?: boolean; error?: string } {
  const resolved = iniPath(name, version);
  if (!resolved.ok || !resolved.path) {
    return { ok: false, error: resolved.error ?? "php.ini unavailable" };
  }
  try {
    const file = resolved.path;
    const created = !fs.existsSync(file);
    const prior = created ? "" : fs.readFileSync(file, "utf8");
    const lines = prior.split(/\r?\n/);
    const start = lines.indexOf(INI_BEGIN);
    let kept = lines;
    if (start >= 0) {
      const end = lines.indexOf(INI_END, start + 1);
      kept = end >= 0 ? [...lines.slice(0, start), ...lines.slice(end + 1)] : lines.slice(0, start);
    }

    const managed = [
      INI_BEGIN,
      `# Administrado por Lair · ${name} ${version}`,
      ...Object.entries(settings.limits ?? {}).map(([key, value]) => `${key} = ${value}`),
      ...Object.entries(settings.extensions ?? {}).map(([id, enabled]) =>
        enabled ? `extension=${id}` : `; extension=${id} (disabled)`,
      ),
      INI_END,
    ];
    const body = [...kept, ...managed]
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trimEnd();
    fs.writeFileSync(file, `${body}\n`, "utf8");
    return { ok: true, path: file, created };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
