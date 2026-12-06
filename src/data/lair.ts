export type NavPage =
  | "general"
  | "sites"
  | "php"
  | "node"
  | "services"
  | "databases"
  | "certificates"
  | "terminal"
  | "backups"
  | "expose"
  | "dumps"
  | "mail"
  | "logs";

export type Tone = "ok" | "warn" | "bad" | "info" | "pro" | "coral" | "mute";

export type SiteEnvRow = { key: string; value: string };

export type Workspace = {
  id: string;
  branch: string;
  database: string;
  active: boolean;
};

export type Site = {
  id: string;
  name: string;
  path: string;
  framework: string;
  php: string;
  node: string;
  https: boolean;
  xdebug: boolean;
  mail: boolean;
  branch: string;
  requests: number;
  addedAt: number;
  env: SiteEnvRow[];
  workspaces: Workspace[];
};

export type ServiceStatus = "running" | "stopped";

export type Service = {
  id: string;
  type: string;
  version: string;
  category: "db" | "cache" | "search" | "storage" | "web";
  port: number;
  status: ServiceStatus;
  startedAt: number;
  stats: { label: string; value: string }[];
  connection: string;
};

export type LogLevel = "debug" | "info" | "warning" | "error";

export type LogEntry = {
  id: string;
  level: LogLevel;
  project: string;
  time: string;
  message: string;
  trace?: string;
};

export type PhpVersion = { version: string; released: string; note: string };

export type PdoRow = Record<string, string | number>;

export const sites: Site[] = [
  {
    id: "s1",
    name: "municipalidad",
    path: "~/Lair/municipalidad",
    framework: "Laravel 12",
    php: "8.4.14",
    node: "22.21.1",
    https: true,
    xdebug: false,
    mail: true,
    branch: "main",
    requests: 1284,
    addedAt: Date.now() - 86_400_000 * 40,
    env: [
      { key: "APP_NAME", value: "Municipalidad" },
      { key: "APP_ENV", value: "local" },
      { key: "APP_DEBUG", value: "true" },
      { key: "DB_CONNECTION", value: "mysql" },
      { key: "DB_DATABASE", value: "municipalidad" },
      { key: "CACHE_STORE", value: "redis" },
      { key: "QUEUE_CONNECTION", value: "redis" },
      { key: "MAIL_MAILER", value: "smtp" },
      { key: "MAIL_HOST", value: "127.0.0.1" },
      { key: "MAIL_PORT", value: "2525" },
      { key: "MAIL_USERNAME", value: "lair" },
      { key: "MAIL_PASSWORD", value: "null" },
      { key: "MAIL_SCHEME", value: "null" },
    ],
    workspaces: [
      { id: "w1", branch: "main", database: "municipalidad", active: true },
      {
        id: "w2",
        branch: "feature/derivaciones",
        database: "municipalidad_deriv",
        active: false,
      },
      {
        id: "w3",
        branch: "hotfix/firma-digital",
        database: "municipalidad_hotfix",
        active: false,
      },
    ],
  },
  {
    id: "s2",
    name: "bus-tickets",
    path: "~/Lair/bus-tickets",
    framework: "Laravel 11",
    php: "8.3.27",
    node: "20.19.5",
    https: true,
    xdebug: true,
    mail: true,
    branch: "develop",
    requests: 862,
    addedAt: Date.now() - 86_400_000 * 22,
    env: [
      { key: "APP_NAME", value: "BusTickets" },
      { key: "APP_ENV", value: "local" },
      { key: "DB_DATABASE", value: "bus_tickets" },
      { key: "CACHE_STORE", value: "redis" },
    ],
    workspaces: [
      { id: "w4", branch: "main", database: "bus_tickets", active: false },
      { id: "w5", branch: "develop", database: "bus_tickets_dev", active: true },
    ],
  },
  {
    id: "s3",
    name: "wordpress-blog",
    path: "~/Projects/clientes/blog",
    framework: "WordPress 6.7",
    php: "8.2.29",
    node: "22.21.1",
    https: false,
    xdebug: false,
    mail: false,
    branch: "main",
    requests: 96,
    addedAt: Date.now() - 86_400_000 * 12,
    env: [
      { key: "DB_NAME", value: "wp_blog" },
      { key: "DB_USER", value: "root" },
      { key: "WP_DEBUG", value: "true" },
    ],
    workspaces: [{ id: "w6", branch: "main", database: "wp_blog", active: true }],
  },
  {
    id: "s4",
    name: "api-gateway",
    path: "~/Lair/api-gateway",
    framework: "Laravel 12",
    php: "8.5.0",
    node: "24.11.0",
    https: true,
    xdebug: false,
    mail: true,
    branch: "main",
    requests: 2431,
    addedAt: Date.now() - 86_400_000 * 8,
    env: [
      { key: "APP_NAME", value: "Gateway" },
      { key: "APP_ENV", value: "local" },
      { key: "DB_CONNECTION", value: "pgsql" },
      { key: "DB_DATABASE", value: "gateway" },
      { key: "RATE_LIMIT", value: "60" },
    ],
    workspaces: [
      { id: "w7", branch: "main", database: "gateway", active: true },
    ],
  },
  {
    id: "s5",
    name: "portafolio",
    path: "~/Lair/portafolio",
    framework: "Statamic 5",
    php: "8.3.27",
    node: "22.21.1",
    https: false,
    xdebug: false,
    mail: false,
    branch: "main",
    requests: 31,
    addedAt: Date.now() - 86_400_000 * 3,
    env: [
      { key: "APP_NAME", value: "Portafolio" },
      { key: "APP_ENV", value: "local" },
      { key: "STATAMIC_LICENSE_KEY", value: "" },
    ],
    workspaces: [
      { id: "w8", branch: "main", database: "portafolio", active: true },
    ],
  },
];

export const services: Service[] = [
  {
    id: "mysql8",
    type: "MySQL",
    version: "8.4 LTS",
    category: "db",
    port: 3306,
    status: "running",
    startedAt: Date.now() - 8_040_000,
    stats: [
      { label: "Databases", value: "4" },
      { label: "Size", value: "262 MB" },
      { label: "Connections", value: "7" },
    ],
    connection: "mysql -h 127.0.0.1 -P 3306 -u root",
  },
  {
    id: "maria",
    type: "MariaDB",
    version: "11.4.4",
    category: "db",
    port: 3307,
    status: "running",
    startedAt: Date.now() - 3_600_000,
    stats: [
      { label: "Databases", value: "2" },
      { label: "Size", value: "84 MB" },
      { label: "Connections", value: "2" },
    ],
    connection: "mysql -h 127.0.0.1 -P 3307 -u root",
  },
  {
    id: "pg17",
    type: "PostgreSQL",
    version: "17.2",
    category: "db",
    port: 5432,
    status: "stopped",
    startedAt: 0,
    stats: [
      { label: "Databases", value: "0" },
      { label: "Size", value: "0 MB" },
      { label: "Connections", value: "0" },
    ],
    connection: "postgres://postgres@127.0.0.1:5432",
  },
  {
    id: "mongo",
    type: "MongoDB",
    version: "8.0.4",
    category: "db",
    port: 27017,
    status: "stopped",
    startedAt: 0,
    stats: [
      { label: "Databases", value: "0" },
      { label: "Size", value: "0 MB" },
      { label: "Collections", value: "0" },
    ],
    connection: "mongodb://127.0.0.1:27017",
  },
  {
    id: "redis",
    type: "Redis",
    version: "7.4.1",
    category: "cache",
    port: 6379,
    status: "running",
    startedAt: Date.now() - 12_000_000,
    stats: [
      { label: "Keys", value: "1,247" },
      { label: "Memory", value: "12 MB" },
      { label: "Hit rate", value: "98.2%" },
    ],
    connection: "redis://127.0.0.1:6379",
  },
  {
    id: "meili",
    type: "Meilisearch",
    version: "1.12.0",
    category: "search",
    port: 7700,
    status: "running",
    startedAt: Date.now() - 5_400_000,
    stats: [
      { label: "Indexes", value: "3" },
      { label: "Documents", value: "45.9k" },
      { label: "Size", value: "118 MB" },
    ],
    connection: "http://127.0.0.1:7700",
  },
  {
    id: "minio",
    type: "MinIO",
    version: "2026.10.18",
    category: "storage",
    port: 9000,
    status: "stopped",
    startedAt: 0,
    stats: [
      { label: "Buckets", value: "0" },
      { label: "Objects", value: "0" },
      { label: "Size", value: "0 MB" },
    ],
    connection: "http://127.0.0.1:9000",
  },
  {
    id: "caddy",
    type: "Caddy",
    version: "2.11.9",
    category: "cache",
    port: 80,
    status: "running",
    startedAt: Date.now() - 2_400_000,
    stats: [
      { label: "Sites", value: "5" },
      { label: "Requests", value: "4.2k" },
      { label: "Certificates", value: "4" },
    ],
    connection: "http://127.0.0.1:80",
  },
];

export const logs: LogEntry[] = [
  {
    id: "l1",
    level: "info",
    project: "municipalidad",
    time: "10:42:18",
    message: "User authenticated successfully (id=42)",
  },
  {
    id: "l2",
    level: "debug",
    project: "municipalidad",
    time: "10:42:17",
    message: "Query executed in 8ms: select * from document_movements",
  },
  {
    id: "l3",
    level: "warning",
    project: "municipalidad",
    time: "10:42:15",
    message: "Deprecated method called: DocumentController@legacyMove",
  },
  {
    id: "l4",
    level: "info",
    project: "bus-tickets",
    time: "10:42:10",
    message: "Ticket #4521 created by user 17",
  },
  {
    id: "l5",
    level: "error",
    project: "bus-tickets",
    time: "10:41:58",
    message: "SQLSTATE[23000]: Integrity constraint violation",
    trace:
      "PDOException: SQLSTATE[23000]\n  at app/Services/TicketService.php:88\n  at app/Http/Controllers/TicketController.php:41",
  },
  {
    id: "l6",
    level: "info",
    project: "municipalidad",
    time: "10:41:42",
    message: "Cache cleared: municipalidad.settings",
  },
  {
    id: "l7",
    level: "debug",
    project: "api-gateway",
    time: "10:41:30",
    message: "Scheduled task executed: PruneStaleTokens (0.4s)",
  },
  {
    id: "l8",
    level: "warning",
    project: "api-gateway",
    time: "10:41:22",
    message: "Rate limit approaching for IP 192.168.1.45 (58/60)",
  },
  {
    id: "l9",
    level: "info",
    project: "municipalidad",
    time: "10:41:15",
    message: "Queue job processed: SendWelcomeEmail (3.2s)",
  },
  {
    id: "l10",
    level: "error",
    project: "api-gateway",
    time: "10:40:58",
    message: "Connection refused: Redis at 127.0.0.1:6379",
    trace:
      "RedisException: Connection refused\n  at app/Cache/RedisStore.php:112",
  },
];

export const phpVersions: PhpVersion[] = [
  { version: "8.5.0", released: "Nov 2025", note: "Latest stable" },
  { version: "8.4.14", released: "Oct 2026", note: "Active support" },
  { version: "8.3.27", released: "Oct 2026", note: "Security fixes" },
  { version: "8.2.29", released: "Jul 2026", note: "Security fixes" },
];

export const nodeVersions = [
  { version: "24.11.0", note: "Current LTS", lts: true },
  { version: "22.21.1", note: "Active LTS", lts: true },
  { version: "20.19.5", note: "Maintenance", lts: true },
];

export const parkedPaths = [
  { id: "p1", path: "~/Lair", sites: 5 },
  { id: "p2", path: "~/Projects/clientes", sites: 3 },
  { id: "p3", path: "~/Work/muni", sites: 2 },
];

export const queryResult: { columns: string[]; rows: PdoRow[] } = {
  columns: ["id", "numero", "status", "area", "created_at"],
  rows: [
    {
      id: 1,
      numero: "DOC-2026-1247",
      status: "pending",
      area: "Mesa de Partes",
      created_at: "2026-11-28 10:42",
    },
    {
      id: 2,
      numero: "DOC-2026-1248",
      status: "derived",
      area: "Gerencia Municipal",
      created_at: "2026-11-29 09:12",
    },
    {
      id: 3,
      numero: "DOC-2026-1249",
      status: "derived",
      area: "Treasury",
      created_at: "2026-11-30 08:04",
    },
  ],
};

export const PAGE_META: Record<NavPage, { label: string; shortcut?: string }> = {
  general: { label: "General", shortcut: "⌥1" },
  sites: { label: "Sites", shortcut: "⌥2" },
  php: { label: "PHP", shortcut: "⌥3" },
  node: { label: "Node", shortcut: "⌥4" },
  services: { label: "Services", shortcut: "⌥5" },
  databases: { label: "Databases", shortcut: "⌥6" },
  certificates: { label: "Certificates", shortcut: "⌥7" },
  terminal: { label: "Terminal", shortcut: "⌥8" },
  backups: { label: "Backups", shortcut: "⌥9" },
  expose: { label: "Expose" },
  dumps: { label: "Dumps" },
  mail: { label: "Mail" },
  logs: { label: "Logs" },
};

export const NAV_GROUPS: { label: string; items: NavPage[] }[] = [
  {
    label: "Configuration",
    items: [
      "general",
      "sites",
      "php",
      "node",
      "services",
      "databases",
      "certificates",
    ],
  },
  { label: "Tools", items: ["terminal", "backups"] },
  { label: "Share", items: ["expose"] },
  { label: "Debug", items: ["dumps", "mail", "logs"] },
];

export type DbColumn = { name: string; type: string; pk?: boolean; fk?: boolean };
export type DbTable = { name: string; x: number; y: number; columns: DbColumn[] };
export type DbRelation = { from: string; to: string };
export type DbSchema = { tables: DbTable[]; relations: DbRelation[] };
export type DbDatabase = { name: string; size: string; tables: number; created: string };
export type DbConnection = {
  id: string;
  service: string;
  name: string;
  host: string;
  port: number;
  user: string;
  databases: DbDatabase[];
};

export const dbConnections: DbConnection[] = [
  {
    id: "c1",
    service: "mysql8",
    name: "MySQL 8.4",
    host: "127.0.0.1",
    port: 3306,
    user: "root",
    databases: [
      { name: "municipalidad", size: "142 MB", tables: 24, created: "2025-08-12" },
      { name: "bus_tickets", size: "68 MB", tables: 18, created: "2025-11-02" },
      {
        name: "municipalidad_deriv",
        size: "42 MB",
        tables: 24,
        created: "2026-02-18",
      },
      {
        name: "municipalidad_hotfix",
        size: "38 MB",
        tables: 24,
        created: "2026-05-04",
      },
      { name: "gateway", size: "12 MB", tables: 6, created: "2026-10-20" },
      { name: "wp_blog", size: "8 MB", tables: 12, created: "2025-12-14" },
    ],
  },
  {
    id: "c2",
    service: "maria",
    name: "MariaDB 11.4",
    host: "127.0.0.1",
    port: 3307,
    user: "root",
    databases: [
      { name: "portafolio", size: "24 MB", tables: 9, created: "2026-09-01" },
    ],
  },
];

export const dbSchemas: Record<string, DbSchema> = {
  municipalidad: {
    tables: [
      {
        name: "documents",
        x: 40,
        y: 40,
        columns: [
          { name: "id", type: "bigint", pk: true },
          { name: "tipo", type: "varchar" },
          { name: "numero", type: "varchar" },
          { name: "area_id", type: "bigint", fk: true },
          { name: "status", type: "varchar" },
          { name: "created_at", type: "timestamp" },
        ],
      },
      {
        name: "document_movements",
        x: 400,
        y: 40,
        columns: [
          { name: "id", type: "bigint", pk: true },
          { name: "document_id", type: "bigint", fk: true },
          { name: "area_id", type: "bigint", fk: true },
          { name: "status", type: "varchar" },
          { name: "created_at", type: "timestamp" },
        ],
      },
      {
        name: "areas",
        x: 40,
        y: 330,
        columns: [
          { name: "id", type: "bigint", pk: true },
          { name: "name", type: "varchar" },
          { name: "parent_id", type: "bigint", fk: true },
        ],
      },
      {
        name: "users",
        x: 400,
        y: 330,
        columns: [
          { name: "id", type: "bigint", pk: true },
          { name: "name", type: "varchar" },
          { name: "email", type: "varchar" },
          { name: "created_at", type: "timestamp" },
        ],
      },
    ],
    relations: [
      { from: "document_movements", to: "documents" },
      { from: "documents", to: "areas" },
      { from: "document_movements", to: "areas" },
    ],
  },
  bus_tickets: {
    tables: [
      {
        name: "tickets",
        x: 40,
        y: 40,
        columns: [
          { name: "id", type: "bigint", pk: true },
          { name: "route_id", type: "bigint", fk: true },
          { name: "user_id", type: "bigint", fk: true },
          { name: "seat", type: "varchar" },
          { name: "created_at", type: "timestamp" },
        ],
      },
      {
        name: "routes",
        x: 400,
        y: 40,
        columns: [
          { name: "id", type: "bigint", pk: true },
          { name: "origin", type: "varchar" },
          { name: "destination", type: "varchar" },
          { name: "departs_at", type: "timestamp" },
        ],
      },
      {
        name: "users",
        x: 220,
        y: 330,
        columns: [
          { name: "id", type: "bigint", pk: true },
          { name: "name", type: "varchar" },
          { name: "email", type: "varchar" },
        ],
      },
    ],
    relations: [
      { from: "tickets", to: "routes" },
      { from: "tickets", to: "users" },
    ],
  },
};

export const DEFAULT_QUERY = `SELECT d.id, d.numero, d.status, a.name AS area
FROM documents d
JOIN areas a ON a.id = d.area_id
WHERE d.status = 'pending'
ORDER BY d.created_at DESC
LIMIT 20;`;

export type QueryResult = { info: string; columns: string[]; rows: PdoRow[] };

export const dbQueryResult: QueryResult = {
  info: "3 rows · 8ms · municipalidad",
  columns: ["id", "numero", "status", "area", "created_at"],
  rows: [
    {
      id: 1,
      numero: "DOC-2026-1247",
      status: "pending",
      area: "Mesa de Partes",
      created_at: "2026-11-28 10:42",
    },
    {
      id: 2,
      numero: "DOC-2026-1248",
      status: "derived",
      area: "Gerencia Municipal",
      created_at: "2026-11-29 09:12",
    },
    {
      id: 3,
      numero: "DOC-2026-1249",
      status: "derived",
      area: "Treasury",
      created_at: "2026-11-30 08:04",
    },
  ],
};

export type Certificate = {
  id: string;
  domain: string;
  issuer: string;
  expires: string;
  status: "trusted" | "untrusted";
  auto: boolean;
};

export const certificates: Certificate[] = [
  {
    id: "cert1",
    domain: "municipalidad.test",
    issuer: "Lair Local CA",
    expires: "2027-05-30",
    status: "trusted",
    auto: true,
  },
  {
    id: "cert2",
    domain: "bus-tickets.test",
    issuer: "Lair Local CA",
    expires: "2027-05-30",
    status: "trusted",
    auto: true,
  },
  {
    id: "cert3",
    domain: "api-gateway.test",
    issuer: "Lair Local CA",
    expires: "2027-05-30",
    status: "trusted",
    auto: true,
  },
  {
    id: "cert4",
    domain: "portafolio.test",
    issuer: "Lair Local CA",
    expires: "2027-05-30",
    status: "untrusted",
    auto: false,
  },
];

export const certificateAuthority = {
  trusted: true,
  name: "Lair Local CA",
  expires: "2031-11-30",
  fingerprint: "A4:F2:8E:...:9C:1E",
};

export type TerminalEntry = {
  id: string;
  cmd: string;
  out: string;
  site: string;
  time: string;
};

export const terminalHistory: TerminalEntry[] = [
  {
    id: "t1",
    cmd: "php artisan migrate",
    out: "Migrating: 2026_11_20_000001_create_documents_table\nMigrated:  2026_11_20_000001_create_documents_table (42ms)\n\nDone. 1 migration, 42ms",
    site: "municipalidad",
    time: "10:42:18",
  },
  {
    id: "t2",
    cmd: "git status",
    out: "On branch main\nYour branch is up to date with 'origin/main'.\n\nnothing to commit, working tree clean",
    site: "municipalidad",
    time: "10:38:02",
  },
];

export const terminalPresets = [
  "php artisan migrate",
  "php artisan tinker",
  "composer install",
  "npm run dev",
  "git status",
  "php artisan test",
];

export type Backup = {
  id: string;
  site: string;
  type: "full" | "db";
  size: string;
  createdAt: number;
  auto: boolean;
};

export const backups: Backup[] = [
  { id: "b1", site: "municipalidad", type: "full", size: "312 MB", createdAt: Date.now() - 3_600_000 * 4, auto: true },
  { id: "b2", site: "municipalidad", type: "db", size: "142 MB", createdAt: Date.now() - 86_400_000, auto: true },
  { id: "b3", site: "bus-tickets", type: "full", size: "184 MB", createdAt: Date.now() - 86_400_000 * 2, auto: true },
  { id: "b4", site: "api-gateway", type: "db", size: "12 MB", createdAt: Date.now() - 86_400_000 * 3, auto: true },
];

export const backupSettings = {
  auto: true,
  retention: 14,
  schedule: "daily" as "hourly" | "daily" | "weekly",
};

export type Tunnel = {
  id: string;
  site: string;
  sub: string;
  url: string;
  requests: number;
  password: boolean;
  status: "active" | "paused";
};

export const exposeAccount = {
  connected: true,
  email: "dev@lair.local",
  region: "eu-central" as keyof typeof REGIONS,
  tunnels: [
    {
      id: "t1",
      site: "municipalidad",
      sub: "muni-demo",
      url: "https://muni-demo.sharedwithexpose.com",
      requests: 342,
      password: true,
      status: "active" as const,
    },
    {
      id: "t2",
      site: "api-gateway",
      sub: "api-gw",
      url: "https://api-gw.sharedwithexpose.com",
      requests: 89,
      password: false,
      status: "active" as const,
    },
  ],
};

export const REGIONS = {
  "eu-central": "EU · Frankfurt",
  "us-east": "US · Virginia",
  "sa-east": "SA · São Paulo",
  "ap-south": "AP · Singapore",
};

export const tunnelDefaults = {
  logging: true,
  password: true,
  subdomains: true,
};

export type DumpKind = "http" | "sql" | "dump";

export type Dump = {
  id: string;
  type: DumpKind;
  project: string;
  time: string;
  summary: string;
  meta: string;
  detail: string;
};

export const dumps: Dump[] = [
  {
    id: "d1",
    type: "http",
    project: "municipalidad",
    time: "10:42:18",
    summary: "GET /dashboard → 200",
    meta: "142ms · 14 queries · 3.2 MB",
    detail:
      "GET /dashboard HTTP/1.1\nHost: municipalidad.test\nAccept: text/html\n\n→ 200 OK · 142ms\n→ 14 queries (8.4ms total)\n→ Memory: 3.2 MB",
  },
  {
    id: "d2",
    type: "sql",
    project: "municipalidad",
    time: "10:42:17",
    summary: "SELECT document_movements",
    meta: "8ms · mysql",
    detail:
      "select * from `document_movements`\nwhere `document_id` = 1247\norder by `created_at` desc\nlimit 10\n\n-- 8ms · mysql · municipalidad",
  },
  {
    id: "d3",
    type: "dump",
    project: "municipalidad",
    time: "10:42:15",
    summary: "array:3 — DerivationController:42",
    meta: "dump()",
    detail:
      'array:3 [\n  "id" => 1247\n  "status" => "pending"\n  "derived_to" => "Gerencia Municipal"\n]',
  },
  {
    id: "d4",
    type: "http",
    project: "bus-tickets",
    time: "10:42:10",
    summary: "POST /api/tickets → 201",
    meta: "218ms · 6 queries",
    detail:
      'POST /api/tickets HTTP/1.1\nHost: bus-tickets.test\nContent-Type: application/json\n\n{"route_id":12,"seat":"A4","passenger":"J. Perez"}\n\n→ 201 Created · 218ms',
  },
  {
    id: "d5",
    type: "sql",
    project: "bus-tickets",
    time: "10:42:09",
    summary: "INSERT tickets",
    meta: "4ms · mysql",
    detail:
      "insert into `tickets` (`route_id`,`seat`,`passenger`,`created_at`)\nvalues (12, 'A4', 'J. Perez', '2026-11-30 10:42:09')",
  },
  {
    id: "d6",
    type: "dump",
    project: "api-gateway",
    time: "10:41:58",
    summary: "User {#42} — auth middleware",
    meta: "dd()",
    detail:
      'App\\Models\\User {#42\n  id: 42\n  name: "Admin Muni"\n  email: "admin@municipalidad.test"\n  roles: ["admin","mesa-partes"]\n}',
  },
];

export type MailAttachment = { name: string; size: string };

export type MailMessage = {
  id: string;
  subject: string;
  from: string;
  to: string;
  time: string;
  read: boolean;
  html: string;
  text: string;
  headers: [string, string][];
  attachments: MailAttachment[];
  raw: string;
};

export const mailMessages: MailMessage[] = [
  {
    id: "m1",
    subject: "Welcome to Municipalidad",
    from: "noreply@municipalidad.test",
    to: "vecino@example.com",
    time: "10:42",
    read: false,
    html: '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px"><h2 style="color:#FF2D20;margin:0 0 12px">Welcome to Municipalidad</h2><p style="color:#333;line-height:1.6">Hello,</p><p style="color:#333;line-height:1.6">Your account was created successfully. You can now access the portal and track your documents online.</p><p style="margin:24px 0"><a href="#" style="background:#FF2D20;color:#fff;padding:11px 22px;text-decoration:none;border-radius:8px;font-weight:bold">Go to portal</a></p><p style="color:#888;font-size:12px">— Municipalidad team</p></div>',
    text: "Welcome to Municipalidad\n\nYour account was created successfully. You can now access the portal.\n\nhttps://municipalidad.test/dashboard",
    headers: [
      ["From", "noreply@municipalidad.test"],
      ["To", "vecino@example.com"],
      ["Subject", "Welcome to Municipalidad"],
      ["Date", "Mon, 30 Nov 2026 10:42:11 -0500"],
      ["MIME-Version", "1.0"],
      ["Content-Type", 'multipart/alternative; boundary="=_lair_m1"'],
      ["Message-ID", "<m1@lair.local>"],
      ["X-Mailer", "Laravel / Lair Mailpit"],
    ],
    attachments: [],
    raw: "Received: from municipalidad.test (127.0.0.1)\n  by Lair Mailpit with SMTP id m1; Mon, 30 Nov 2026 10:42:11\nFrom: noreply@municipalidad.test\nTo: vecino@example.com\nSubject: Welcome to Municipalidad",
  },
  {
    id: "m2",
    subject: "Reset password",
    from: "noreply@municipalidad.test",
    to: "admin@municipalidad.test",
    time: "10:31",
    read: false,
    html: '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px"><h2 style="color:#1C1917">Reset password</h2><p style="color:#333;line-height:1.6">We received a request to reset your password. Use this code:</p><div style="font-size:28px;font-weight:bold;letter-spacing:6px;background:#F5F3F0;padding:16px;text-align:center;border-radius:8px;color:#E02418">4 8 2 9 1 3</div></div>',
    text: "Reset password\n\nCode: 482913\nExpires in 60 minutes.",
    headers: [
      ["From", "noreply@municipalidad.test"],
      ["To", "admin@municipalidad.test"],
      ["Subject", "Reset password"],
      ["Date", "Mon, 30 Nov 2026 10:31:02 -0500"],
      ["Message-ID", "<m2@lair.local>"],
    ],
    attachments: [],
    raw: "From: noreply@municipalidad.test\nTo: admin@municipalidad.test\n\nCode: 482913",
  },
  {
    id: "m3",
    subject: "Pasaje #4521 confirmado",
    from: "tickets@bus-tickets.test",
    to: "cliente@mail.com",
    time: "09:58",
    read: true,
    html: '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px"><h2 style="color:#059669">Ticket confirmed! ✓</h2><table style="width:100%;border-collapse:collapse;color:#333"><tr><td style="padding:8px;border-bottom:1px solid #eee">Route</td><td style="padding:8px;border-bottom:1px solid #eee"><b>Lima → Huaraz</b></td></tr></table></div>',
    text: "Pasaje #4521 confirmado\nLima → Huaraz · Asiento A4 · 30 Nov 22:30",
    headers: [
      ["From", "tickets@bus-tickets.test"],
      ["To", "cliente@mail.com"],
      ["Subject", "Pasaje #4521 confirmado"],
      ["Date", "Mon, 30 Nov 2026 09:58:44 -0500"],
      ["Message-ID", "<m3@lair.local>"],
    ],
    attachments: [{ name: "boleto-4521.pdf", size: "84 KB" }],
    raw: "From: tickets@bus-tickets.test\nTo: cliente@mail.com",
  },
];

export const nodeManagers = [
  { name: "npm", version: "10.9.4", isDefault: true },
  { name: "pnpm", version: "10.20.0", isDefault: false },
  { name: "yarn", version: "1.22.22", isDefault: false },
  { name: "bun", version: "1.3.2", isDefault: false },
];

/** Caddy version used to serve sites (managed by devenv). */
export const caddyVersion = "2.11.9";
