declare module "*.css";

// API expuesta por src/preload.ts mediante contextBridge (window.lair).
interface LairRunResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  code: number | null;
}

type LairUpdateState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "available"; version: string }
  | { status: "not-available" }
  | { status: "downloading"; percent: number }
  | { status: "downloaded"; version: string }
  | { status: "error"; message: string };

interface Window {
  lair: {
    run(command: string, args?: string[]): Promise<LairRunResult>;
    platform: string;
    appVersion: string;
    checkForUpdates(): Promise<void>;
    onUpdate(callback: (state: LairUpdateState) => void): () => void;
  };
}

