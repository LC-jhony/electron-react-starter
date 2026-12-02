import { useState } from "react";
import { toast } from "sonner";
import {
  DownloadIcon,
  LandmarkIcon,
  PlusIcon,
  RotateCwIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  ShieldOffIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/lair/PageHeader";
import { StatusBadge } from "@/components/lair/StatusBadge";
import { certificateAuthority, certificates as initialCertificates } from "@/data/lair";
import { cn } from "@/lib/utils";

export function CertificatesPage() {
  const [list, setList] = useState(initialCertificates);
  const [caTrusted, setCaTrusted] = useState(certificateAuthority.trusted);

  const trusted = list.filter((item) => item.status === "trusted").length;

  return (
    <>
      <PageHeader
        eyebrow="Security"
        title="Certificates"
        description="Manage SSL/TLS certificates and the local Certificate Authority used to sign them."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => toast.info("Regenerating all certificates…")}
            >
              <RotateCwIcon data-icon="inline-start" />
              Regenerate all
            </Button>
            <Button onClick={() => toast.info("Certificate wizard is not wired yet.")}>
              <PlusIcon data-icon="inline-start" />
              New certificate
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-5 md:grid-cols-[1fr_340px]">
        <Card className="gap-0 overflow-hidden p-0">
          <div className="flex items-center gap-2 border-b border-line px-5 py-3.5">
            <span className="flex items-center gap-2 text-[13.5px] font-semibold">
              <ShieldCheckIcon className="size-4 text-accent-fg" />
              Site certificates
            </span>
            <span className="font-mono text-[11px] text-mute">{list.length} total</span>
          </div>
          {list.map((certificate) => {
            const isTrusted = certificate.status === "trusted";
            return (
              <div
                key={certificate.id}
                className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4 transition last:border-0 hover:bg-surface2"
              >
                <span
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-[10px]",
                    isTrusted ? "bg-ok/10 text-ok" : "bg-warn/10 text-warn",
                  )}
                >
                  {isTrusted ? (
                    <ShieldCheckIcon className="size-4" />
                  ) : (
                    <ShieldAlertIcon className="size-4" />
                  )}
                </span>
                <div className="min-w-[200px] flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[13px] font-semibold">
                    {certificate.domain}
                    {isTrusted ? (
                      <StatusBadge tone="ok">Trusted</StatusBadge>
                    ) : (
                      <StatusBadge tone="warn">Untrusted</StatusBadge>
                    )}
                    {certificate.auto ? (
                      <StatusBadge tone="info">Auto-renew</StatusBadge>
                    ) : null}
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-mute">
                    {certificate.issuer} · expires {certificate.expires}
                  </div>
                </div>
                <div className="ml-auto flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setList((prev) =>
                        prev.map((item) =>
                          item.id === certificate.id
                            ? {
                                ...item,
                                status: isTrusted ? "untrusted" : "trusted",
                              }
                            : item,
                        ),
                      );
                      toast.success(
                        `Certificate ${isTrusted ? "untrusted" : "trusted"}.`,
                      );
                    }}
                  >
                    {isTrusted ? "Untrust" : "Trust"}
                  </Button>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label={`Regenerate ${certificate.domain}`}
                    onClick={() => toast.info("Regenerating…")}
                  >
                    <RotateCwIcon />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Download ${certificate.domain}`}
                    onClick={() => toast.info("Certificate downloaded.")}
                  >
                    <DownloadIcon />
                  </Button>
                </div>
              </div>
            );
          })}
          <div className="flex items-center gap-2 bg-surface2 px-5 py-3 text-[11.5px] text-mute">
            <ShieldCheckIcon className="size-3.5" />
            {trusted} of {list.length} certificates trusted by the system keychain
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center gap-2 text-[13.5px] font-semibold">
            <LandmarkIcon className="size-4 text-pro" />
            Lair Local CA
          </div>
          <div
            className={cn(
              "mb-4 rounded-xl border p-4",
              caTrusted ? "border-ok/25 bg-ok/8" : "border-warn/25 bg-warn/8",
            )}
          >
            <div className="mb-1.5 flex items-center gap-2">
              {caTrusted ? (
                <ShieldCheckIcon className="size-4 text-ok" />
              ) : (
                <ShieldAlertIcon className="size-4 text-warn" />
              )}
              <span
                className={cn(
                  "text-[13px] font-bold",
                  caTrusted ? "text-ok" : "text-warn",
                )}
              >
                {caTrusted ? "Trusted in system" : "Not trusted"}
              </span>
            </div>
            <div className="font-mono text-[11.5px] text-ink2">
              {certificateAuthority.name}
            </div>
            <div className="mt-1 text-[11px] text-mute">
              Expires {certificateAuthority.expires}
            </div>
          </div>
          <div className="mb-3 font-mono text-[11.5px] text-mute">
            {certificateAuthority.fingerprint}
          </div>
          <div className="flex gap-2">
            <Button
              variant={caTrusted ? "outline" : "default"}
              className="flex-1"
              onClick={() => {
                setCaTrusted(!caTrusted);
                toast.success(`CA ${caTrusted ? "untrusted" : "trusted"}.`);
              }}
            >
              {caTrusted ? (
                <ShieldOffIcon data-icon="inline-start" />
              ) : (
                <ShieldCheckIcon data-icon="inline-start" />
              )}
              {caTrusted ? "Untrust CA" : "Trust CA"}
            </Button>
            <Button
              variant="outline"
              size="icon"
              aria-label="Download CA certificate"
              onClick={() => toast.info("CA certificate downloaded.")}
            >
              <DownloadIcon />
            </Button>
          </div>
        </Card>
      </div>
    </>
  );
}
