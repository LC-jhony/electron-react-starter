# Lair — devenv desktop UI

A Laravel-Herd-style control panel for local development (Electron + React + TypeScript + Tailwind CSS v4).
It manages PHP, Node, Composer, services, sites, databases, certificates, terminal, backups, expose,
dumps, mail and logs. The UI is English-only and starts with real data: no demo records are rendered.

The app receives automatic updates from the GitHub releases of this repository
(`electron-updater` + GitHub Actions).

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Dev entry point: renderer on :3000, webpack `--watch` for main, Electron via `electronmon` |
| `npm run build` | Production build of both processes into `dist/` |
| `npm run sync:devenv` | Copy `devenv` and `caddy` into `resources/bin/` |
| `npm run sync:lair` | Build/copy the Go `lair` CLI into `resources/bin/lair` |
| `npm run package` | `sync:devenv` + `sync:lair` + `build` + electron-builder (NSIS / DMG / AppImage) |
| `npm run icons` | Regenerate icons from the SVG geometry |
| `npx tsc --noEmit` | Type check |

## First run

The installer window appears before the main window. It prepares the `lair` CLI (`lair install`),
creates `~/Lair`, and installs Caddy, PHP, Composer and Node from the signed devenv catalog.
The command finishes by opening Lair and stores `installerDone` in settings, so the wizard is shown
only once. It can be reopened from within the app if needed.

## Creating a Laravel site

**Sites → New site** opens a full page (not a dialog):

- Validates the site name and checks for duplicates.
- Puts the parent folder under the user's home (`~/Lair` by default).
- Selects a stack, database driver, Node manager and testing framework.
- Shows the installed environment (PHP, Node, Composer, Laravel installer) and which database
  services are actually available; missing drivers are disabled.
- Runs `lair new <name>` through the main process, streams progress lines, then registers the site
  in settings and reloads Caddy when it is running.

The reference flow comes from the Go project in `~/Descargas/lair_0000000-main`: the TUI palette
entry `Create new Laravel project`, `openProjectForm()`, `daemon.ActionProject` and
`engine.createProject()`.

## Background status

A system-tray icon hosts the status surface. Clicking it rebuilds a compact dropdown with PHP,
Node, Composer, the active service, Caddy, running services, sites, Lair RAM and available updates,
plus actions: **Open Lair**, **Check for tool updates**, **Refresh status** and **Quit**.

## Main-process bridge

The renderer has no Node access. `src/preload.ts` exposes `window.lair` via `contextBridge`;
types live in `src/global.d.ts`.

| Area | Methods |
|---|---|
| Commands | `run(command, args, nodeVersion?, cwd?)` for `devenv`, `lair` and packaged scripts |
| Updates | `checkForUpdates()`, `onUpdate(cb)`, `updates.check()`, `updates.onState(cb)` |
| devenv | `version()`, `available()`, `installed()`, `install()`, `uninstall()`, `setup()`, `onInstallProgress()` |
| Caddy | `start()`, `stop()`, `status()`, `certificates()`, `reload()`, `trustCa()`, `regenerateCa()` |
| Runtime | `runtime.events()`, `runtime.push()`, `runtime.clear()`, `mail.*`, `backups.*`, `metrics()` |
| Projects | `project.create()`, `project.onProgress()`, `services.report()`, `services.get()` |
| Settings | `settings.read()`, `settings.write()`, `pickFolder()`, `reveal()` |

## Signed manifests

`src/lib/devenv.ts` downloads `manifest[-channel].json`, `.sig` and `manifest.pub` from the stable
`manifests` branch of devenv (the default base; `LAIR_MANIFEST_BASE` overrides it) and asks the
packaged binary to verify the signature before reading any entry. Do not point it at
`releases/latest/download`: that can resolve to a tool release without manifest assets.
Assets are downloaded, checked with `sha256`, unpacked into `userData/tools/<pkg>/<version>` and
recorded in `userData/devenv/state.json`. Override the manifest base with `LAIR_MANIFEST_BASE`.
While the upstream repo does not publish manifests, the UI shows an explicit error instead of fake data.

## Layout

- `src/main.ts` — main process: frameless window, tray menu, IPC, Caddy, SMTP, autoUpdater.
- `src/lib/devenv.ts` — signed-manifest client and installer.
- `src/lib/runtime.ts` — runtime events, SMTP inbox, backups and settings.
- `src/preload.ts` — `contextBridge` → `window.lair`.
- `src/renderer.tsx` — React root and global providers.
- `src/App.tsx` — page routing and services state.
- `src/pages/` — one file per screen, including `NewSitePage` and `InstallerPage`.
- `scripts/sync-devenv.js`, `scripts/sync-lair.js` — packaged binaries.

## Releasing

1. Update the Go `lair` binary source if needed, then run `npm run sync:lair`.
2. `npm run sync:devenv`.
3. Push a `v*` tag; `.github/workflows/release.yml` builds NSIS/DMG/AppImage and publishes the release.
4. `build.publish` points at `LC-jhony/lair`; change `owner`/`repo` if you fork the project.

> Packaging on Windows requires Visual Studio build tools and an administrator terminal the first time.
