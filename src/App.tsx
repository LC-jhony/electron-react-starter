import { useCallback, useEffect, useState } from "react";
import { BackdropGlow, Header } from "@/components/lair/Header";
import { CommandPalette } from "@/components/lair/CommandPalette";
import { Sidebar } from "@/components/lair/Sidebar";
import { BackupsPage } from "@/pages/BackupsPage";
import { CertificatesPage } from "@/pages/CertificatesPage";
import { DatabasesPage } from "@/pages/DatabasesPage";
import { DumpsPage } from "@/pages/DumpsPage";
import { ExposePage } from "@/pages/ExposePage";
import { GeneralPage } from "@/pages/GeneralPage";
import { LogsPage } from "@/pages/LogsPage";
import { MailPage } from "@/pages/MailPage";
import { NodePage } from "@/pages/NodePage";
import { NewSitePage } from "@/pages/NewSitePage";
import { PhpPage } from "@/pages/PhpPage";
import { ServicesPage } from "@/pages/ServicesPage";
import { SitesPage } from "@/pages/SitesPage";
import { TerminalPage } from "@/pages/TerminalPage";
import {
  installedServices,
  installedServicesFromLairStatus,
} from "@/data/catalog";
import { type NavPage, type Service } from "@/data/lair";

function PageContent({
  page,
  services,
  onToggleService,
  onOpenTerminal,
  terminalSite,
  onSetAllServices,
  onRemoveService,
  onInstalled,
  onNavigate,
  onNewSite,
}: {
  page: NavPage;
  services: Service[];
  onToggleService: (id: string) => void;
  onOpenTerminal: (site: string) => void;
  terminalSite: string;
  onSetAllServices: (status: "running" | "stopped") => void;
  onRemoveService: (id: string) => void;
  onInstalled: () => void;
  onNavigate: (page: NavPage) => void;
  onNewSite: () => void;
}) {
  switch (page) {
    case "sites":
      return (
        <SitesPage onOpenTerminal={onOpenTerminal} onNewSite={onNewSite} />
      );
    case "services":
      return (
        <ServicesPage
          services={services}
          onToggle={onToggleService}
          onSetAll={onSetAllServices}
          onRemove={onRemoveService}
          onInstalled={onInstalled}
        />
      );
    case "php":
      return <PhpPage />;
    case "general":
      return <GeneralPage />;
    case "logs":
      return <LogsPage />;
    case "node":
      return <NodePage />;
    case "databases":
      return <DatabasesPage onNavigate={onNavigate} />;
    case "certificates":
      return <CertificatesPage />;
    case "terminal":
      return <TerminalPage initialSite={terminalSite} />;
    case "backups":
      return <BackupsPage />;
    case "expose":
      return <ExposePage />;
    case "dumps":
      return <DumpsPage />;
    case "mail":
      return <MailPage />;
    default:
      return (
        <SitesPage onOpenTerminal={onOpenTerminal} onNewSite={onNewSite} />
      );
  }
}

export default function App() {
  const [page, setPage] = useState<NavPage>("sites");
  const [services, setServices] = useState<Service[]>([]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [terminalSite, setTerminalSite] = useState("");
  const [newSiteOpen, setNewSiteOpen] = useState(false);

  const running = services.filter((service) => service.status === "running").length;

  const toggleService = (id: string) => {
    setServices((prev) =>
      prev.map((service) =>
        service.id === id
          ? {
              ...service,
              status: service.status === "running" ? "stopped" : "running",
              startedAt: service.status === "running" ? 0 : Date.now(),
            }
          : service,
      ),
    );
  };

  const setAllServices = (status: "running" | "stopped") => {
    setServices((prev) =>
      prev.map((service) => ({
        ...service,
        status,
        startedAt: status === "running" ? Date.now() : 0,
      })),
    );
  };

  const removeService = (id: string) => {
    setServices((prev) => prev.filter((service) => service.id !== id));
  };

  const refreshServices = useCallback(async () => {
    const next = new Map<string, Service>();
    try {
      const tools = await window.lair.devenv.installed();
      for (const service of installedServices(tools)) next.set(service.id, service);
    } catch {
      // Keep whatever the CLI reports below.
    }
    try {
      const status = await window.lair.run("lair", ["status", "--json"]);
      if (status.ok) {
        for (const service of installedServicesFromLairStatus(status.stdout)) {
          next.set(service.id, service);
        }
      }
    } catch {
      // Keep the devenv-derived list.
    }
    setServices((previous) =>
      [...next.values()].map((service) => {
        const old = previous.find((item) => item.id === service.id);
        return old
          ? { ...service, status: old.status, startedAt: old.startedAt }
          : service;
      }),
    );
  }, []);

  useEffect(() => {
    void refreshServices();
  }, [refreshServices]);

  useEffect(() => {
    void window.lair.services.report(
      services.map((service) => ({
        id: service.id,
        type: service.type,
        status: service.status,
      })),
    );
  }, [services]);

  return (
    <div className="relative flex h-screen overflow-hidden bg-background text-foreground">
      <BackdropGlow />

      <div className="relative z-10 flex h-full w-full">
        <Sidebar
          page={page}
          onNavigate={setPage}
          running={running}
          total={services.length}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <Header
            page={page}
            running={running}
            total={services.length}
            onNavigate={setPage}
            onOpenPalette={() => setPaletteOpen(true)}
          />

          <main className="scrollbar-thin flex-1 overflow-y-auto">
            <div key={page} className="page-in mx-auto max-w-[1280px] px-5 py-7 lg:px-9">
              {newSiteOpen ? (
                <NewSitePage
                  onBack={() => setNewSiteOpen(false)}
                  onDone={() => setNewSiteOpen(false)}
                />
              ) : (
                <PageContent
                  page={page}
                  services={services}
                  onToggleService={toggleService}
                  onOpenTerminal={(site) => {
                    setTerminalSite(site);
                    setPage("terminal");
                  }}
                  terminalSite={terminalSite}
                  onSetAllServices={setAllServices}
                  onRemoveService={removeService}
                  onInstalled={() => void refreshServices()}
                  onNavigate={setPage}
                  onNewSite={() => setNewSiteOpen(true)}
                />
              )}
            </div>
          </main>
        </div>
      </div>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        onNavigate={setPage}
      />
    </div>
  );
}
