import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CopyIcon, ExternalLinkIcon, GlobeIcon, Link2Icon, PlusIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { PageHeader } from "@/components/lair/PageHeader";
import { StatusBadge, StatusPill } from "@/components/lair/StatusBadge";

type LocalExposure = { id: string; domain: string; url: string };

export function ExposePage() {
  const [domains, setDomains] = useState<string[]>([]);
  const [caddy, setCaddy] = useState(false);
  const [records, setRecords] = useState<LocalExposure[]>([]);
  const [site, setSite] = useState("");

  const refresh = useCallback(async () => {
    try {
      const [catalog, status] = await Promise.all([
        window.lair.caddy.certificates(),
        window.lair.caddy.status(),
      ]);
      const found = catalog.certificates.map((certificate) => certificate.domain);
      setDomains(found);
      setCaddy(status.running);
      setSite((current) => current || found[0] || "");
    } catch {
      setDomains([]);
      setCaddy(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const addExposure = () => {
    if (!site) {
      toast.warning("No HTTPS hosts available.");
      return;
    }
    if (records.some((record) => record.domain === site)) {
      toast.info(`${site} is already in the list.`);
      return;
    }
    setRecords((previous) => [
      ...previous,
      { id: `x${Date.now()}`, domain: site, url: `https://${site}` },
    ]);
    toast.success(`${site} added.`);
  };

  const open = async (url: string) => {
    const result = await window.lair.openExternal(url);
    if (!result.ok) toast.error(result.error ?? "No se pudo abrir el enlace.");
  };

  return (
    <>
      <PageHeader
        eyebrow="Share"
        title="Expose"
        description="The .test hosts served over HTTPS by Caddy. Public tunnels require an external provider."
      />

      <div className="grid items-start gap-5 md:grid-cols-[1fr_340px]">
        <Card className="gap-0 overflow-hidden p-0">
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3.5">
            <span className="flex items-center gap-2 text-[13.5px] font-semibold">
              <Link2Icon className="size-4 text-accent-fg" />
              Local URLs
            </span>
            <span className="font-mono text-[11px] text-mute">{records.length} active</span>
            <div className="ml-auto flex items-center gap-2">
              <Select
                value={site}
                onValueChange={(value) => setSite(String(value ?? ""))}
                items={Object.fromEntries(domains.map((domain) => [domain, domain]))}
              >
                <SelectTrigger className="h-8 w-52" aria-label="HTTPS host">
                  <SelectValue placeholder="Select host" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {domains.map((domain) => (
                      <SelectItem key={domain} value={domain}>
                        {domain}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <Button size="sm" disabled={!site} onClick={addExposure}>
                <PlusIcon data-icon="inline-start" />
                Add URL
              </Button>
            </div>
          </div>

          {records.length === 0 ? (
            <Empty className="border-0 py-14">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Link2Icon />
                </EmptyMedia>
                <EmptyTitle>No URLs added</EmptyTitle>
                <EmptyDescription>
                  Pick an HTTPS host above and open it in your browser.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            records.map((record) => (
              <div
                key={record.id}
                className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4 transition last:border-0 hover:bg-surface2"
              >
                <span className="size-2 shrink-0 rounded-full bg-ok pulse-dot" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[13px] font-semibold">
                    {record.domain}
                    <StatusBadge tone="ok">HTTPS · Caddy</StatusBadge>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(record.url);
                      toast.success("Copied to clipboard.");
                    }}
                    className="mt-1 flex max-w-full cursor-pointer items-center gap-1.5 font-mono text-[12px] text-info hover:underline"
                  >
                    <span className="truncate">{record.url}</span>
                    <CopyIcon className="size-3 shrink-0" />
                  </button>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void open(record.url)}
                >
                  <ExternalLinkIcon data-icon="inline-start" />
                  Open
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${record.domain}`}
                  onClick={() => {
                    setRecords((previous) => previous.filter((item) => item.id !== record.id));
                    toast.info("URL removed.");
                  }}
                >
                  <XIcon />
                </Button>
              </div>
            ))
          )}
        </Card>

        <div className="flex flex-col gap-5">
          <Card className="p-5">
            <div className="mb-4 flex items-center gap-2 text-[13.5px] font-semibold">
              <GlobeIcon className="size-4 text-accent-fg" />
              Caddy virtual hosts
            </div>
            <div className="mb-4 rounded-xl border border-line bg-surface2 p-4">
              <StatusPill tone={caddy ? "ok" : "warn"} live={caddy}>
                Caddy {caddy ? "running" : "stopped"}
              </StatusPill>
              <div className="mt-2 font-mono text-[11.5px] text-mute">
                {domains.length} HTTPS hosts with <code>tls internal</code>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              {domains.length === 0 ? (
                <p className="text-[11.5px] text-mute">
                  Enable HTTPS on a site and start Caddy from the Sites tab.
                </p>
              ) : (
                domains.map((domain) => (
                  <button
                    key={domain}
                    type="button"
                    onClick={() => void open(`https://${domain}`)}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left font-mono text-[11.5px] transition hover:bg-surface3"
                  >
                    <span className="size-1.5 rounded-full bg-ok" />
                    <span className="truncate">{domain}</span>
                    <ExternalLinkIcon className="ml-auto size-3 text-mute" />
                  </button>
                ))
              )}
            </div>
          </Card>

          <Card className="p-5 text-[11.5px] leading-relaxed text-mute">
            Public tunnels (shareable URLs) require an external provider.
            Lair does not simulate an account or issue fake URLs; only the real
            hosts served by Caddy on this machine are shown here.
          </Card>
        </div>
      </div>
    </>
  );
}
