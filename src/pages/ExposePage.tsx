import { useState } from "react";
import { toast } from "sonner";
import { CopyIcon, Link2Icon, PlusIcon, ShieldIcon, UnlinkIcon, WifiIcon, XIcon } from "lucide-react";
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
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { PageHeader } from "@/components/lair/PageHeader";
import { StatusBadge, StatusPill } from "@/components/lair/StatusBadge";
import { exposeAccount, REGIONS, tunnelDefaults, type Tunnel } from "@/data/lair";
import { cn } from "@/lib/utils";

export function ExposePage() {
  const [connected, setConnected] = useState(exposeAccount.connected);
  const [region, setRegion] = useState<string>(exposeAccount.region);
  const [tunnels, setTunnels] = useState<Tunnel[]>(exposeAccount.tunnels);
  const [settings, setSettings] = useState(tunnelDefaults);

  return (
    <>
      <PageHeader
        eyebrow="Share"
        title="Expose"
        description="Secure tunnels that put any local site on the public internet."
      />

      <div className="grid items-start gap-5 md:grid-cols-[1fr_340px]">
        <Card className="gap-0 overflow-hidden p-0">
          <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
            <span className="flex items-center gap-2 text-[13.5px] font-semibold">
              <Link2Icon className="size-4 text-accent-fg" />
              Active tunnels
            </span>
            <Button
              size="sm"
              className="ml-auto"
              disabled={!connected}
              onClick={() => toast.info("Tunnel wizard is not wired yet.")}
            >
              <PlusIcon data-icon="inline-start" />
              New tunnel
            </Button>
          </div>

          {tunnels.length === 0 ? (
            <Empty className="border-0 py-14">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Link2Icon />
                </EmptyMedia>
                <EmptyTitle>No tunnels yet</EmptyTitle>
                <EmptyDescription>
                  Share a site to get a public HTTPS URL in seconds.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            tunnels.map((tunnel) => (
              <div
                key={tunnel.id}
                className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4 transition last:border-0 hover:bg-surface2"
              >
                <span
                  className={cn(
                    "size-2 shrink-0 rounded-full pulse-dot",
                    tunnel.status === "active" ? "bg-ok" : "bg-warn",
                  )}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[13px] font-semibold">
                    {tunnel.site}.test
                    {tunnel.password ? (
                      <StatusBadge tone="warn">Password</StatusBadge>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(tunnel.url);
                      toast.success("Copied to clipboard.");
                    }}
                    className="mt-1 flex max-w-full cursor-pointer items-center gap-1.5 font-mono text-[12px] text-info hover:underline"
                  >
                    <span className="truncate">{tunnel.url}</span>
                    <CopyIcon className="size-3 shrink-0" />
                  </button>
                </div>
                <span className="hidden font-mono text-[11.5px] text-mute sm:inline">
                  {tunnel.requests} requests
                </span>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    setTunnels((prev) => prev.filter((item) => item.id !== tunnel.id));
                    toast.warning("Tunnel stopped.");
                  }}
                >
                  <XIcon data-icon="inline-start" />
                  Stop
                </Button>
              </div>
            ))
          )}
        </Card>

        <div className="flex flex-col gap-5">
          <Card className="p-5">
            <div className="mb-4 flex items-center gap-2 text-[13.5px] font-semibold">
              <WifiIcon className="size-4 text-accent-fg" />
              Account
            </div>
            <div
              className={cn(
                "mb-4 rounded-xl border p-4",
                connected ? "border-ok/25 bg-ok/8" : "border-line bg-surface2",
              )}
            >
              <div className="mb-1.5 flex items-center gap-2">
                <span
                  className={cn(
                    "size-2.5 rounded-full",
                    connected ? "bg-ok pulse-dot" : "bg-mute",
                  )}
                />
                <span
                  className={cn(
                    "text-[13px] font-bold",
                    connected ? "text-ok" : "text-mute",
                  )}
                >
                  {connected ? "Connected" : "Disconnected"}
                </span>
              </div>
              <div className="text-[12px] text-ink2">{exposeAccount.email}</div>
            </div>

            <label className="mb-1.5 block text-[11px] font-semibold tracking-wider text-mute uppercase">
              Region
            </label>
            <Select value={region} onValueChange={(value) => setRegion(String(value))} items={REGIONS}>
              <SelectTrigger className="mb-3 w-full" aria-label="Region">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {Object.entries(REGIONS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>

            <Button
              variant={connected ? "outline" : "default"}
              className="w-full"
              onClick={() => {
                setConnected(!connected);
                toast.success(connected ? "Account disconnected." : "Account connected.");
              }}
            >
              {connected ? (
                <UnlinkIcon data-icon="inline-start" />
              ) : (
                <Link2Icon data-icon="inline-start" />
              )}
              {connected ? "Disconnect" : "Connect account"}
            </Button>
          </Card>

          <Card className="p-5">
            <div className="mb-2 flex items-center gap-2 text-[13.5px] font-semibold">
              <ShieldIcon className="size-4 text-accent-fg" />
              Tunnel defaults
            </div>
            {(
              [
                ["logging", "Request logging", "Capture incoming requests for inspection"],
                ["password", "Password protection", "Require credentials on new tunnels"],
                ["subdomains", "Custom subdomains", "Choose memorable tunnel names"],
              ] as const
            ).map(([key, label, description], index) => (
              <div key={key}>
                {index > 0 ? <Separator /> : null}
                <div className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <div className="text-[13px] font-medium">{label}</div>
                    <div className="mt-0.5 text-[11.5px] text-mute">{description}</div>
                  </div>
                  <Switch
                    checked={settings[key]}
                    onCheckedChange={(checked) =>
                      setSettings((prev) => ({ ...prev, [key]: checked }))
                    }
                  />
                </div>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </>
  );
}
