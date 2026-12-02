// Preload: puente seguro entre el renderer (React) y el proceso main de Electron.
// Expone window.lair con: run (ejecutar devenv/scripts), platform, appVersion y
// suscripción a eventos de actualización.
import { contextBridge, ipcRenderer } from "electron";

export type RunResult = {
  ok: boolean;
  stdout: string;
  stderr: string;
  code: number | null;
};

export type UpdateState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "available"; version: string }
  | { status: "not-available" }
  | { status: "downloading"; percent: number }
  | { status: "downloaded"; version: string }
  | { status: "error"; message: string };

const api = {
  /** Ejecuta un comando devenv (o script) en el proceso main y devuelve su salida. */
  run: (command: string, args: string[] = []): Promise<RunResult> =>
    ipcRenderer.invoke("lair:run", command, args),

  platform: process.platform,
  appVersion: process.env.npm_package_version ?? "1.0.0",

  /** Comprueba actualizaciones; el progreso llega por onUpdate. */
  checkForUpdates: (): Promise<void> => ipcRenderer.invoke("lair:update:check"),

  onUpdate: (callback: (state: UpdateState) => void): (() => void) => {
    const listener = (_event: unknown, state: UpdateState) => callback(state);
    ipcRenderer.on("lair:update:state", listener);
    return () => ipcRenderer.removeListener("lair:update:state", listener);
  },
};

contextBridge.exposeInMainWorld("lair", api);

export type LairApi = typeof api;
