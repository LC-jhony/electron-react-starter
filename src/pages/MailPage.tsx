import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CopyIcon,
  DownloadIcon,
  PaperclipIcon,
  SearchIcon,
  Trash2Icon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { PageHeader } from "@/components/lair/PageHeader";
import { StatTile } from "@/components/lair/StatTile";
import { cn } from "@/lib/utils";

// Matches the Go CLI's built-in catcher (internal/engine/mail.go).
const SMTP_PORT = 2525;

function smtpEnv(port: number): string {
  return [
    "MAIL_MAILER=smtp",
    "MAIL_HOST=127.0.0.1",
    `MAIL_PORT=${port}`,
    "MAIL_USERNAME=lair",
    "MAIL_PASSWORD=null",
    "MAIL_SCHEME=null",
    "",
  ].join("\n");
}

type ViewMail = {
  id: string;
  subject: string;
  from: string;
  to: string;
  time: string;
  read: boolean;
  html: string;
  text: string;
  headers: [string, string][];
  attachments: { name: string; size: string }[];
  raw: string;
};

function toView(mail: LairCapturedMail, read: boolean): ViewMail {
  const split = mail.raw.indexOf("\r\n\r\n");
  const headerText = split >= 0 ? mail.raw.slice(0, split) : mail.raw;
  const headers = headerText
    .split(/\r?\n/)
    .filter((line) => line.includes(":"))
    .map((line): [string, string] => {
      const index = line.indexOf(":");
      return [line.slice(0, index), line.slice(index + 1).trim()];
    });
  const htmlMatch = /<html[\s\S]*?<\/html>|<body[\s\S]*?<\/body>/i.exec(mail.body);
  return {
    id: mail.id,
    subject: mail.subject,
    from: mail.from,
    to: mail.to,
    time: mail.date || "--:--",
    read,
    html: htmlMatch ? htmlMatch[0] : `<pre style="font:13px monospace;white-space:pre-wrap">${escapeHtml(mail.body)}</pre>`,
    text: mail.body,
    headers,
    attachments: mail.attachments.map((name) => ({ name, size: "attached" })),
    raw: mail.raw,
  };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>]/g, (char) =>
    char === "&" ? "&amp;" : char === "<" ? "&lt;" : "&gt;",
  );
}

const TABS = [
  { id: "html", label: "HTML" },
  { id: "text", label: "Text" },
  { id: "headers", label: "Headers" },
  { id: "attachments", label: "Attachments" },
  { id: "raw", label: "Raw" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function MailPage() {
  const [messages, setMessages] = useState<ViewMail[]>([]);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<TabId>("html");
  const [query, setQuery] = useState("");
  const [smtp, setSmtp] = useState<{ running: boolean; port: number; error?: string }>({
    running: false,
    port: SMTP_PORT,
  });

  const refresh = async () => {
    const [inbox, status] = await Promise.all([
      window.lair.mail.list(),
      window.lair.mail.status(),
    ]);
    setSmtp(status);
    setMessages(inbox.map((mail) => toView(mail, readIds.has(mail.id))));
    setSelectedId((current) => current ?? inbox[0]?.id ?? null);
  };

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 2000);
    return () => window.clearInterval(timer);
  }, [readIds]);

  const filtered = useMemo(
    () =>
      messages.filter(
        (message) =>
          !query.trim() ||
          `${message.subject} ${message.to} ${message.from}`
            .toLowerCase()
            .includes(query.trim().toLowerCase()),
      ),
    [messages, query],
  );

  const selected = messages.find((message) => message.id === selectedId) ?? null;
  const unread = messages.filter((message) => !message.read).length;
  const attachments = messages.reduce(
    (sum, message) => sum + message.attachments.length,
    0,
  );

  return (
    <>
      <PageHeader
        eyebrow="Debug"
        title="Mail"
        description="A local SMTP inbox — inspect HTML, plain text, headers and attachments without delivering real email."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => {
                void navigator.clipboard.writeText(`127.0.0.1:${smtp.port}`);
                toast.success("SMTP address copied.");
              }}
            >
              <PaperclipIcon data-icon="inline-start" />
              SMTP 127.0.0.1:{smtp.port} · {smtp.running ? "listening" : "stopped"}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                void window.lair.mail.clear().then(() => {
                  setMessages([]);
                  setSelectedId(null);
                  toast.warning("Inbox cleared.");
                });
              }}
            >
              <Trash2Icon data-icon="inline-start" />
              Clear inbox
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-2.5 md:grid-cols-4">
        <StatTile label="Messages" value={String(messages.length)} />
        <StatTile label="Unread" value={String(unread)} />
        <StatTile label="Attachments" value={String(attachments)} />
        <StatTile label="Capture port" value={String(smtp.port)} />
      </div>

      <Card className="mb-4 flex flex-wrap items-start gap-3 border-line bg-surface2 p-3">
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-semibold tracking-wider text-mute uppercase">
            Laravel .env configuration
          </div>
          <pre className="mt-1.5 overflow-x-auto font-mono text-[11px] leading-[1.6] text-ink">
            {smtpEnv(smtp.port)}
          </pre>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={() => {
            void navigator.clipboard.writeText(smtpEnv(smtp.port));
            toast.success(".env configuration copied.");
          }}
        >
          <CopyIcon data-icon="inline-start" />
          Copy .env
        </Button>
      </Card>

      <Card className="grid gap-0 overflow-hidden p-0 md:h-[calc(100vh-480px)] md:min-h-[380px] md:grid-cols-[300px_1fr]">
        <div className="flex min-h-0 flex-col border-b border-line md:border-r md:border-b-0">
          <div className="shrink-0 border-b border-line p-2.5">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-mute" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search mail…"
                className="h-8 pl-8 text-[12px]"
                aria-label="Search mail"
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
            {filtered.length === 0 ? (
              <Empty className="border-0 py-14">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <SearchIcon />
                  </EmptyMedia>
                  <EmptyTitle>Inbox zero</EmptyTitle>
                  <EmptyDescription>
                    Emails sent by your apps appear here instantly.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              filtered.map((message) => {
                const active = message.id === selectedId;
                return (
                  <button
                    key={message.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(message.id);
                      setTab("html");
                      setReadIds((prev) => new Set(prev).add(message.id));
                      setMessages((prev) =>
                        prev.map((item) =>
                          item.id === message.id ? { ...item, read: true } : item,
                        ),
                      );
                    }}
                    className={cn(
                      "w-full cursor-pointer border-b border-line px-3 py-3 text-left transition last:border-0",
                      active
                        ? "bg-coral-500/[0.08] shadow-[inset_3px_0_0_0_var(--color-coral-500)]"
                        : "hover:bg-surface2",
                    )}
                  >
                    <span className="flex items-center gap-1.5">
                      {message.read ? null : (
                        <span className="size-1.5 shrink-0 rounded-full bg-coral-500" />
                      )}
                      <span
                        className={cn(
                          "flex-1 truncate text-[12.5px]",
                          message.read ? "font-medium text-ink2" : "font-bold",
                        )}
                      >
                        {message.subject}
                      </span>
                    </span>
                    <span className="mt-1 block truncate text-[11px] text-mute">
                      {message.to}
                    </span>
                    <span className="mt-1 flex items-center gap-1.5 font-mono text-[10px] text-mute">
                      {message.time}
                      {message.attachments.length ? (
                        <PaperclipIcon className="size-2.5" />
                      ) : null}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="flex min-h-[440px] min-w-0 flex-col md:min-h-0">
          {selected ? (
            <>
              <div className="shrink-0 border-b border-line px-4 pt-3.5">
                <div className="mb-2.5 flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-bold">
                      {selected.subject}
                    </div>
                    <div className="mt-1 truncate text-[11.5px] text-mute">
                      {selected.from} → {selected.to}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="hover:text-bad"
                    aria-label="Delete message"
                    onClick={() => {
                      void window.lair.mail.delete(selected.id).then(() => {
                        setMessages((prev) =>
                          prev.filter((item) => item.id !== selected.id),
                        );
                        setSelectedId(
                          messages.find((item) => item.id !== selected.id)?.id ?? null,
                        );
                        toast.warning("Message deleted.");
                      });
                    }}
                  >
                    <Trash2Icon />
                  </Button>
                </div>
                <div className="flex gap-0.5 overflow-x-auto">
                  {TABS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={cn(
                        "-mb-px h-8 cursor-pointer border-b-2 px-3 text-[12px] font-medium whitespace-nowrap transition",
                        tab === item.id
                          ? "border-coral-500 text-accent-fg"
                          : "border-transparent text-mute hover:text-ink",
                      )}
                    >
                      {item.label}
                      {item.id === "attachments" && selected.attachments.length
                        ? ` (${selected.attachments.length})`
                        : ""}
                    </button>
                  ))}
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-4 scrollbar-thin">
                {tab === "html" ? (
                  <iframe
                    title="Email preview"
                    sandbox=""
                    srcDoc={selected.html}
                    className="h-full min-h-[320px] w-full rounded-lg border border-line bg-white"
                  />
                ) : null}

                {tab === "text" ? (
                  <pre className="h-full overflow-y-auto rounded-lg border border-line bg-surface2 p-4 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap">
                    {selected.text}
                  </pre>
                ) : null}

                {tab === "headers" ? (
                  <div className="overflow-hidden rounded-lg border border-line">
                    <table className="w-full text-[12px]">
                      <tbody>
                        {selected.headers.map(([key, value]) => (
                          <tr key={key} className="border-b border-line last:border-0">
                            <td className="w-[130px] bg-surface2 px-3 py-2 align-top font-mono font-semibold whitespace-nowrap text-accent-fg">
                              {key}
                            </td>
                            <td className="px-3 py-2 font-mono break-all text-ink2">
                              {value}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}

                {tab === "attachments" ? (
                  selected.attachments.length ? (
                    <div className="flex flex-col gap-2">
                      {selected.attachments.map((attachment) => (
                        <div
                          key={attachment.name}
                          className="flex items-center gap-3 rounded-lg border border-line bg-surface2 p-3"
                        >
                          <span className="grid size-9 place-items-center rounded-lg bg-pro/10 text-pro">
                            <PaperclipIcon className="size-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-mono text-[12.5px] font-semibold">
                              {attachment.name}
                            </div>
                            <div className="text-[11px] text-mute">
                              {attachment.size}
                            </div>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              void window.lair.mail.open(selected.id).then((result) => {
                                if (!result.ok) toast.error(result.error ?? "No se pudo abrir.");
                              });
                            }}
                          >
                            <DownloadIcon data-icon="inline-start" />
                            Download
                          </Button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Empty className="border-0 py-10">
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <PaperclipIcon />
                        </EmptyMedia>
                        <EmptyTitle>No attachments</EmptyTitle>
                        <EmptyDescription>
                          This message has no attached files.
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  )
                ) : null}

                {tab === "raw" ? (
                  <pre className="h-full overflow-y-auto rounded-lg border border-line bg-surface2 p-4 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-mute">
                    {selected.raw}
                  </pre>
                ) : null}
              </div>
            </>
          ) : (
            <Empty className="border-0 py-16">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <PaperclipIcon />
                </EmptyMedia>
                <EmptyTitle>No message selected</EmptyTitle>
                <EmptyDescription>
                  Pick an email from the inbox to preview it.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </div>
      </Card>
    </>
  );
}
