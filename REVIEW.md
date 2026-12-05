# Lair UI review — 2026-12-04

Scope: `/home/jhony/Lair/lair` (Electron + React 19 + TypeScript + Tailwind CSS v4 + webpack).
This document records the current architecture, verified behavior and known limitations. It is
written in English, like the UI and the rest of the documentation.

## What it is

A Laravel-Herd-style local development control panel. Screens: Sites, New site, PHP, Node,
Services, Databases, Certificates, Terminal, Backups, Expose, Dumps, Mail, Logs and General.
A first-run installer window prepares the machine before the main window opens.

## Verified state

| Check | Result |
|---|---|
| `npx tsc --noEmit` | 0 errors in strict mode |
| `npm run build` | Both bundles compile; only bundle-size warnings |
| `npm run sync:lair` | Go `lair` CLI builds into `resources/bin/lair` |
| `npm run package` | Linux AppImage builds successfully |
| CDP walkthrough | All screens open with no runtime exceptions |
| Laravel creation | `lair new prueba-lair-cd …` completed and registered a `.test` host |

## Architecture

- `src/main.ts` → `webpack.main.js` → `dist/main/bundle.js`: main process, frameless window, tray
  menu, IPC handlers, Caddy supervisor, SMTP capture, autoUpdater.
- `src/renderer.tsx` → `webpack.renderer.js` → `dist/renderer/`: React root, global providers and
  conditional installer route (`?installer=1`).
- `src/lib/devenv.ts`: signed-manifest verification, downloads, installs, version checks.
- `src/lib/runtime.ts`: runtime events, captured mail, backups and persisted settings.
- `src/data/lair.ts`: shared types, navigation metadata and static tool catalogs. No demo records
  are rendered by the UI.

## Key behaviors

- **No demo data.** Sites, services, databases, mail, logs and metrics come from real APIs or
  `userData` settings. Empty states are shown when no data exists.
- **Signed catalog first.** devenv assets are installed only after `devenv release verify` succeeds
  and `sha256` matches. When the catalog is missing, the UI reports the error.
- **Caddy owns TLS.** `.test` hosts use `tls internal`; certificates and trust are read from the
  Caddy data directory. Per-certificate trust buttons were removed because trust is CA-wide.
- **New site is a full page.** It validates input, lists only installed database services, streams
  `lair new` progress, registers the site and reloads Caddy.
- **Tray menu is the status surface.** It compactly shows PHP, Node, Composer, active service,
  Caddy, service counts, sites, RAM and updates. There is no second floating window.

## Known limitations

- The upstream devenv GitHub release currently returns HTTP 404 for `manifest.json`; installs from
  devenv stay disabled with an explicit message until that catalog is published.
- Public tunnels require an external provider; Expose shows only real Caddy-served local hosts.
- `launch at login` and `menu bar` are saved preferences; native OS integration is not wired.
- electron-builder 26.15.3 rejects `desktopName` in the schema, so `WM_CLASS` association with the
  bundled `.desktop` file is not enforced. The AppImage and its icon still build correctly.
- The Go CLI logs a few Spanish stage strings; `projectPhase()` matches them but emits English
  labels to the UI.

## Conventions

- All new user-facing text, comments and docs must be in English.
- New main↔renderer channels go through `preload.ts` and `global.d.ts`, never through
  `nodeIntegration`.
- Webpack configs are CommonJS; package.json has no `"type"` field.
- Console-style surfaces intentionally use inline dark hex colors instead of theme tokens.
