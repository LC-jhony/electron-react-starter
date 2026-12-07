import type { Service } from "./lair";

// Services Lair can manage. `package` is the devenv catalog id, not always the
// display name (PostgreSQL is published as "postgres", for example).
export type ServiceDefinition = {
  package: string;
  label: string;
  category: Service["category"];
  port: number;
  connection: string;
  note: string;
};

export const SERVICE_CATALOG: ServiceDefinition[] = [
  {
    package: "mysql",
    label: "MySQL",
    category: "db",
    port: 3306,
    connection: "mysql -h 127.0.0.1 -P 3306 -u root",
    note: "Relational database for Laravel and WordPress",
  },
  {
    package: "mariadb",
    label: "MariaDB",
    category: "db",
    port: 3307,
    connection: "mysql -h 127.0.0.1 -P 3307 -u root",
    note: "MySQL-compatible relational database",
  },
  {
    package: "postgres",
    label: "PostgreSQL",
    category: "db",
    port: 5432,
    connection: "postgres://postgres@127.0.0.1:5432",
    note: "Relational database with extensions support",
  },
  {
    package: "mongodb",
    label: "MongoDB",
    category: "db",
    port: 27017,
    connection: "mongodb://127.0.0.1:27017",
    note: "Document database",
  },
  {
    package: "redis",
    label: "Redis",
    category: "cache",
    port: 6379,
    connection: "redis://127.0.0.1:6379",
    note: "Cache and queue backend",
  },
  {
    package: "valkey",
    label: "Valkey",
    category: "cache",
    port: 6380,
    connection: "redis://127.0.0.1:6380",
    note: "Redis-compatible cache and queue backend",
  },
  {
    package: "meilisearch",
    label: "Meilisearch",
    category: "search",
    port: 7700,
    connection: "http://127.0.0.1:7700",
    note: "Fast full-text search engine",
  },
  {
    package: "typesense",
    label: "Typesense",
    category: "search",
    port: 8108,
    connection: "http://127.0.0.1:8108",
    note: "Typo-tolerant search engine",
  },
  {
    package: "rustfs",
    label: "RustFS",
    category: "storage",
    port: 9000,
    connection: "http://127.0.0.1:9000",
    note: "S3-compatible object storage",
  },
  {
    package: "caddy",
    label: "Caddy",
    category: "web",
    port: 80,
    connection: "http://127.0.0.1:80",
    note: "Local web server and TLS for .test hosts",
  },
];

export function serviceDefinition(typeOrPackage: string): ServiceDefinition | undefined {
  const needle = typeOrPackage.toLowerCase();
  return SERVICE_CATALOG.find(
    (item) => item.package === needle || item.label.toLowerCase() === needle,
  );
}

/** Turns the signed-catalog tool state into the service rows the UI can render. */
export function installedServices(tools: LairInstalledTool[]): Service[] {
  const byPackage = new Map<string, LairInstalledTool>();
  for (const tool of tools) {
    const current = byPackage.get(tool.package);
    if (!current || tool.version.localeCompare(current.version, undefined, { numeric: true }) > 0) {
      byPackage.set(tool.package, tool);
    }
  }

  const result: Service[] = [];
  for (const [packageName, tool] of byPackage) {
    const definition = serviceDefinition(packageName);
    if (!definition) continue;
    result.push({
      id: definition.package,
      type: definition.label,
      version: tool.version,
      category: definition.category,
      port: definition.port,
      status: "stopped",
      startedAt: 0,
      stats: [
        { label: "Build", value: String(tool.build) },
        { label: "Installed", value: tool.installedAt.slice(0, 10) },
      ],
      connection: definition.connection,
    });
  }
  return result;
}

// Versions declared by devenv's versions.json. This is a read-only fallback:
// it lets the UI show what devenv supports when the signed catalog is offline,
// but these entries have no published artifacts or signature, so installs stay
// disabled until a signed manifest is available.
function declared(packageName: string, version: string): LairToolVersion {
  return {
    package: packageName,
    version,
    build: 0,
    url: "",
    sha256: "",
    size: 0,
    published: "",
    prerelease: false,
    lts: false,
    catalogOnly: true,
  };
}

export const DECLARED_TOOL_VERSIONS: LairToolVersion[] = [
  ...["8.4", "8.3"].map((version) => declared("php", version)),
  ...["26", "24", "22"].map((version) => declared("node", version)),
  ...["2"].map((version) => declared("composer", version)),
  ...["2"].map((version) => declared("caddy", version)),
];

/** Services installed by the Go CLI (`lair services install <id>`). */
export function installedServicesFromLairStatus(raw: string): Service[] {
  const data = JSON.parse(raw) as {
    services?: Record<
      string,
      {
        installed?: unknown[];
        active?: string;
        port?: number;
        running?: boolean;
      }
    >;
  };
  const result: Service[] = [];
  for (const [id, info] of Object.entries(data.services ?? {})) {
    const installed = (info.installed ?? []).map((value) => String(value));
    if (installed.length === 0) continue;
    const definition = serviceDefinition(id);
    if (!definition) continue;
    const version =
      info.active && installed.includes(info.active)
        ? info.active
        : installed[installed.length - 1];
    result.push({
      id: definition.package,
      type: definition.label,
      version,
      category: definition.category,
      port: info.port || definition.port,
      status: info.running ? "running" : "stopped",
      startedAt: 0,
      stats: [{ label: "Versions", value: installed.join(", ") }],
      connection: definition.connection,
    });
  }
  return result;
}

/**
 * Adds declared versions that the signed catalog does not publish yet.
 * A declared line is considered covered when the catalog has that exact
 * version or a patch release in the same line (e.g. "24" vs "24.23.0").
 */
export function withDeclaredVersions(
  signed: LairToolVersion[],
  packageName: string,
): LairToolVersion[] {
  const result = [...signed];
  for (const item of DECLARED_TOOL_VERSIONS) {
    if (item.package !== packageName) continue;
    const covered = result.some(
      (version) => version.version === item.version || version.version.startsWith(`${item.version}.`),
    );
    if (!covered) result.push(item);
  }
  return result;
}
