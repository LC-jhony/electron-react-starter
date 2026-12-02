import { useState } from "react";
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
import { PhpPage } from "@/pages/PhpPage";
import { ServicesPage } from "@/pages/ServicesPage";
import { SitesPage } from "@/pages/SitesPage";
import { TerminalPage } from "@/pages/TerminalPage";
import {
  services as initialServices,
  type NavPage,
  type Service,
} from "@/data/lair";

function PageContent({
  page,
  services,
  onToggleService,
}: {
  page: NavPage;
  services: Service[];
  onToggleService: (id: string) => void;
}) {
  switch (page) {
    case "sites":
      return <SitesPage />;
    case "services":
      return <ServicesPage services={services} onToggle={onToggleService} />;
    case "php":
      return <PhpPage />;
    case "general":
      return <GeneralPage />;
    case "logs":
      return <LogsPage />;
    case "node":
      return <NodePage />;
    case "databases":
      return <DatabasesPage />;
    case "certificates":
      return <CertificatesPage />;
    case "terminal":
      return <TerminalPage />;
    case "backups":
      return <BackupsPage />;
    case "expose":
      return <ExposePage />;
    case "dumps":
      return <DumpsPage />;
    case "mail":
      return <MailPage />;
    default:
      return <SitesPage />;
  }
}

export default function App() {
  const [page, setPage] = useState<NavPage>("sites");
  const [services, setServices] = useState<Service[]>(initialServices);
  const [paletteOpen, setPaletteOpen] = useState(false);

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
              <PageContent
                page={page}
                services={services}
                onToggleService={toggleService}
              />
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
