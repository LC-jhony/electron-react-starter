import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlignLeftIcon,
  CheckIcon,
  CodeIcon,
  DatabaseIcon,
  DownloadIcon,
  KeyRoundIcon,
  LinkIcon,
  PlayIcon,
  PlusIcon,
  RefreshCwIcon,
  TableIcon,
  WorkflowIcon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { PageHeader } from "@/components/lair/PageHeader";
import {
  dbSchemas,
  DEFAULT_QUERY,
  services,
  type DbColumn,
  type DbDatabase,
  type DbConnection,
  type DbSchema,
  type DbTable,
  type NavPage,
  type PdoRow,
  type QueryResult,
} from "@/data/lair";
import { cn } from "@/lib/utils";

const KEYWORDS = new Set([
  "SELECT", "FROM", "WHERE", "JOIN", "LEFT", "RIGHT", "INNER", "OUTER", "ON",
  "AND", "OR", "NOT", "NULL", "IS", "IN", "LIKE", "ORDER", "BY", "GROUP",
  "HAVING", "LIMIT", "OFFSET", "INSERT", "INTO", "VALUES", "UPDATE", "SET",
  "DELETE", "CREATE", "TABLE", "ALTER", "DROP", "INDEX", "PRIMARY", "KEY",
  "FOREIGN", "REFERENCES", "AS", "DISTINCT", "COUNT", "SUM", "AVG", "MIN",
  "MAX", "CASE", "WHEN", "THEN", "ELSE", "END", "UNION", "ALL", "ASC", "DESC",
  "BETWEEN", "EXISTS",
]);

const TOKEN_RE =
  /('(?:[^']|'')*'|--[^\n]*|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

// El esquema mostrado depende de la base de datos seleccionada. Cuando no hay
// un esquema de ejemplo, se deriva uno determinista desde el nombre de la BD.
function generatedSchema(dbName: string): DbSchema {
  const prefix = dbName.replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "").slice(0, 16) || "app";
  return {
    tables: [
      {
        name: `${prefix}_users`,
        x: 0,
        y: 0,
        columns: [
          { name: "id", type: "bigint", pk: true },
          { name: "name", type: "varchar" },
          { name: "email", type: "varchar" },
          { name: "created_at", type: "timestamp" },
        ],
      },
      {
        name: `${prefix}_events`,
        x: 0,
        y: 0,
        columns: [
          { name: "id", type: "bigint", pk: true },
          { name: "user_id", type: "bigint", fk: true },
          { name: "type", type: "varchar" },
          { name: "created_at", type: "timestamp" },
        ],
      },
      {
        name: `${prefix}_settings`,
        x: 0,
        y: 0,
        columns: [
          { name: "id", type: "bigint", pk: true },
          { name: "setting_key", type: "varchar" },
          { name: "setting_value", type: "text" },
        ],
      },
      {
        name: "audit_log",
        x: 0,
        y: 0,
        columns: [
          { name: "id", type: "bigint", pk: true },
          { name: "user_id", type: "bigint", fk: true },
          { name: "action", type: "varchar" },
          { name: "created_at", type: "timestamp" },
        ],
      },
    ],
    relations: [
      { from: `${prefix}_events`, to: `${prefix}_users` },
      { from: "audit_log", to: `${prefix}_users` },
    ],
  };
}

// Coloca las tarjetas en dos columnas, apiladas sin solaparse.
function layoutSchema(schema: DbSchema): DbSchema {
  const columnY = [40, 40];
  return {
    ...schema,
    tables: schema.tables.map((table, index) => {
      const column = index % 2;
      const y = columnY[column];
      columnY[column] += ERD_HEADER + table.columns.length * ERD_ROW + 28;
      return { ...table, x: 40 + column * 280, y };
    }),
  };
}

function schemaFor(dbName: string): DbSchema {
  return layoutSchema(dbSchemas[dbName] ?? generatedSchema(dbName));
}

function suggestionsFor(schema: DbSchema): string[] {
  const names = new Set<string>(KEYWORDS);
  for (const table of schema.tables) {
    names.add(table.name);
    for (const column of table.columns) names.add(column.name);
  }
  return [...names].sort((a, b) => a.localeCompare(b));
}

function demoValue(column: DbColumn, row: number): string | number {
  if (column.pk) return row;
  if (column.name.endsWith("_id")) return 1 + (row % 3);
  if (column.type === "bigint" || column.type === "int") return row * 10;
  if (column.type === "timestamp") return `2026-11-2${row} 10:4${row}:00`;
  return `${column.name}-${row}`;
}

// Minimal local engine: SELECT ... FROM <table> [LIMIT n] and SHOW TABLES,
// over the active schema. It is not full SQL, but it computes real output.
function runLocalQuery(sql: string, schema: DbSchema, dbName: string): QueryResult | null {
  const clean = sql.trim().replace(/;\s*$/, "");
  if (/^show\s+tables$/i.test(clean)) {
    const column = `Tables_in_${dbName}`;
    return {
      info: `${schema.tables.length} rows · local schema · ${dbName}`,
      columns: [column],
      rows: schema.tables.map((table) => ({ [column]: table.name })),
    };
  }
  const match = /^select\s+([\s\S]+?)\s+from\s+([a-z0-9_]+)(?:\s+limit\s+(\d+))?/i.exec(clean);
  if (!match) return null;
  const table = schema.tables.find((item) => item.name.toLowerCase() === match[2].toLowerCase());
  if (!table) return null;
  const limit = Math.min(20, Math.max(1, Number(match[3] ?? 5)));
  const requested = match[1].trim() === "*"
    ? table.columns.map((column) => column.name)
    : match[1].split(",").map((part) => part.trim().split(/\s+as\s+/i).pop()?.trim() ?? "");
  const columns = requested.filter((name) => table.columns.some((column) => column.name === name));
  if (columns.length === 0) return null;
  const rows: PdoRow[] = Array.from({ length: limit }, (_, index) => {
    const source: PdoRow = {};
    for (const column of table.columns) source[column.name] = demoValue(column, index + 1);
    return Object.fromEntries(columns.map((name) => [name, source[name]]));
  });
  return {
    info: `${rows.length} rows · local schema · ${dbName}`,
    columns,
    rows,
  };
}

function highlightSql(sql: string) {
  return sql.split(TOKEN_RE).map((part, index) => {
    if (!part) return null;
    if (part.startsWith("'")) {
      return (
        <span key={index} style={{ color: "#FBBF24" }}>
          {part}
        </span>
      );
    }
    if (part.startsWith("--")) {
      return (
        <span key={index} style={{ color: "#6B6875", fontStyle: "italic" }}>
          {part}
        </span>
      );
    }
    if (/^\d/.test(part)) {
      return (
        <span key={index} style={{ color: "#A78BFA" }}>
          {part}
        </span>
      );
    }
    if (KEYWORDS.has(part.toUpperCase())) {
      return (
        <span key={index} style={{ color: "#60A5FA", fontWeight: 600 }}>
          {part}
        </span>
      );
    }
    return <span key={index}>{part}</span>;
  });
}

type Completion = {
  index: number;
  token: string;
  items: string[];
  line: number;
  col: number;
};

function SqlEditor({
  value,
  onChange,
  onRun,
  suggestions,
}: {
  value: string;
  onChange: (value: string) => void;
  onRun: () => void;
  suggestions: string[];
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const [completion, setCompletion] = useState<Completion | null>(null);
  const lines = value.split("\n").length;

  const syncScroll = () => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    if (preRef.current) {
      preRef.current.scrollTop = textarea.scrollTop;
      preRef.current.scrollLeft = textarea.scrollLeft;
    }
    if (gutterRef.current) gutterRef.current.scrollTop = textarea.scrollTop;
  };

  const updateCompletion = (text: string, caret: number) => {
    const before = text.slice(0, caret);
    const token = /([A-Za-z_][A-Za-z0-9_]*)$/.exec(before)?.[1] ?? "";
    if (!token) {
      setCompletion(null);
      return;
    }
    const items = suggestions
      .filter(
        (item) =>
          item.toUpperCase().startsWith(token.toUpperCase()) &&
          item.toUpperCase() !== token.toUpperCase(),
      )
      .slice(0, 8);
    if (items.length === 0) {
      setCompletion(null);
      return;
    }
    setCompletion({
      index: 0,
      token,
      items,
      line: before.split("\n").length - 1,
      col: before.length - before.lastIndexOf("\n") - 1,
    });
  };

  const acceptCompletion = (item: string) => {
    const textarea = textareaRef.current;
    if (!textarea || !completion) return;
    const caret = textarea.selectionStart;
    const token = /([A-Za-z_][A-Za-z0-9_]*)$/.exec(value.slice(0, caret))?.[1] ?? "";
    const start = caret - token.length;
    onChange(`${value.slice(0, start)}${item}${value.slice(caret)}`);
    const nextCaret = start + item.length;
    requestAnimationFrame(() => {
      textarea.selectionStart = nextCaret;
      textarea.selectionEnd = nextCaret;
      textarea.focus();
    });
    setCompletion(null);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      setCompletion(null);
      onRun();
      return;
    }
    if (completion) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const delta = event.key === "ArrowDown" ? 1 : -1;
        setCompletion({
          ...completion,
          index: (completion.index + delta + completion.items.length) % completion.items.length,
        });
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        acceptCompletion(completion.items[completion.index]);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setCompletion(null);
        return;
      }
    }
    if ((event.metaKey || event.ctrlKey) && event.code === "Space") {
      event.preventDefault();
      updateCompletion(value, event.currentTarget.selectionStart);
      return;
    }
    if (event.key === "Tab") {
      event.preventDefault();
      const textarea = event.currentTarget;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const next = `${value.slice(0, start)}  ${value.slice(end)}`;
      onChange(next);
      requestAnimationFrame(() => {
        textarea.selectionStart = start + 2;
        textarea.selectionEnd = start + 2;
      });
    }
  };

  return (
    <div className="flex h-[46%] shrink-0 overflow-hidden">
      <div
        ref={gutterRef}
        className="shrink-0 overflow-hidden border-r py-3 pr-2 pl-3 text-right font-mono text-[11px] leading-[1.7] select-none"
        style={{
          background: "#0C0B10",
          borderColor: "#1E1C24",
          color: "#4A4854",
          minWidth: 38,
        }}
      >
        {Array.from({ length: lines }, (_, index) => (
          <div key={index}>{index + 1}</div>
        ))}
      </div>
      <div className="relative flex-1 overflow-hidden">
        <pre
          ref={preRef}
          aria-hidden
          className="pointer-events-none absolute inset-0 m-0 overflow-auto p-3 font-mono text-[12px] leading-[1.7] whitespace-pre"
          style={{ background: "#0C0B10", color: "#E8E6EE" }}
        >
          {highlightSql(value)}
          {"\n"}
        </pre>
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
            updateCompletion(event.target.value, event.target.selectionStart);
          }}
          onScroll={syncScroll}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          aria-label="SQL query"
          className="absolute inset-0 resize-none overflow-auto p-3 font-mono text-[12px] leading-[1.7] whitespace-pre text-transparent outline-none"
          style={{ caretColor: "#FF6B60", background: "transparent" }}
        />
        {completion ? (
          <div
            className="absolute z-20 w-56 overflow-hidden rounded-lg border shadow-xl"
            style={{
              top: 12 + (completion.line + 1) * 20.4,
              left: Math.min(12 + completion.col * 7.2, 420),
              borderColor: "#2B2A32",
              background: "#17151D",
            }}
          >
            {completion.items.map((item, index) => (
              <button
                key={item}
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault();
                  acceptCompletion(item);
                }}
                className={cn(
                  "block w-full cursor-pointer px-3 py-1 text-left font-mono text-[11.5px]",
                  index === completion.index ? "text-accent-fg" : "text-[#E8E6EE]",
                )}
                style={{
                  background: index === completion.index ? "rgba(255,45,32,.12)" : "transparent",
                }}
              >
                {item}
              </button>
            ))}
            <div
              className="border-t px-3 py-1 font-mono text-[9px]"
              style={{ borderColor: "#2B2A32", color: "#6B6875" }}
            >
              ↑↓ navigate · ↵ accept · esc dismiss
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ResultTable({ result }: { result: QueryResult | null }) {
  if (!result) {
    return (
      <div className="grid flex-1 place-items-center" style={{ background: "#0C0B10" }}>
        <div className="font-mono text-[11px]" style={{ color: "#4A4854" }}>
          Results will appear here after you run a query
        </div>
      </div>
    );
  }

  return (
    <div
      className="console-scroll min-h-0 flex-1 overflow-auto"
      style={{ background: "#0C0B10" }}
    >
      <table className="w-full font-mono text-[11.5px]">
        <thead className="sticky top-0" style={{ background: "#17151D" }}>
          <tr>
            {result.columns.map((column) => (
              <th
                key={column}
                className="border-r border-b px-3 py-2 text-left font-semibold whitespace-nowrap"
                style={{ borderColor: "#2B2A32", color: "#60A5FA" }}
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {result.rows.map((row, index) => (
            <tr
              key={index}
              style={{ background: index % 2 ? "rgba(255,255,255,0.01)" : "transparent" }}
            >
              {result.columns.map((column) => (
                <td
                  key={column}
                  className="border-r border-b px-3 py-1.5 whitespace-nowrap"
                  style={{ borderColor: "#1E1C24", color: "#E8E6EE" }}
                >
                  {String(row[column] ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const ERD_WIDTH = 180;
const ERD_ROW = 22;
const ERD_HEADER = 36;

function tableHeight(table: DbTable) {
  return ERD_HEADER + table.columns.length * ERD_ROW;
}

function Erd({
  schema,
  selected,
  onSelect,
}: {
  schema: DbSchema;
  selected: string | null;
  onSelect: (name: string) => void;
}) {
  const related = new Set<string>();
  if (selected) {
    related.add(selected);
    for (const relation of schema.relations) {
      if (relation.from === selected) related.add(relation.to);
      if (relation.to === selected) related.add(relation.from);
    }
  }
  const paths = schema.relations
    .map((relation) => {
      const from = schema.tables.find((table) => table.name === relation.from);
      const to = schema.tables.find((table) => table.name === relation.to);
      if (!from || !to) return null;
      const x1 = from.x + ERD_WIDTH / 2;
      const y1 = from.y + tableHeight(from) / 2;
      const x2 = to.x + ERD_WIDTH / 2;
      const y2 = to.y + tableHeight(to) / 2;
      const mid = (x1 + x2) / 2;
      const dimmed =
        selected !== null && relation.from !== selected && relation.to !== selected;
      return (
        <g key={`${relation.from}-${relation.to}`}>
          <path
            d={`M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`}
            stroke="#FF6B60"
            strokeWidth={selected && !dimmed ? 2 : 1.5}
            fill="none"
            strokeDasharray="5 3"
            opacity={dimmed ? 0.12 : 0.55}
          />
          <circle cx={x1} cy={y1} r={3.5} fill="#FF6B60" opacity={dimmed ? 0.15 : 0.7} />
          <circle cx={x2} cy={y2} r={3.5} fill="#FF6B60" opacity={dimmed ? 0.15 : 0.7} />
        </g>
      );
    })
    .filter(Boolean);

  return (
    <div
      className="relative overflow-hidden rounded-xl border border-line"
      style={{
        height: "calc(100vh - 320px)",
        minHeight: 520,
        backgroundColor: "var(--surface2)",
        backgroundImage:
          "radial-gradient(circle at 1px 1px, rgba(120,120,140,0.18) 1px, transparent 0)",
        backgroundSize: "20px 20px",
      }}
    >
      <div className="absolute inset-0 overflow-auto p-6">
        <div className="relative h-[600px] min-w-[640px]">
          <svg data-erd="true" className="pointer-events-none absolute inset-0 size-full">
            {paths}
          </svg>

          {schema.tables.map((table) => (
            <div
              key={table.name}
              role="button"
              tabIndex={0}
              onClick={() => onSelect(table.name)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") onSelect(table.name);
              }}
              className={cn(
                "absolute cursor-pointer overflow-hidden rounded-xl border bg-surface transition",
                selected === table.name
                  ? "border-coral-500 ring-2 ring-coral-500/25"
                  : "border-line hover:border-coral-500/40",
                selected && !related.has(table.name) && "opacity-40",
              )}
              style={{
                left: table.x,
                top: table.y,
                width: ERD_WIDTH,
                boxShadow:
                  "0 4px 16px -4px rgba(0,0,0,.12), 0 2px 4px rgba(0,0,0,.04)",
              }}
            >
              <div
                className="flex items-center gap-2 border-b border-line px-3"
                style={{
                  height: ERD_HEADER,
                  background:
                    "linear-gradient(90deg, rgba(255,45,32,.08), transparent)",
                }}
              >
                <TableIcon className="size-3.5 text-accent-fg" />
                <span className="truncate font-mono text-[12px] font-semibold">
                  {table.name}
                </span>
              </div>
              <div className="py-0.5">
                {table.columns.map((column) => (
                  <div
                    key={column.name}
                    className="flex items-center gap-1.5 px-2.5 font-mono text-[10.5px]"
                    style={{ height: ERD_ROW }}
                  >
                    {column.pk ? (
                      <KeyRoundIcon className="size-3 text-warn" />
                    ) : column.fk ? (
                      <LinkIcon className="size-3 text-info" />
                    ) : (
                      <span className="w-3 shrink-0" />
                    )}
                    <span
                      className={cn("flex-1 truncate", column.pk && "font-semibold")}
                    >
                      {column.name}
                    </span>
                    <span className="text-[9.5px] text-mute">{column.type}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="absolute bottom-4 left-4 flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2 text-[10.5px] shadow-lg backdrop-blur-sm">
        <span className="flex items-center gap-1.5">
          <KeyRoundIcon className="size-3 text-warn" />
          PK
        </span>
        <span className="flex items-center gap-1.5">
          <LinkIcon className="size-3 text-info" />
          FK
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-px w-4 bg-coral-500" />
          Relation
        </span>
        <span className="ml-2 border-l border-line pl-2 font-mono text-mute">
          {schema.tables.length} tables · {schema.relations.length} relations
        </span>
      </div>
    </div>
  );
}

function TablesView({
  schema,
  dbName,
  selected,
  onSelect,
  onQuery,
}: {
  schema: DbSchema;
  dbName: string;
  selected: string | null;
  onSelect: (name: string) => void;
  onQuery: (name: string) => void;
}) {
  return (
    <Card className="gap-0 overflow-hidden p-0">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3 text-[13px] font-semibold">
        <TableIcon className="size-4 text-accent-fg" />
        Tables
        <span className="font-mono text-[11px] font-normal text-mute">· {dbName}</span>
        <span className="ml-auto font-mono text-[11px] font-normal text-mute">
          {schema.tables.length} tables
        </span>
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
        {schema.tables.map((table) => (
          <div
            key={table.name}
            className={cn(
              "overflow-hidden rounded-xl border bg-surface2",
              selected === table.name ? "border-coral-500/50" : "border-line",
            )}
          >
            <button
              type="button"
              onClick={() => onSelect(table.name)}
              className="flex w-full cursor-pointer items-center gap-2 border-b border-line px-3 py-2.5 text-left"
            >
              <TableIcon className="size-3.5 text-accent-fg" />
              <span className="min-w-0 flex-1 truncate font-mono text-[12px] font-semibold">
                {table.name}
              </span>
              <span className="font-mono text-[10px] text-mute">
                {table.columns.length} cols
              </span>
            </button>
            <div className="px-3 py-2">
              {table.columns.map((column) => (
                <div
                  key={column.name}
                  className="flex items-center gap-1.5 font-mono text-[10.5px]"
                  style={{ height: ERD_ROW }}
                >
                  {column.pk ? (
                    <KeyRoundIcon className="size-3 text-warn" />
                  ) : column.fk ? (
                    <LinkIcon className="size-3 text-info" />
                  ) : (
                    <span className="w-3 shrink-0" />
                  )}
                  <span className="flex-1 truncate">{column.name}</span>
                  <span className="text-[9.5px] text-mute">{column.type}</span>
                </div>
              ))}
            </div>
            <div className="border-t border-line px-3 py-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onQuery(table.name)}
                className="w-full"
              >
                <CodeIcon data-icon="inline-start" />
                Query table
              </Button>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

type QueryTab = { id: string; name: string; query: string };

let tabSequence = 1;

const EMPTY_CONNECTION: DbConnection = {
  id: "",
  service: "",
  name: "",
  host: "",
  port: 0,
  user: "",
  databases: [],
};

export function DatabasesPage({ onNavigate }: { onNavigate?: (page: NavPage) => void }) {
  const [connections, setConnections] = useState<DbConnection[]>([]);
  const [connectionId, setConnectionId] = useState("");
  const connection =
    connections.find((item) => item.id === connectionId) ?? connections[0] ?? EMPTY_CONNECTION;
  const [dbName, setDbName] = useState("");
  const [mode, setMode] = useState<"editor" | "tables" | "erd">("editor");
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [tabs, setTabs] = useState<QueryTab[]>([
    { id: "t1", name: "Query 1", query: DEFAULT_QUERY },
  ]);
  const [activeTabId, setActiveTabId] = useState("t1");
  const [results, setResults] = useState<Record<string, QueryResult>>({});

  useEffect(() => {
    void window.lair.settings.read().then((stored) => {
      if (!Array.isArray(stored.dbConnections) || stored.dbConnections.length === 0) return;
      const loaded = stored.dbConnections as DbConnection[];
      setConnections(loaded);
      setConnectionId(loaded[0].id);
      setDbName(loaded[0].databases[0]?.name ?? "");
    });
  }, []);

  const newConnection = () => {
    const name = window.prompt("Nombre de la base de datos");
    if (!name?.trim()) return;
    const host = window.prompt("Host", "127.0.0.1")?.trim() || "127.0.0.1";
    const port = Number(window.prompt("Puerto", "3306") || "3306");
    const database: DbDatabase = {
      name: name.trim(),
      size: "local",
      tables: 0,
      created: new Date().toISOString().slice(0, 10),
    };
    const next: DbConnection = {
      id: `c${Date.now()}`,
      service: "local",
      name: `${name.trim()} · ${host}:${port}`,
      host,
      port,
      user: "local",
      databases: [database],
    };
    const list = [...connections, next];
    setConnections(list);
    setConnectionId(next.id);
    setDbName(database.name);
    setResults({});
    void window.lair.settings.write({ dbConnections: list });
    toast.success(`Local connection ${database.name} created.`);
  };

  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? tabs[0];
  const result = results[activeTab.id] ?? null;
  const schema = useMemo(() => schemaFor(dbName), [dbName]);
  const suggestions = useMemo(() => suggestionsFor(schema), [schema]);
  const service = services.find((item) => item.id === connection.service);
  const runningServices = useMemo(
    () => new Set(services.filter((service) => service.status === "running").map((s) => s.id)),
    [],
  );

  const setQuery = (query: string) => {
    setTabs((prev) =>
      prev.map((tab) => (tab.id === activeTab.id ? { ...tab, query } : tab)),
    );
  };

  const queryTable = (name: string) => {
    setQuery(`SELECT * FROM ${name} LIMIT 20;`);
    setSelectedTable(name);
    setMode("editor");
    toast.success(`Query for ${name} ready.`);
  };

  const runQuery = () => {
    const result = runLocalQuery(activeTab.query, schema, dbName);
    if (!result) {
      toast.error("Consulta no soportada por el motor local (SELECT … FROM … [LIMIT n] o SHOW TABLES).");
      return;
    }
    setResults((previous) => ({ ...previous, [activeTab.id]: result }));
    toast.success(`${result.info.split(" · ")[0]} returned.`);
  };

  const formatQuery = () => {
    const formatted = activeTab.query
      .replace(/\s+(FROM|WHERE|JOIN|LEFT|RIGHT|INNER|GROUP|ORDER|HAVING|LIMIT|UNION)\s+/gi, "\n$1 ")
      .replace(/\s+(AND|OR)\s+/gi, "\n  $1 ")
      .replace(/,\s*/g, ",\n  ")
      .replace(/\n{2,}/g, "\n")
      .trim();
    setQuery(formatted);
    toast.success("Query formatted.");
  };

  const openConnection = (next: DbConnection) => {
    setConnectionId(next.id);
    setDbName(next.databases[0].name);
    setSelectedTable(null);
    setResults({});
  };

  const exportSchema = () => {
    const lines = [
      `-- ${dbName} · ${connection.name} · exported by Lair`,
      ...schema.tables.map(
        (table) =>
          `CREATE TABLE ${table.name} (\n${table.columns
            .map(
              (column) =>
                `  ${column.name} ${column.type}${column.pk ? " PRIMARY KEY" : ""}${column.fk ? " /* FK */" : ""}`,
            )
            .join(",\n")}\n);`,
      ),
    ];
    void window.lair.saveFile(`${dbName}.sql`, lines.join("\n\n")).then((result) => {
      if (!result.ok) toast.error(result.error ?? "No se pudo exportar.");
      else toast.success(`SQL exportado en ${result.path}.`);
    });
  };

  const exportErd = () => {
    const svg = document.querySelector('[data-erd="true"]');
    if (!svg) {
      toast.error("No diagram to export.");
      return;
    }
    void window.lair
      .saveFile(`${dbName}-erd.svg`, svg.outerHTML)
      .then((result) => {
        if (!result.ok) toast.error(result.error ?? "No se pudo exportar.");
        else toast.success(`ERD exportado en ${result.path}.`);
      });
  };

  const newQuery = () => {
    tabSequence += 1;
    const id = `t${tabSequence}`;
    setTabs((previous) => [
      ...previous,
      { id, name: `Query ${previous.length + 1}`, query: "SELECT * FROM " },
    ]);
    setActiveTabId(id);
    setMode("editor");
    toast.success("New query tab created.");
  };

  if (connections.length === 0) {
    return (
      <>
        <PageHeader
          eyebrow="Data"
          title="Databases"
          description="Explora bases de datos locales reales: sin conexiones no se muestran datos de ejemplo."
          actions={<Button onClick={newConnection}>+ Add connection</Button>}
        />
        <Card className="p-0">
          <Empty className="border-0 py-20">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <DatabaseIcon />
              </EmptyMedia>
              <EmptyTitle>No databases</EmptyTitle>
              <EmptyDescription>
                Add a local connection or install a database service from
                Services. The editor and ERD appear once a real database exists.
              </EmptyDescription>
            </EmptyHeader>
            <div className="flex justify-center gap-2">
              <Button onClick={newConnection}>Add connection</Button>
              <Button variant="outline" onClick={() => onNavigate?.("services")}>
                Open Services
              </Button>
            </div>
          </Empty>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow="Data"
        title="Databases"
        description="Browse, query and visualize every local database across running services."
        actions={
          <>
            <Button variant="outline" onClick={exportSchema} disabled={!connection.id}>
              <DownloadIcon data-icon="inline-start" />
              Export SQL
            </Button>
            <Button variant="outline" onClick={newQuery} disabled={!connection.id}>
              <PlusIcon data-icon="inline-start" />
              New query
            </Button>
            <Button onClick={newConnection}>
              <PlusIcon data-icon="inline-start" />
              Add connection
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-4 md:grid-cols-[240px_1fr]">
        <div className="flex flex-col gap-3">
          <Card className="gap-0 overflow-hidden p-0">
            <div className="border-b border-line bg-surface2 px-3 py-2.5 text-[10px] font-semibold tracking-wider text-mute uppercase">
              Connections
            </div>
            {connections.map((item: DbConnection) => {
              const active = item.id === connection.id;
              const running = runningServices.has(item.service);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openConnection(item)}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-2.5 border-b border-line px-3 py-2.5 text-left transition last:border-0",
                    active
                      ? "bg-coral-500/[0.08] shadow-[inset_3px_0_0_0_var(--color-coral-500)]"
                      : "hover:bg-surface2",
                  )}
                >
                  <span className="grid size-6 shrink-0 place-items-center rounded-md bg-info/10 font-mono text-[8px] font-bold text-info">
                    SQL
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12px] font-semibold">
                      {item.name}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-mute">
                      <span
                        className={cn(
                          "size-1 rounded-full",
                          running ? "bg-ok" : "bg-mute",
                        )}
                      />
                      {item.host}:{item.port}
                    </span>
                  </span>
                </button>
              );
            })}
          </Card>

          <Card className="gap-0 overflow-hidden p-0">
            <div className="flex items-center border-b border-line bg-surface2 px-3 py-2.5 text-[10px] font-semibold tracking-wider text-mute uppercase">
              Databases
              <span className="ml-auto font-mono text-[10px] normal-case">
                {connection.databases.length}
              </span>
            </div>
            <div className="max-h-[420px] overflow-y-auto scrollbar-thin">
              {connection.databases.map((database) => {
                const active = database.name === dbName;
                return (
                  <button
                    key={database.name}
                    type="button"
                    onClick={() => {
                      setDbName(database.name);
                      setSelectedTable(null);
                      setResults({});
                    }}
                    className={cn(
                      "w-full cursor-pointer border-b border-line px-3 py-2 text-left transition last:border-0",
                      active
                        ? "bg-coral-500/[0.08] shadow-[inset_3px_0_0_0_var(--color-coral-500)]"
                        : "hover:bg-surface2",
                    )}
                  >
                    <span className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          "size-1.5 shrink-0 rounded-full",
                          active ? "bg-coral-500" : "bg-mute",
                        )}
                      />
                      <span className="truncate font-mono text-[12px] font-medium">
                        {database.name}
                      </span>
                    </span>
                    <span className="mt-0.5 ml-3 block font-mono text-[10px] text-mute">
                      {database.tables} tables · {database.size}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="gap-0 overflow-hidden p-0">
            <div className="flex items-center border-b border-line bg-surface2 px-3 py-2.5 text-[10px] font-semibold tracking-wider text-mute uppercase">
              Tables
              <span className="ml-auto font-mono text-[10px] normal-case">
                {schema.tables.length}
              </span>
            </div>
            <div className="max-h-[260px] overflow-y-auto scrollbar-thin">
              {schema.tables.map((table) => (
                <button
                  key={table.name}
                  type="button"
                  onClick={() => {
                    setSelectedTable(table.name);
                    setMode("tables");
                  }}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-2 border-b border-line px-3 py-2 text-left transition last:border-0",
                    selectedTable === table.name
                      ? "bg-coral-500/[0.08]"
                      : "hover:bg-surface2",
                  )}
                >
                  <TableIcon className="size-3.5 shrink-0 text-accent-fg" />
                  <span className="min-w-0 flex-1 truncate font-mono text-[11.5px]">
                    {table.name}
                  </span>
                  <span className="font-mono text-[10px] text-mute">
                    {table.columns.length}
                  </span>
                </button>
              ))}
            </div>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-line bg-surface p-0.5">
              <button
                type="button"
                onClick={() => setMode("editor")}
                className={cn(
                  "flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-3 text-[12px] font-semibold transition",
                  mode === "editor"
                    ? "bg-surface3 text-ink shadow-sm"
                    : "text-mute hover:text-ink",
                )}
              >
                <CodeIcon className="size-3.5" />
                Editor
              </button>
              <button
                type="button"
                onClick={() => setMode("tables")}
                className={cn(
                  "flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-3 text-[12px] font-semibold transition",
                  mode === "tables"
                    ? "bg-surface3 text-ink shadow-sm"
                    : "text-mute hover:text-ink",
                )}
              >
                <TableIcon className="size-3.5" />
                Tables
              </button>
              <button
                type="button"
                onClick={() => setMode("erd")}
                className={cn(
                  "flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-3 text-[12px] font-semibold transition",
                  mode === "erd"
                    ? "bg-surface3 text-ink shadow-sm"
                    : "text-mute hover:text-ink",
                )}
              >
                <WorkflowIcon className="size-3.5" />
                ERD
              </button>
            </div>

            <span className="hidden font-mono text-[11px] text-mute sm:inline">
              {service?.type ?? connection.name} · {dbName}
            </span>

            <div className="flex-1" />

            {mode === "editor" ? (
              <>
                <Button variant="outline" size="sm" onClick={formatQuery}>
                  <AlignLeftIcon data-icon="inline-start" />
                  Format
                </Button>
                <Button size="sm" onClick={runQuery}>
                  <PlayIcon data-icon="inline-start" />
                  Run
                  <kbd className="ml-1 text-[9px] opacity-70">⌘↵</kbd>
                </Button>
              </>
            ) : mode === "erd" ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportErd}
                >
                  <DownloadIcon data-icon="inline-start" />
                  Export
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSelectedTable(null);
                    toast.info("ERD view reset.");
                  }}
                >
                  <RefreshCwIcon data-icon="inline-start" />
                  Reset
                </Button>
              </>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const name = selectedTable ?? schema.tables[0]?.name;
                  if (name) queryTable(name);
                }}
              >
                <CodeIcon data-icon="inline-start" />
                Query table
              </Button>
            )}
          </div>

          {mode === "editor" ? (
            <Card className="gap-0 overflow-hidden p-0">
              <div className="flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-line bg-surface2 px-2 py-1.5">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTabId(tab.id)}
                    className={cn(
                      "group flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-3 text-[12px] font-medium whitespace-nowrap transition",
                      tab.id === activeTab.id
                        ? "bg-surface text-ink shadow-sm"
                        : "text-mute hover:text-ink",
                    )}
                  >
                    <CodeIcon className="size-3 opacity-60" />
                    {tab.name}
                    {tabs.length > 1 ? (
                      <span
                        role="button"
                        tabIndex={0}
                        aria-label={`Close ${tab.name}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setTabs((prev) => prev.filter((item) => item.id !== tab.id));
                          if (activeTabId === tab.id) {
                            const next = tabs.filter((item) => item.id !== tab.id)[0];
                            if (next) setActiveTabId(next.id);
                          }
                        }}
                        className="opacity-0 transition group-hover:opacity-100 hover:text-bad"
                      >
                        <XIcon className="size-2.5" />
                      </span>
                    ) : null}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label="New query tab"
                  onClick={() => {
                    tabSequence += 1;
                    const id = `t${tabSequence}`;
                    setTabs((prev) => [
                      ...prev,
                      { id, name: `Query ${prev.length + 1}`, query: "SELECT * FROM " },
                    ]);
                    setActiveTabId(id);
                  }}
                  className="ml-0.5 grid size-7 cursor-pointer place-items-center rounded-md text-mute transition hover:bg-surface3 hover:text-ink"
                >
                  <PlusIcon className="size-3" />
                </button>
              </div>

              <div
                className="flex flex-col overflow-hidden"
                style={{ height: "calc(100vh - 320px)", minHeight: 520 }}
              >
                <SqlEditor
                  value={activeTab.query}
                  onChange={setQuery}
                  onRun={runQuery}
                  suggestions={suggestions}
                />

                <div className="flex shrink-0 items-center gap-3 border-t border-line bg-surface2 px-3 py-1.5 font-mono text-[10.5px] text-mute">
                  <span className="flex items-center gap-1.5">
                    <TableIcon className="size-3" />
                    {dbName}
                  </span>
                  <span>·</span>
                  <span>{connection.name}</span>
                  <div className="flex-1" />
                  {result ? (
                    <span className="flex items-center gap-1 text-ok">
                      <CheckIcon className="size-3" />
                      {result.info}
                    </span>
                  ) : (
                    <span>Ready · ⌘↵ to run</span>
                  )}
                </div>

                <ResultTable result={result} />
              </div>
            </Card>
          ) : mode === "tables" ? (
            <TablesView
              schema={schema}
              dbName={dbName}
              selected={selectedTable}
              onSelect={setSelectedTable}
              onQuery={queryTable}
            />
          ) : (
            <Erd
              schema={schema}
              selected={selectedTable}
              onSelect={setSelectedTable}
            />
          )}
        </div>
      </div>
    </>
  );
}
