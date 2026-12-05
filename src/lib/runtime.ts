// Lair local backend: runtime events, captured SMTP inbox and backups.
// Everything is stored under userData; no data leaves the machine.
import { app } from "electron";
import { spawnSync } from "child_process";
import net from "net";
import fs from "fs";
import path from "path";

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

function runtimeDir(): string {
  const dir = path.join(app.getPath("userData"), "runtime");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function mailDir(): string {
  const dir = path.join(app.getPath("userData"), "mail");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function backupDir(): string {
  const dir = path.join(app.getPath("userData"), "backups");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export type LairSettings = {
  installerDone?: boolean;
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

function settingsFile(): string {
  return path.join(app.getPath("userData"), "lair", "settings.json");
}

export function readSettings(): LairSettings {
  return readJson<LairSettings>(settingsFile(), {});
}

export function writeSettings(patch: Partial<LairSettings>): LairSettings {
  const next = { ...readSettings(), ...patch };
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
  writeJson(settingsFile(), next);
  return next;
}

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function writeJson(file: string, value: unknown): void {
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
}

export function expandHome(p: string): string {
  if (p === "~") return app.getPath("home");
  if (p.startsWith("~/")) return path.join(app.getPath("home"), p.slice(2));
  return p;
}

// ---------- Eventos de runtime ----------

const EVENTS_FILE = () => path.join(runtimeDir(), "events.json");
const MAX_EVENTS = 600;

export function pushEvent(event: Omit<RuntimeEvent, "id" | "time">): RuntimeEvent {
  const full: RuntimeEvent = {
    ...event,
    id: `e${Date.now()}${Math.floor(Math.random() * 1000)}`,
    time: new Date().toTimeString().slice(0, 8),
  };
  const events = listEvents();
  writeJson(EVENTS_FILE(), [full, ...events].slice(0, MAX_EVENTS));
  return full;
}

export function listEvents(kind?: RuntimeKind): RuntimeEvent[] {
  const events = readJson<RuntimeEvent[]>(EVENTS_FILE(), []);
  return kind ? events.filter((event) => event.kind === kind) : events;
}

export function clearEvents(kind?: RuntimeKind): void {
  if (!kind) {
    writeJson(EVENTS_FILE(), []);
    return;
  }
  writeJson(EVENTS_FILE(), listEvents().filter((event) => event.kind !== kind));
}

// ---------- Local SMTP inbox ----------

let mailServer: net.Server | null = null;
let mailError = "";

function header(raw: string, name: string): string {
  const match = new RegExp(`^${name}:\\s*(.+)$`, "im").exec(raw);
  return match ? match[1].trim() : "";
}

function parseMail(file: string, raw: string): CapturedMail {
  const split = raw.indexOf("\r\n\r\n");
  const headers = split >= 0 ? raw.slice(0, split) : raw;
  const body = split >= 0 ? raw.slice(split + 4) : "";
  const attachments = [...headers.matchAll(/filename="?([^";\r\n]+)"?/gi)].map(
    (match) => match[1],
  );
  const rawDate = header(headers, "Date");
  const date = rawDate ? new Date(rawDate).toISOString().slice(0, 16).replace("T", " ") : "";
  return {
    id: path.basename(file, ".eml"),
    from: header(headers, "From"),
    to: header(headers, "To"),
    subject: header(headers, "Subject") || "(no subject)",
    date,
    attachments,
    body: body.slice(0, 20_000),
    raw: raw.slice(0, 100_000),
  };
}

export function listMail(): CapturedMail[] {
  return fs
    .readdirSync(mailDir())
    .filter((name) => name.endsWith(".eml"))
    .sort()
    .reverse()
    .map((name) => {
      const file = path.join(mailDir(), name);
      return parseMail(file, fs.readFileSync(file, "utf8"));
    });
}

export function deleteMail(id: string): void {
  if (!/^[a-z0-9-]+$/i.test(id)) return;
  fs.rmSync(path.join(mailDir(), `${id}.eml`), { force: true });
}

export function clearMail(): void {
  for (const name of fs.readdirSync(mailDir())) {
    if (name.endsWith(".eml")) fs.rmSync(path.join(mailDir(), name), { force: true });
  }
}

export function mailStatus(): { running: boolean; port: number; error?: string } {
  // Matches the Go CLI's DefaultMailPort (internal/config/config.go).
  return { running: mailServer !== null, port: 2525, error: mailError || undefined };
}

export function startMailServer(): void {
  if (mailServer) return;
  mailError = "";
  const server = net.createServer((socket) => {
    let buffer = "";
    let from = "";
    let recipients: string[] = [];
    let dataMode = false;
    let raw = "";
    socket.setEncoding("latin1");
    socket.write("220 Lair local SMTP ready\r\n");
    socket.on("data", (chunk: string) => {
      buffer += chunk;
      if (dataMode) {
        const end = buffer.indexOf("\r\n.\r\n");
        if (end >= 0) {
          raw += buffer.slice(0, end);
          buffer = buffer.slice(end + 5);
          dataMode = false;
          try {
            const id = `m${Date.now()}${Math.floor(Math.random() * 1000)}`;
            const file = path.join(mailDir(), `${id}.eml`);
            fs.writeFileSync(file, raw);
            const parsed = parseMail(file, raw);
            pushEvent({
              kind: "log",
              source: "smtp",
              summary: `SMTP: ${parsed.subject}`,
              detail: `${parsed.from} → ${parsed.to}`,
              level: "info",
            });
          } catch (error) {
            mailError = error instanceof Error ? error.message : String(error);
          }
          raw = "";
          socket.write("250 2.0.0 OK\r\n");
        } else {
          raw += buffer;
          buffer = "";
        }
        return;
      }
      for (;;) {
        const lineEnd = buffer.indexOf("\r\n");
        if (lineEnd < 0) break;
        const line = buffer.slice(0, lineEnd);
        buffer = buffer.slice(lineEnd + 2);
        if (/^(EHLO|HELO)\b/i.test(line)) {
          socket.write("250-localhost\r\n250 SIZE 10485760\r\n");
        } else if (/^MAIL FROM:/i.test(line)) {
          from = line.slice(line.indexOf(":") + 1).trim();
          socket.write("250 2.1.0 OK\r\n");
        } else if (/^RCPT TO:/i.test(line)) {
          recipients.push(line.slice(line.indexOf(":") + 1).trim());
          socket.write("250 2.1.5 OK\r\n");
        } else if (/^DATA\b/i.test(line)) {
          dataMode = true;
          raw = "";
          socket.write("354 End data with <CR><LF>.<CR><LF>\r\n");
        } else if (/^RSET\b/i.test(line)) {
          from = "";
          recipients = [];
          socket.write("250 2.0.0 OK\r\n");
        } else if (/^QUIT\b/i.test(line)) {
          socket.write("221 2.0.0 Bye\r\n");
          socket.end();
        } else {
          socket.write("250 2.0.0 OK\r\n");
        }
      }
    });
    socket.on("error", () => socket.destroy());
  });
  server.on("error", (error) => {
    mailError = error.message;
    mailServer = null;
  });
  server.listen(2525, "127.0.0.1", () => {
    mailServer = server;
  });
}

export function stopMailServer(): void {
  if (mailServer) {
    mailServer.close();
    mailServer = null;
  }
}

// ---------- Backups ----------

export function loadBackupSettings(): BackupSettings {
  return readJson<BackupSettings>(path.join(backupDir(), "settings.json"), {
    auto: false,
    retention: 14,
    schedule: "daily",
  });
}

export function saveBackupSettings(settings: BackupSettings): BackupSettings {
  writeJson(path.join(backupDir(), "settings.json"), settings);
  return settings;
}

export function listBackups(): BackupFile[] {
  return fs
    .readdirSync(backupDir())
    .filter((name) => name.endsWith(".tar.gz"))
    .map((name) => {
      const file = path.join(backupDir(), name);
      const stat = fs.statSync(file);
      const match = /^(.+?)-(full|db)-(\d+)\.tar\.gz$/.exec(name);
      const type: "full" | "db" = match && match[2] === "db" ? "db" : "full";
      return {
        id: name,
        site: match ? match[1] : name.replace(/\.tar\.gz$/, ""),
        type,
        size: `${Math.max(1, Math.round(stat.size / 1024 / 1024))} MB`,
        createdAt: stat.mtimeMs,
        auto: false,
      };
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function createBackup(
  source: string,
  label: string,
  type: "full" | "db",
): { ok: boolean; error?: string; backup?: BackupFile } {
  try {
    const target = expandHome(source);
    if (!fs.existsSync(target)) return { ok: false, error: `La ruta ${source} no existe` };
    const safe = label.replace(/[^a-z0-9-]/gi, "-").slice(0, 40) || "backup";
    const name = `${safe}-${type}-${Date.now()}.tar.gz`;
    const file = path.join(backupDir(), name);
    const result = spawnSync("tar", ["-czf", file, "-C", path.dirname(target), path.basename(target)], {
      encoding: "utf8",
    });
    if (result.status !== 0) {
      return { ok: false, error: (result.stderr || "tar failed").trim().slice(0, 500) };
    }
    pushEvent({
      kind: "log",
      source: "backups",
      summary: `Backup created: ${safe}`,
      detail: target,
      level: "info",
    });
    return { ok: true, backup: listBackups().find((item) => item.id === name) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export function backupPath(id: string): string {
  return path.join(backupDir(), path.basename(id));
}

export function deleteBackup(id: string): void {
  fs.rmSync(backupPath(id), { force: true });
}

export function restoreBackup(
  id: string,
  target: string,
): { ok: boolean; error?: string } {
  try {
    const file = backupPath(id);
    if (!fs.existsSync(file)) return { ok: false, error: "Backup no encontrado" };
    const dir = expandHome(target);
    fs.mkdirSync(dir, { recursive: true });
    const result = spawnSync("tar", ["-xzf", file, "-C", dir], { encoding: "utf8" });
    return result.status === 0
      ? { ok: true }
      : { ok: false, error: (result.stderr || "tar failed").trim().slice(0, 500) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
