import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

const STACKS = ["blade", "react", "vue", "svelte", "livewire"];
const DATABASES = ["sqlite", "mysql", "mariadb", "pgsql", "sqlsrv"];
const NODE_MANAGERS = ["npm", "pnpm", "bun", "yarn", "none"];

type Form = {
  name: string;
  parent: string;
  stack: string;
  database: string;
  nodeManager: string;
  secure: boolean;
  createDb: boolean;
  startService: boolean;
  git: boolean;
  dbPassword: string;
};

const DEFAULTS: Form = {
  name: "",
  parent: "~/Lair",
  stack: "blade",
  database: "sqlite",
  nodeManager: "npm",
  secure: false,
  createDb: true,
  startService: true,
  git: true,
  dbPassword: "",
};

export function NewProjectDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (site: { name: string; path: string; https: boolean }) => void;
}) {
  const [form, setForm] = useState<Form>(DEFAULTS);
  const [availableDatabases, setAvailableDatabases] = useState(DATABASES);
  const [laravelInfo, setLaravelInfo] = useState("");
  const [progress, setProgress] = useState<LairProjectProgress | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!open) return;
    void (async () => {
      const result = await window.lair.run("lair", ["project", "info"]);
      const text = `${result.stdout}\n${result.stderr}`;
      if (!result.ok) {
        setLaravelInfo("lair unavailable. Run npm run sync:lair.");
        return;
      }
      // Match the Go CLI output; render English labels only.
      const parent = /Carpeta de proyectos:\s*(.+)/i.exec(text)?.[1]?.trim();
      const dbLine = /Bases de datos:\s*(.+)/i.exec(text)?.[1];
      // The Go CLI still prints Spanish labels; match its text, show English in the UI.
      const installed = /Instalador Laravel:\s*(.+)/i.exec(text)?.[1]?.trim();
      setForm((previous) => ({ ...previous, parent: parent || previous.parent }));
      if (dbLine) {
        const items = dbLine
          .split(",")
          .map((item) => item.trim())
          .filter((item) => DATABASES.includes(item));
        if (items.length) setAvailableDatabases(items);
      }
      setLaravelInfo(installed ? `Laravel installer: ${installed}` : "");
    })();
  }, [open]);

  const update = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  const create = async () => {
    const name = form.name.trim();
    if (!/^[a-z0-9][a-z0-9._-]*$/.test(name)) {
      toast.error("Invalid name: use lowercase letters, digits and dashes.");
      return;
    }
    setCreating(true);
    setProgress(null);
    const unsubscribe = window.lair.project.onProgress(setProgress);
    try {
      const result = await window.lair.project.create({
        ...form,
        name,
        dbName: `${name.replace(/-/g, "_")}_dev`,
      });
      if (!result.ok) {
        toast.error(result.error ?? "No se pudo crear el proyecto.");
      } else {
        toast.success(`Project ${name} created.`);
        onCreated({ name, path: result.path ?? form.parent, https: form.secure });
        onOpenChange(false);
        setForm(DEFAULTS);
      }
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "No se pudo crear el proyecto.");
    } finally {
      unsubscribe();
      setCreating(false);
      setProgress(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>New Laravel site</DialogTitle>
          <DialogDescription>
            {laravelInfo ||
              "Creates a Laravel project with the official installer and registers it as a .test site."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="project-name">Project / site name</Label>
            <Input
              id="project-name"
              value={form.name}
              onChange={(event) => update("name", event.target.value)}
              placeholder="mi-proyecto"
              className="font-mono"
              disabled={creating}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="project-parent">Parent folder</Label>
            <Input
              id="project-parent"
              value={form.parent}
              onChange={(event) => update("parent", event.target.value)}
              className="font-mono text-[12px]"
              disabled={creating}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label>Stack</Label>
              <Select
                value={form.stack}
                onValueChange={(value) => update("stack", String(value ?? "blade"))}
                items={Object.fromEntries(STACKS.map((item) => [item, item]))}
              >
                <SelectTrigger aria-label="Stack">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {STACKS.map((item) => (
                      <SelectItem key={item} value={item}>
                        {item}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label>Database</Label>
              <Select
                value={form.database}
                onValueChange={(value) => update("database", String(value ?? "sqlite"))}
                items={Object.fromEntries(availableDatabases.map((item) => [item, item]))}
              >
                <SelectTrigger aria-label="Database">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {availableDatabases.map((item) => (
                      <SelectItem key={item} value={item}>
                        {item}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label>Node manager</Label>
              <Select
                value={form.nodeManager}
                onValueChange={(value) => update("nodeManager", String(value ?? "npm"))}
                items={Object.fromEntries(NODE_MANAGERS.map((item) => [item, item]))}
              >
                <SelectTrigger aria-label="Node manager">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {NODE_MANAGERS.map((item) => (
                      <SelectItem key={item} value={item}>
                        {item}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            {form.database !== "sqlite" && form.createDb ? (
              <div className="grid gap-1.5">
                <Label htmlFor="db-password">Database password</Label>
                <Input
                  id="db-password"
                  type="password"
                  value={form.dbPassword}
                  onChange={(event) => update("dbPassword", event.target.value)}
                  disabled={creating}
                />
              </div>
            ) : null}
          </div>
          <div className="flex flex-col gap-1 rounded-xl border border-line bg-surface2 px-3 py-1">
            {(
              [
                ["secure", "Issue HTTPS certificate", "Caddy usa tls internal para el sitio"],
                ["createDb", "Create the database", "Only applies to SQL engines"],
                ["startService", "Start the database service", "If it is stopped"],
                ["git", "Initialize Git", "git init en el proyecto"],
              ] as const
            ).map(([key, label, description], index) => (
              <div key={key} className={cn("flex items-center justify-between gap-3 py-2.5", index > 0 && "border-t border-line")}>
                <div>
                  <div className="text-[12.5px] font-medium">{label}</div>
                  <div className="text-[11px] text-mute">{description}</div>
                </div>
                <Switch
                  checked={form[key]}
                  onCheckedChange={(checked) => update(key, checked)}
                  disabled={creating}
                />
              </div>
            ))}
          </div>
          {progress ? (
            <div className="rounded-lg border border-line p-3">
              <div className="mb-1 flex justify-between font-mono text-[10.5px] text-mute">
                <span className="truncate">{progress.phase}</span>
                <span>{progress.percent}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface3">
                <div
                  className="h-full rounded-full bg-accent-fg"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
              <div className="mt-1 truncate font-mono text-[10px] text-mute">
                {progress.detail}
              </div>
            </div>
          ) : null}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" disabled={creating} onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button disabled={creating || !form.name.trim()} onClick={() => void create()}>
            {creating ? <Loader2Icon className="animate-spin" data-icon="inline-start" /> : null}
            {creating ? "Creating…" : "Create project"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
