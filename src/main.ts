import { app, BrowserWindow, ipcMain, nativeTheme, shell, Tray, Menu } from "electron";
import { autoUpdater } from "electron-updater";
import { spawn } from "child_process";
import fs from "fs";
import path from "path";

const env = process.env.NODE_ENV;
const OVERLAY_COLOR = "#00000000";
const OVERLAY_HEIGHT = 48;

const iconPath = path.join(app.getAppPath(), "resources", "icon.png");
const appIcon = fs.existsSync(iconPath) ? iconPath : undefined;

// Desactiva la descarga automática: bajamos el paquete solo tras confirmar con el usuario.
autoUpdater.autoDownload = false;

function sendUpdate(state: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send("lair:update:state", state);
  }
}

function setupUpdater(): void {
  autoUpdater.on("checking-for-update", () => sendUpdate({ status: "checking" }));
  autoUpdater.on("update-available", (info) =>
    sendUpdate({ status: "available", version: info.version }),
  );
  autoUpdater.on("update-not-available", () =>
    sendUpdate({ status: "not-available" }),
  );
  autoUpdater.on("download-progress", (p) =>
    sendUpdate({
      status: "downloading",
      percent: Math.round(p.percent),
    }),
  );
  autoUpdater.on("update-downloaded", (info) =>
    sendUpdate({ status: "downloaded", version: info.version }),
  );
  autoUpdater.on("error", (err) =>
    sendUpdate({ status: "error", message: err.message }),
  );

  ipcMain.handle("lair:update:check", () => autoUpdater.checkForUpdates());

  ipcMain.handle("lair:update:install", async () => {
    await autoUpdater.quitAndInstall();
    return true;
  });
}

function devenvPath(): string {
  const candidates = [
    path.join(process.resourcesPath, "bin", process.platform === "win32" ? "devenv.exe" : "devenv"),
    path.join(app.getAppPath(), "resources", "bin", process.platform === "win32" ? "devenv.exe" : "devenv"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return "";
}

function setupIpc(): void {
  // Ejecuta devenv (o un script) de forma segura: sin shell, con límite de salida.
  ipcMain.handle("lair:run", async (_event, command: string, args: string[]) => {
    if (typeof command !== "string" || command.trim() === "") {
      return { ok: false, stdout: "", stderr: "comando vacío", code: 1 };
    }
    if (!Array.isArray(args) || args.some((a) => typeof a !== "string")) {
      return { ok: false, stdout: "", stderr: "argumentos inválidos", code: 1 };
    }
    let bin = command;
    if (command === "devenv") {
      bin = devenvPath();
      if (!bin) {
        return {
          ok: false,
          stdout: "",
          stderr: "devenv no está empaquetado. Ejecuta npm run sync:devenv antes de empaquetar.",
          code: 1,
        };
      }
    }
    return new Promise((resolve) => {
      const child = spawn(bin, args, {
        env: process.env,
        windowsHide: true,
      });
      let stdout = "";
      let stderr = "";
      const MAX = 4 * 1024 * 1024; // 4 MiB por salida
      child.stdout.on("data", (chunk: Buffer) => {
        if (stdout.length < MAX) stdout += chunk.toString().slice(0, MAX - stdout.length);
      });
      child.stderr.on("data", (chunk: Buffer) => {
        if (stderr.length < MAX) stderr += chunk.toString().slice(0, MAX - stderr.length);
      });
      child.on("error", (err) =>
        resolve({ ok: false, stdout, stderr: err.message, code: 1 }),
      );
      child.on("close", (code) =>
        resolve({ ok: code === 0, stdout, stderr, code }),
      );
    });
  });
}

function applyOverlayTheme(win: BrowserWindow, dark: boolean): void {
  if (win.isDestroyed()) return;
  win.setTitleBarOverlay({
    color: OVERLAY_COLOR,
    symbolColor: dark ? "#ffffff" : "#18181b",
    height: OVERLAY_HEIGHT,
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1000,
    height: 700,
    show: false,
    autoHideMenuBar: true,
    ...(appIcon && process.platform !== "darwin" ? { icon: appIcon } : {}),
    titleBarStyle: "hidden",
    titleBarOverlay: {
      color: OVERLAY_COLOR,
      symbolColor: nativeTheme.shouldUseDarkColors ? "#ffffff" : "#18181b",
      height: OVERLAY_HEIGHT,
    },
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // Keeps the native window controls but hides the title text.
  win.on("page-title-updated", (event) => event.preventDefault());
  win.setTitle("");

  win.on("ready-to-show", () => win.show());

  win.webContents.on("did-finish-load", () => {
    applyOverlayTheme(win, nativeTheme.shouldUseDarkColors);
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  if (env === "development") {
    win.loadURL("http://localhost:3000");
    win.webContents.openDevTools();
  } else {
    win.loadFile(path.join(__dirname, "../renderer/index.html"));
  }

  // Create system tray icon
  const tray = new Tray(iconPath);
  const contextMenu = Menu.buildFromTemplate([
    { label: "Lair" },
    { type: "separator" },
    { label: "Mostrar", click: () => win.show() },
    { label: "Ocultar", click: () => win.hide() },
    { type: "separator" },
    { label: "Buscar actualizaciones", click: () => autoUpdater.checkForUpdates() },
    { type: "separator" },
    { label: "Salir", click: () => app.quit() },
  ]);
  tray.setToolTip("Lair - Panel de control de desarrollo");
  tray.setContextMenu(contextMenu);
}

nativeTheme.on("updated", () => {
  const dark = nativeTheme.shouldUseDarkColors;
  for (const win of BrowserWindow.getAllWindows()) {
    applyOverlayTheme(win, dark);
  }
});

app.whenReady().then(() => {
  if (process.platform === "win32") {
    app.setAppUserModelId("com.lair.app");
  }
  if (process.platform === "darwin" && appIcon) {
    app.dock?.setIcon(appIcon);
  }

  createWindow();
  setupIpc();
  setupUpdater();

  

  // En producción, comprueba actualizaciones al arrancar (después de mostrar la ventana).
  if (env !== "development") {
    setTimeout(() => autoUpdater.checkForUpdates(), 10_000);
  }

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

