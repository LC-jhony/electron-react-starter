# Revisión de la interfaz Lair — 2026-12-02

Revisión del proyecto `/home/jhony/Lair/lair` (Electron + React 19 + TypeScript + Tailwind v4, webpack).
**No se modificó código.** Este documento registra el estado y los hallazgos para decidir la
integración con `devenv` (el publicador de binarios en `/home/jhony/Lair/devenv`).

## Qué es

Panel de control estilo Laravel Herd para desarrollo local: Sites, PHP, Node, Services
(MySQL/MariaDB/PostgreSQL/Redis/Meilisearch/MinIO), Databases (editor SQL + ERD), Certificates,
Terminal, Backups, Expose, Dumps, Mail y Logs. Diseño propio "Lair" sobre shadcn/ui (`base-nova`
+ Base UI). 13 pantallas implementadas, sin rutas placeholder.

## Estado de salud (verificado)

| Chequeo | Resultado |
|---|---|
| `npx tsc --noEmit` | ✅ 0 errores (strict) |
| `npm run build` | ✅ compila; solo warnings de tamaño de bundle (main 664 KiB, renderer 570 KiB) |
| `AGENTS.md` | ✅ muy completo: arquitectura, gotchas, convenciones |
| Git | ⚠️ 2 commits (starter + licencia); casi todo el código Lair sin commitear |

## Arquitectura

- `src/main.ts` → `webpack.main.js` → `dist/main/bundle.js` (proceso main de Electron, ventana frameless, tema, ciclo de vida).
- `src/renderer.tsx` → `webpack.renderer.js` → `dist/renderer/` (React: App.tsx + páginas + componentes).
- `src/data/lair.ts`: **todos los datos son demo** (services, sites, phpVersions, nodeVersions, logs, dumps, mail, dbConnections, certificates, backups).
- Sin test runner, linter ni formatter (deliberado, según AGENTS.md).

## Hallazgos clave

### 🔴 1. Todo es demo data — no hay backend real
Ningún botón ejecuta procesos reales: "Install version", "Start all", "Apply & restart PHP",
"Install service" → `toast("... is not wired yet")`. Aquí es donde entra `devenv`.

### 🔴 2. No hay canal main↔renderer (preload/IPC)
`nodeIntegration:false`, `contextIsolation:true`, **sin preload**. El renderer no puede ejecutar
comandos del sistema. Para administrar binarios con `devenv` hará falta:
- `src/preload.ts` con `contextBridge` → `window.lair.run(...)`.
- Handlers `ipcMain.handle("devenv:*", ...)` en `main.ts`.
- Tipos de `window.lair` en `global.d.ts`.

### 🟠 3. Datos duplicados con devenv
`lair` hardcodea `phpVersions` (8.5.0, 8.4.14…) y `nodeVersions` (24.11.0, 22.21.1…). `devenv`
genera manifiestos con esas versiones. La interfaz debería leer los manifiestos/`versions.json`
de devenv para mostrar versiones reales sin tocar código cuando salga una nueva.

### 🟠 4. Tipos duplicados
`Service`, `Site`, `PhpVersion`… son tipos TS que deberían reflejar el contrato de datos de devenv
(packages, versions, canales). Conviene un contrato JSON común (devenv ya exporta
`versions.json`, manifiestos firmados y el comando `devenv release plan/check`).

### 🟢 5. Menores
- Port 3000 duplicado (main.ts + webpack.renderer.js) — documentado en AGENTS.md.
- Bundle grande: code-splitting por página posible, no urgente para desktop.
- La página General es la candidata natural para el dashboard de gestión de devenv.

## Camino de integración propuesto (a decidir)

1. **Preload + IPC**: `window.lair.run(devenv ...)` → ejecutar `devenv setup laravel-cli`,
   `devenv release plan`, `devenv release check` desde los botones reales.
2. **Contrato de datos**: tipos TS generados desde devenv; la interfaz consume los manifiestos
   (stable/beta/experimental) o `versions.json` para listar versiones instalables/instaladas.
3. **Gestión de binarios**: reemplazar el demo de `phpVersions`/`nodeVersions` por la salida de
   devenv, con estado por plataforma (Windows/macOS/Linux) y los scripts `packages/<tool>/`.
