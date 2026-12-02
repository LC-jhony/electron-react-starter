import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlignLeftIcon,
  CheckIcon,
  CodeIcon,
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
  dbConnections,
  dbQueryResult,
  dbSchemas,
  DEFAULT_QUERY,
  services,
  type DbConnection,
  type DbSchema,
  type DbTable,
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

function SqlEditor({
  value,
  onChange,
  onRun,
}: {
  value: string;
  onChange: (value: string) => void;
  onRun: () => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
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

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      onRun();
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
          onChange={(event) => onChange(event.target.value)}
          onScroll={syncScroll}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          aria-label="SQL query"
          className="absolute inset-0 resize-none overflow-auto p-3 font-mono text-[12px] leading-[1.7] whitespace-pre text-transparent outline-none"
          style={{ caretColor: "#FF6B60", background: "transparent" }}
        />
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

function Erd({ schema }: { schema: DbSchema }) {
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
      return (
        <g key={`${relation.from}-${relation.to}`}>
          <path
            d={`M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`}
            stroke="#FF6B60"
            strokeWidth={1.5}
            fill="none"
            strokeDasharray="5 3"
            opacity={0.45}
          />
          <circle cx={x1} cy={y1} r={3.5} fill="#FF6B60" opacity={0.7} />
          <circle cx={x2} cy={y2} r={3.5} fill="#FF6B60" opacity={0.7} />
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
          <svg className="pointer-events-none absolute inset-0 size-full">
            {paths}
          </svg>

          {schema.tables.map((table) => (
            <div
              key={table.name}
              className="absolute overflow-hidden rounded-xl border border-line bg-surface"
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

type QueryTab = { id: string; name: string; query: string };

let tabSequence = 1;

export function DatabasesPage() {
  const [connectionId, setConnectionId] = useState(dbConnections[0].id);
  const connection =
    dbConnections.find((item) => item.id === connectionId) ?? dbConnections[0];
  const [dbName, setDbName] = useState(connection.databases[0].name);
  const [mode, setMode] = useState<"editor" | "erd">("editor");
  const [tabs, setTabs] = useState<QueryTab[]>([
    { id: "t1", name: "Query 1", query: DEFAULT_QUERY },
  ]);
  const [activeTabId, setActiveTabId] = useState("t1");
  const [results, setResults] = useState<Record<string, QueryResult>>({});

  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? tabs[0];
  const result = results[activeTab.id] ?? null;
  const schema = dbSchemas[dbName] ?? null;

  const runningServices = useMemo(
    () => new Set(services.filter((service) => service.status === "running").map((s) => s.id)),
    [],
  );

  const setQuery = (query: string) => {
    setTabs((prev) =>
      prev.map((tab) => (tab.id === activeTab.id ? { ...tab, query } : tab)),
    );
  };

  const runQuery = () => {
    setResults((prev) => ({ ...prev, [activeTab.id]: dbQueryResult }));
    toast.success("Query executed in 8ms.");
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
    setResults({});
  };

  return (
    <>
      <PageHeader
        eyebrow="Data"
        title="Databases"
        description="Browse, query and visualize every local database across running services."
        actions={
          <>
            <Button variant="outline" onClick={() => toast.info("Generating SQL dump…")}>
              <DownloadIcon data-icon="inline-start" />
              Export
            </Button>
            <Button onClick={() => toast.info("New database flow is not wired yet.")}>
              <PlusIcon data-icon="inline-start" />
              New database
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
            {dbConnections.map((item) => {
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
              {dbName}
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
            ) : (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => toast.info("Exporting ERD as SVG…")}
                >
                  <DownloadIcon data-icon="inline-start" />
                  Export
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => toast.info("ERD view reset.")}
                >
                  <RefreshCwIcon data-icon="inline-start" />
                  Reset
                </Button>
              </>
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
          ) : schema ? (
            <Erd schema={schema} />
          ) : (
            <Card className="p-0">
              <Empty className="border-0 py-16">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <WorkflowIcon />
                  </EmptyMedia>
                  <EmptyTitle>No schema available</EmptyTitle>
                  <EmptyDescription>
                    Run SHOW TABLES to generate an ERD for this database.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
