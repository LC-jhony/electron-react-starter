import { createRoot } from "react-dom/client";
import { ThemeProvider } from "next-themes";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import App from "./App";
import { InstallerApp } from "./pages/InstallerPage";
import { ToolUpdateNotifier } from "./components/lair/ToolUpdateNotifier";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./styles/global.css";

const root = createRoot(document.getElementById("root") as HTMLElement);
root.render(
  <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
    <TooltipProvider>
      {new URLSearchParams(window.location.search).has("installer") ? (
        <InstallerApp />
      ) : (
        <App />
      )}
      <ToolUpdateNotifier />
      <Toaster />
    </TooltipProvider>
  </ThemeProvider>,
);
