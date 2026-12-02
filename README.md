# Lair — Interfaz gráfica de devenv

Panel de control estilo Laravel Herd para desarrollo local (Electron + React + TypeScript + Tailwind v4).
Administra PHP, Node, Composer, servicios (MySQL/MariaDB/PostgreSQL/Redis/Meilisearch/MinIO),
sites, bases de datos, certificados, terminal, backups, expose, dumps y correo.

Este repo se publica en GitHub y la app **recibe actualizaciones automáticas** desde los releases
de ese repo (electron-updater + GitHub Actions).

## Scripts

| Script | Qué hace |
|---|---|
| `npm run dev` | Dev: renderer en :3000 + webpack watch del main + Electron (electronmon) |
| `npm run build` | Build de producción de ambos procesos a `dist/` |
| `npm run sync:devenv` | Copia el binario `devenv` (desde `../devenv/dist`) a `resources/bin/` |
| `npm run package` | Build + instalador (NSIS / DMG / AppImage) |
| `npm run icons` | Regenera los iconos desde `resources/icon.svg` |

## Publicar una versión (recibe actualizaciones)

1. Compila el binario devenv del repo hermano (`cd ../devenv && ./build.sh`).
2. `npm run sync:devenv` (o pasa la ruta: `npm run sync:devenv -- ../devenv/dist/devenv-linux-amd64`).
3. Sube todo a GitHub (el workflow `release.yml` compila y empaqueta en los 3 SO al pushear un tag).
4. Crea un tag y un push:
   ```bash
   git tag v1.0.1
   git push origin v1.0.1
   ```
   GitHub Actions construye los instaladores (Windows NSIS, macOS DMG, Linux AppImage) y publica
   el release con los metadatos (`latest.yml`). La app detecta la versión nueva al arrancar
   (o con el botón "Buscar actualizaciones") y ofrece descargar/instalar.

> **Importante**: el `publish.owner` en `package.json` está como `TU-USUARIO`. Cámbialo por tu
> usuario/organización de GitHub antes del primer release.

## IPC con el proceso main

El renderer no tiene acceso a Node: se comunica con el main vía `contextBridge` (`window.lair`).

```ts
// Ejecutar devenv desde el renderer:
const res = await window.lair.run("devenv", ["version"]);
console.log(res.stdout); // "devenv 0.4.0 linux/amd64"

// Estado de actualización:
window.lair.onUpdate((state) => console.log(state)); // {status:"available", version}
await window.lair.checkForUpdates();
```

| Método | Qué hace |
|---|---|
| `run(command, args)` | Ejecuta `devenv` (empaquetado) o un script; devuelve `{ok, stdout, stderr, code}` |
| `checkForUpdates()` | Comprueba actualizaciones en GitHub |
| `onUpdate(cb)` | Suscripción a eventos de actualización (checking/available/downloading/...) |
| `platform` / `appVersion` | SO actual y versión de la app |

## Layout

- `src/main.ts` — proceso main: ventana frameless, IPC (`lair:run`, updates), autoUpdater.
- `src/preload.ts` — puente seguro `contextBridge` → `window.lair`.
- `src/renderer.tsx` — monta React (`src/App.tsx`).
- `src/pages/` — 13 pantallas (Sites, PHP, Node, Services, Databases, ...).
- `src/data/lair.ts` — **demo data** (aún no conectada a devenv; los botones "Install version"
  etc. muestran "not wired yet" hasta que se conecte el IPC con `window.lair.run`).
- `scripts/sync-devenv.js` — copia el binario devenv empaquetado en `resources/bin/`.

