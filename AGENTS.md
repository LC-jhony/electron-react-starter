# AGENTS.md

Electron desktop app: React 19 + TypeScript + Tailwind CSS v4, bundled by two webpack configs. No template generator, no framework scaffolding tooling.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | The only normal dev entry point. Starts renderer dev server (port 3000), webpack `--watch` on the main process, and Electron via `electronmon`, coordinated by `concurrently` + `wait-on`. |
| `npm run build` | Production build of both processes into `dist/` |
| `npm run sync:devenv` | Copy `devenv` and `caddy` binaries into `resources/bin/` |
| `npm run sync:lair` | Build/copy the Go `lair` CLI into `resources/bin/lair` (`LAIR_SOURCE` overrides the source) |
| `npm run package` | `sync:devenv` + `sync:lair` + `build` + `electron-builder` installers into `build/` (NSIS / DMG / AppImage) |
| `npx tsc --noEmit` | Type check. There is **no** `typecheck` script. |
| `npm run dev:main` / `dev:renderer` / `build:main` / `build:renderer` | Individual halves when debugging one process |

No test runner, linter, or formatter is configured or installed. Do not add one unless asked; the absence is deliberate (`node_modules/.bin` has only `tsc` from the toolchain).

## Architecture

Two separate webpack builds, two targets, two output dirs:

- `src/main.ts` → `webpack/webpack.main.js` (`target: "electron-main"`) → `dist/main/bundle.js`. Referenced by `"main"` in package.json.
- `src/renderer.tsx` → `webpack/webpack.renderer.js` (`target: "web"`) → `dist/renderer/` (`renderer.js`, plus `index.html` from `public/index.html` via HtmlWebpackPlugin and `output.css` from MiniCssExtractPlugin).
- `src/renderer.tsx` mounts `src/App.tsx` into `#root` and is the only importer of `src/styles/global.css` (the Tailwind entry, which is just `@import "tailwindcss";`).

The main process chooses its load target from `process.env.NODE_ENV`: `development` loads `http://localhost:3000` and opens DevTools, anything else `loadFile(dist/renderer/index.html)`.

```
src/main.ts        Electron main process (frameless window, theme, lifecycle)
src/renderer.tsx   React root mount
src/App.tsx        UI entry
src/styles/global.css  Tailwind v4 entry point + shadcn/ui CSS variables
src/global.d.ts    ambient `declare module "*.css"` for CSS imports
src/lib/utils.ts   re-exports `cn` from the `cn` package
src/lib/devenv.ts  signed-manifest client: verify, download, install, version checks
src/lib/runtime.ts runtime events, captured SMTP inbox, backups, persisted settings
src/components/ui/ shadcn/ui components, added by the CLI (do not hand-write)
public/index.html  HTML template consumed by HtmlWebpackPlugin
webpack/           one config per process
components.json    shadcn/ui CLI config (style `base-nova`, Base UI, aliases `@/`)
```

This is a **desktop-only** app: the renderer is never served as a website and there is no SSR. Skip `"use client"` directives and Next.js/SSR guidance when touching components.

## Window chrome

The window is frameless with native controls: `titleBarStyle: "hidden"` + `titleBarOverlay` (transparent `#00000000`, `height: 48`, `symbolColor` following `nativeTheme.shouldUseDarkColors`) in `src/main.ts`. There is no `<title>` shown and no menu bar.

- **The sidebar runs the full window height; the header starts to its right.** `App.tsx` is a row: `Sidebar` (`h-full`, `w-[248px]`) next to a column of `Header` + scrolling `main`. The sidebar's brand block carries the drag region on the left half of the title bar band, the header carries it on the right.
- **The app header _is_ the title bar.** `Header` is `h-12` (48px) and matches `OVERLAY_HEIGHT` in `src/main.ts`; the OS draws the window buttons inside that band, on the right. Change both heights together or the buttons will straddle two rows.
- The header carries `[-webkit-app-region:drag]`, and the right-hand control cluster is wrapped in `[-webkit-app-region:no-drag]` so its buttons stay clickable. Nothing with `drag` receives clicks — never put a control outside the `no-drag` wrapper, and do not make the page body draggable.
- `pr-[140px]` on the header reserves the width of the three native window buttons. If the header's right cluster starts sliding under the OS buttons, adjust that padding.
- `page-title-updated` is prevented and `win.setTitle("")` is called, so `document.title`/the `<title>` in `public/index.html` never reaches the window title.
- `setWindowOpenHandler` denies popups and opens the URL with `shell.openExternal`. Renderer links with `target="_blank"` go to the system browser; there is no in-app new window.
- `nativeTheme.on("updated")` re-applies `setTitleBarOverlay` on all windows so control icons stay legible when the OS theme flips. Theme state reaches React through `next-themes` (`defaultTheme="system"`); main never sends an `aurora:theme` IPC.
- The reference snippet came from an electron-vite project: `@electron-toolkit/utils` (`is.dev`, `optimizer`, `electronApp`), `ELECTRON_RENDERER_URL`, the `resources/icon.png?asset` import and a `preload` were all dropped. Dev/prod is decided by `NODE_ENV`, and the renderer loads `http://localhost:3000` or `dist/renderer/index.html`. Do not reintroduce electron-vite-only imports.
- The window icon comes from `resources/icon.png` (`app.getAppPath()`), applied for Linux/Windows via `BrowserWindow` and for macOS via `app.dock.setIcon`. If the file is missing the option is skipped instead of crashing.

## App icons

`resources/icon.svg` is the source of truth: a `#FF2D20` square with a 128/512 corner radius and a white bold `L` (stem `168–216`, foot to `344`, `y 140–372`), matching the sidebar logo tile.

- `scripts/generate-icons.js` rasterizes that geometry with **plain Node** (manual SDF sampling + a hand-rolled PNG/zlib encoder) and writes `resources/icons/{16,24,32,48,64,128,256,512,1024}.png` plus `resources/icon.png`. No ImageMagick, sharp, or Electron needed — and no `electron` run, which previously hung in this headless environment.
- The geometry is duplicated in the script (it does not parse the SVG). Change both together, then run `npm run icons`.
- Output is RGBA with transparency outside the rounded square; keep that if you swap in a new mark.

## Gotchas

- **Running Electron outside `npm run dev` fails silently with a white window.** Without `NODE_ENV=development`, `main.ts` tries to `loadFile` `dist/renderer/index.html`, which only exists after `npm run build:renderer`. Use `npm run dev`, or build first and run with `NODE_ENV=production`.
- **Port 3000 is duplicated.** It appears in `src/main.ts` (`loadURL`) and in `webpack.renderer.js` (`devServer.port`). Changing it requires editing both.
- **TypeScript is pinned to 6 on purpose** (see README). TS 7 does not ship the compiler API that `ts-loader` needs. Do not bump it.
- **Tailwind v4 is CSS-first.** No `tailwind.config.js` exists and none is needed: config lives in CSS (`@import "tailwindcss"`, `@theme`, etc.) and PostCSS is wired through `postcss.config.js` → `@tailwindcss/postcss`.
- **CSS is only compiled from `src/styles`.** The renderer config's CSS rule has `include: path.resolve(__dirname, "../src/styles")`. A `.css` file imported from `src/App.tsx`'s directory or a component folder will not be processed by `css-loader`/PostCSS.
- **`electronmon` deliberately ignores `src/**`.** Its `patterns` in package.json are exclusions, so Electron restarts on changes to the *build output* written by `webpack --watch`, not on source edits. That is why main-process restarts work at all — do not "fix" it into watching `src`.
- **Renderer has no direct Node access.** `nodeIntegration: false` and `contextIsolation: true`; communication goes through `src/preload.ts`, which is exposed via `contextBridge` as `window.lair` (`src/global.d.ts` declares its types). The preload is a second webpack entry in `webpack.main.js` (`bundle` + `preload`), compiled to `dist/main/preload.js`; `main.ts` points `webPreferences.preload` at it. Any new main↔renderer channel must go through this bridge (IPC handlers in `main.ts`, methods in `preload.ts`, types in `global.d.ts`), never by enabling `nodeIntegration`.
- `output.clean: true` only on the renderer; `dist/main` is left in place between builds.
- `dist/` and `build/` are gitignored. A fresh checkout has no renderer bundle.
- Both webpack configs are CommonJS (`require`/`module.exports`) and package.json has no `"type"` field. New config files must stay CJS.
- **The app is named Lair.** `productName` and top-level `desktopName` in `package.json` are both `Lair`; `build.executableName` is `lair`. Electron derives its Linux app ID / `WM_CLASS` from top-level `desktopName`, so that is what the GNOME top bar shows. Keep `build.linux.syncDesktopName: true` so the generated `.desktop` file matches. The npm `name` stays `electron-react-starter` on purpose: Electron derives `app.getPath("userData")` from it, so changing it would move `settings.json`, the SMTP inbox and backups. Before shipping a fork, change `appId`, `productName`, `desktopName`, `executableName` and the `<title>` in `public/index.html` together.
- `npm run package` on Windows needs Visual Studio build tools and an administrator terminal the first time.
- **Icons live in `resources/`, not `build/`.** `build/` is the electron-builder *output* directory and is gitignored; `buildResources` points at `resources`, where `icon.png` (1024×1024) is what electron-builder converts to `.ico`/`.icns`/AppImage icons. Regenerate the whole set with `npm run icons`.
- **`npx electron .` aborts on Linux with a SUID sandbox error** unless the dev machine has `node_modules/electron/dist/chrome-sandbox` owned by root with mode 4755. For local verification use `npx electron . --no-sandbox`; it is an environment issue, not app code.
- **The shadcn CLI does not install `@base-ui/react`.** `shadcn add` writes files and reports "Created N files" without complaining, but every `base-nova` component imports `@base-ui/react/*`. After adding components, run `npm install @base-ui/react` if it is missing from `package.json`, or the build fails to resolve those imports.
- Tailwind v4 scans the project automatically (respecting `.gitignore`), so classes used in `src/components/ui` are picked up without `@source`. Classes that only exist inside `node_modules` are not.
- **The app self-updates via `electron-updater`.** `src/main.ts` wires `autoUpdater` (check on start in production, `lair:update:check` IPC, events pushed to the renderer as `lair:update:state`). Publishing config lives in the `build.publish` block of `package.json` (GitHub provider; `owner` is a placeholder `TU-USUARIO` — set it before shipping) and the release workflow is `.github/workflows/release.yml` (builds NSIS/DMG/AppImage on tag `v*` and publishes with electron-builder). `autoUpdater.autoDownload` is `false`: download only after the user confirms.
- **`devenv` is bundled as a resource, not installed.** `npm run sync:devenv` copies the binary from `../devenv/dist` into `resources/bin/` (gitignored, generated) and also copies `caddy` (from `../devenv/dist`, `~/.local/share/lair/bin`, `/usr/local/bin` or `PATH`; override with `CADDY_SOURCE`). `src/lib/devenv.ts` resolves binaries via `binPath()` (`process.resourcesPath/bin` packaged, `app.getAppPath()/resources/bin` in dev) and `window.lair.run("devenv", args)` executes them without a shell. Regenerate before `npm run package` whenever devenv or caddy changes.
- **devenv is the publisher; Lair is the client.** The packaged binary only exposes `release plan|manifest|decide|check|verify|keygen`, `setup <tool>` and `version` — it does not install toolchains. `src/lib/devenv.ts` is the client half: it fetches `manifest[-channel].json` + `.sig` + `manifest.pub` (`LAIR_MANIFEST_BASE`, default the devenv GitHub latest release), runs `devenv release verify -channel <canal>` before reading entries, then downloads each asset, checks `sha256`, unpacks it into `userData/tools/<pkg>/<version>` and records it in `userData/devenv/state.json`. IPC: `lair:devenv:{version,available,installed,install,uninstall,setup}`, mirrored in `preload.ts` as `window.lair.devenv` and typed in `global.d.ts`. The PHP and Node pages render their own version lists; `src/pages/InstallerPage.tsx` is the first-run essentials wizard.
- **Caddy serves the `.test` sites from the main process** (`lair:caddy:{start,stop,status,certificates,trust-ca,...}`). `buildCaddyfile` writes a global block (`admin localhost:2019`, storage under `userData/caddy/data`) plus one block per site whose root is the site's `public/` when present. Site names are normalized to `[a-z0-9-].test` and values are JSON-quoted, so paths with spaces cannot break the file. The config is validated with `caddy validate` before spawning, stderr is captured to report bind failures, and the child is killed on `before-quit`. Binding ports 80/443 needs privileges (setcap or root); the UI surfaces that error verbatim.
- **The Go `lair` CLI is bundled too.** `npm run sync:lair` compiles/copies it into `resources/bin/lair`; `lair:run` maps `command === "lair"` to `binPath("lair")`. `src/pages/NewSitePage.tsx` is a full page (not a dialog) that calls `lair:project:create` with `lair new <name>` and streams `lair:project:progress`. The CLI needs its own PHP/Composer setup (`lair install`), which the installer wizard performs.
- **The tray menu is the background status surface.** `refreshTrayMenu()` rebuilds the context menu with PHP, Node, Composer, active service, Caddy, service counts, sites, RAM and updates. There is no separate floating status window. Service state is reported from `App.tsx` through `lair:services:report` and read by the main process for the menu.
- **The UI is English-only.** User-facing strings, comments and documentation are written in English. The Go CLI still logs a few Spanish phrases; `projectPhase()` matches those literal strings but emits English progress labels.

## Conventions

- Paths in webpack configs resolve from `__dirname` (`webpack/`), so project-relative paths are `../<dir>`. Entry points are relative to the project root because webpack's `context` defaults to CWD.
- Component style: function components with default export (`App.tsx`), styling entirely through Tailwind utility classes in `className`; there is no CSS-module or styled-components setup.
- `tsconfig.json` is `strict`, `jsx: react-jsx` (no `React` import needed), `moduleResolution: "bundler"`, and includes only `src`.
- Styling uses semantic tokens (`bg-background`, `text-muted-foreground`, `border-border`), not raw palette classes like `bg-slate-900`. Dark mode is the `.dark` class on `<html>`, set by `next-themes` in `src/renderer.tsx`.

## UI layer (Lair design)

The interface is a port of a standalone HTML mock named Lair. Its palette is remapped onto the shadcn tokens in `src/styles/global.css`, so shadcn components inherit the look without per-component overrides.

```
src/components/lair/   app shell: Header, Sidebar, PageHeader, StatTile, StatusBadge, framework.ts, tones.ts
src/pages/             one file per screen: Sites, NewSite, Services, Databases, PHP, Node,
                       Certificates, Terminal, Backups, Expose, Dumps, Mail, Logs, General,
                       Installer (first-run setup)
src/data/lair.ts       types + PAGE_META / NAV_GROUPS for navigation; no demo records in the UI
src/App.tsx            page routing state + services state + NewSite full-page route
```

- **Two coral tokens, do not confuse them.** `--primary` (#FF2D20, fixed) is the button/fill color — use `bg-primary`. `--accent-fg` (#E02418 light, #FF6B60 dark) is for coral *text* and active nav/chips — use `text-accent-fg`. Using `text-primary` in dark mode renders the darker, wrong coral.
- Extra Lair tokens exist alongside the shadcn ones: `surface`, `surface2`, `surface3`, `line`, `line-strong`, `ink`, `ink2`, `mute`, plus status `ok` / `warn` / `bad` / `info` / `pro` and the `coral-50…900` scale. `bg-surface2` (raised panels), `bg-surface3` (hover), `border-line` and `text-mute` come from these; prefer them over shadcn's `muted`/`secondary` when porting the design markup.
- Status color pairs live in `src/components/lair/tones.ts` (`toneBadge`, `toneText`, `toneDot`, `toneTile`) and are consumed through `StatusBadge` / `StatusPill`. Add new tone usage there instead of inlining `bg-ok/10 text-ok` again.
- Fonts are local, not from Google: `@fontsource-variable/inter` + `@fontsource-variable/jetbrains-mono` are imported in `src/renderer.tsx`, and `--font-sans` / `--font-mono` point at `Inter Variable` / `JetBrains Mono Variable`. This only works because `webpack.renderer.js` includes `node_modules/@fontsource-variable` in the CSS rule and has an `asset/resource` rule for `woff2` — removing either breaks the build or silently drops the fonts.
- `DatabasesPage` is the most design-heavy screen: a SQL editor drawn as a transparent `textarea` layered over a scroll-synced `<pre>` (highlighting lives in `highlightSql`, not a library), a tab strip with its own query state and per-tab results, and an ERD canvas that positions table cards absolutely and draws relations as SVG cubic curves from the `x`/`y` coordinates in `dbSchemas`. The dark console colors (`#0C0B10`, `#17151D`, `#60A5FA`, `#FF6B60` caret) are inline styles on purpose — they are terminal colors, not theme tokens, and must stay dark in both app themes.
- All screens are implemented; there is no placeholder route. Sidebar counts come from real APIs (`settings`, `backups.list`, `caddy.certificates`, `runtime.events`, `mail.list`), not from demo data.
- `Header`'s ⌘K button opens `CommandPalette`, which also listens for ⌘/Ctrl+K globally; it uses the shadcn `Dialog` with `showCloseButton={false}` and overrides the centering transform (`top-[12vh] translate-y-0`) plus `sm:max-w-[560px]`. Forgetting the transform override clips the dialog at the top of the window.
- Console-style surfaces (Terminal output, SQL editor, log tail, dump payloads) intentionally use inline dark hex colors, not tokens — see the Databases note below.
- The shell is desktop-only: sidebar is always visible, no drawer/scrim, no mobile breakpoints below `md`. The Sites grid switches to two columns at `md` (not `lg`) so the detail pane appears at the default 1000×700 window.

## shadcn/ui

Already initialized; `components.json` points the CLI at `src/styles/global.css` and aliases `@/components`, `@/lib`, `@/hooks`.

```bash
npx shadcn@latest info                 # project context: style, base, aliases, installed components
npx shadcn@latest add <component>      # writes into src/components/ui
npx shadcn@latest add <component> --dry-run --diff   # preview before overwriting local edits
npx shadcn@latest docs <component>     # URLs for the current API docs
```

- **Style is `base-nova`, which layers on Base UI (`@base-ui/react`), not Radix.** Consequences when writing or debugging components: composition uses the `render` prop (not `asChild`); state attributes are `data-open`/`data-closed`, `data-checked`/`data-unchecked` (not `data-state="open"`); `Button` is a Base UI button and accepts Base UI props.
- Components import `cn` **directly from the `cn` package**, not from `@/lib/utils`. `src/lib/utils.ts` exists only as the documented single re-export point for app code.
- `@/*` works because of two independent settings that must stay in sync: `paths` in `tsconfig.json` (no `baseUrl`) and `resolve.alias` in `webpack/webpack.renderer.js`. Adding an alias to only one of them gives either a TS error or a webpack "module not found".
- `src/styles/global.css` holds the `@theme inline` mapping, `:root`/`.dark` token values, and `@import "shadcn/tailwind.css"`. It must stay in `src/styles` — the webpack CSS rule only matches files under that directory.
- Toasts need `<Toaster />` from `@/components/ui/sonner` mounted once (it is in `src/renderer.tsx`) and `toast()` from `sonner` at the call site. Theme sync goes through `next-themes`, whose `ThemeProvider` wraps the app in `src/renderer.tsx`.
- Root providers (`ThemeProvider`, `TooltipProvider`, `Toaster`) live in `src/renderer.tsx`, not `App.tsx`. Add new global providers there.
