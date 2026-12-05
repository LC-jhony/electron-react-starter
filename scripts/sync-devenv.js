// Sincroniza los binarios empaquetados (resources/bin) dentro de la app:
//
//   - devenv: se copia del repo hermano ../devenv/dist, se pasa como argumento,
//     o se descarga desde GitHub releases (LC-jhony/devenv por defecto).
//   - caddy:  se copia de CADDY_SOURCE, ../devenv/dist, ~/.local/share/lair/bin,
//     /usr/local/bin o PATH, o se descarga desde caddyserver/caddy releases.
//
// Variables de entorno:
//   DEVENV_REPO       owner/repo de devenv (default: LC-jhony/devenv)
//   DEVENV_VERSION    tag o 'latest' (default: latest)
//   DEVENV_ASSET      nombre exacto del asset de devenv (opcional)
//   CADDY_REPO        owner/repo de caddy (default: caddyserver/caddy)
//   CADDY_VERSION     versión o 'latest' (default: latest)
//   CADDY_ASSET       nombre exacto del asset de caddy (opcional)
//   CADDY_SOURCE      ruta directa al binario caddy (sobreescribe todo)
//   GITHUB_TOKEN      token de GitHub API (rate limit)
//
// Uso: node scripts/sync-devenv.js [ruta-al-devenv-local-o-binario]
const fs = require("fs");
const path = require("path");
const https = require("https");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const outDir = path.join(root, "resources", "bin");
const platform = process.platform; // linux | darwin | win32
const arch = process.arch === "arm64" ? "arm64" : "amd64";
const exeSuffix = platform === "win32" ? ".exe" : "";

const DEVENV_REPO = process.env.DEVENV_REPO || "LC-jhony/devenv";
const DEVENV_VERSION = process.env.DEVENV_VERSION || "latest";
const DEVENV_ASSET = process.env.DEVENV_ASSET || "";
const CADDY_REPO = process.env.CADDY_REPO || "caddyserver/caddy";
const CADDY_VERSION = process.env.CADDY_VERSION || "latest";
const CADDY_ASSET = process.env.CADDY_ASSET || "";
const CADDY_SOURCE_ENV = process.env.CADDY_SOURCE || "";
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || "";

const PLATFORM_LABEL = { linux: "linux", darwin: "darwin", win32: "windows" }[platform];

function devenvPlatformLabel() {
  if (platform === "darwin") return arch === "arm64" ? "macos-arm64" : "macos-amd64";
  if (platform === "win32") return `windows-${arch}`;
  return `linux-${arch}`;
}

function exeName(base) {
  return `${base}${exeSuffix}`;
}

function ghHeaders() {
  const h = { "User-Agent": "Lair/sync-devenv" };
  if (GITHUB_TOKEN) h["Authorization"] = `token ${GITHUB_TOKEN}`;
  return h;
}

function request(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith("https:") ? https : require("http");
    const req = lib.request(url, { method: "GET", headers: ghHeaders() }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
    });
    req.on("error", reject);
    req.end();
  });
}

async function getJson(url) {
  const res = await request(url);
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`GET ${url} -> HTTP ${res.status}`);
  }
  return JSON.parse(res.body.toString("utf8"));
}

async function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    const req = https.get(url, { headers: ghHeaders() }, (res) => {
      if (res.status < 200 || res.status >= 300) {
        file.close();
        fs.unlinkSync(dest);
        reject(new Error(`download ${url} -> HTTP ${res.status}`));
        return;
      }
      res.pipe(file);
      file.on("finish", () => file.close(resolve));
    });
    req.on("error", (err) => {
      file.close();
      fs.unlinkSync(dest);
      reject(err);
    });
  });
}

function releaseUrl(repo, version) {
  return version === "latest"
    ? `https://api.github.com/repos/${repo}/releases/latest`
    : `https://api.github.com/repos/${repo}/releases/tags/${version}`;
}

function findAsset(assets, nameOrPatterns) {
  if (!Array.isArray(assets)) return null;
  const patterns = Array.isArray(nameOrPatterns) ? nameOrPatterns : [nameOrPatterns];
  for (const pattern of patterns) {
    const re = new RegExp(pattern.replace(/\*/g, ".*").replace(/\./g, "\\."));
    const hit = assets.find((a) => re.test(a.name));
    if (hit) return hit;
  }
  return null;
}

function assetCandidatesForDevenv() {
  const p = devenvPlatformLabel();
  const patterns = [];
  if (DEVENV_ASSET) patterns.push(DEVENV_ASSET);
  patterns.push(`^devenv-${p}${exeSuffix}$`);
  patterns.push(`^devenv-${p}$`);
  patterns.push(`^devenv_[^_]+_${p.replace("-", "_")}(\\.tar\\.gz)?$`);
  patterns.push(`^devenv-[^-]+-${p}(\\.tar\\.gz)?$`);
  return patterns;
}

function assetCandidatesForCaddy() {
  const caddyPlatform = platform === "darwin" ? "darwin" : platform === "win32" ? "windows" : "linux";
  const caddyArch = arch === "arm64" ? "arm64" : "amd64";
  const patterns = [];
  if (CADDY_ASSET) patterns.push(CADDY_ASSET);
  patterns.push(`^caddy_[^_]+_${caddyPlatform}_${caddyArch}\\.tar\\.gz$`);
  patterns.push(`^caddy_[^_]+_${caddyPlatform}_${caddyArch}\\.zip$`);
  patterns.push(`^caddy_${caddyPlatform}_${caddyArch}$`);
  return patterns;
}

function defaultDevenvSource() {
  const devenvDir = path.join(root, "..", "devenv", "dist");
  const names = {
    linux: `devenv-linux-${arch}`,
    darwin: `devenv-darwin-${arch}`,
    win32: `devenv-windows-${arch}.exe`,
  };
  const candidates = [names[platform], `devenv-linux-${arch}`, `devenv-darwin-${arch}`, `devenv-windows-${arch}.exe`];
  for (const name of candidates) {
    const p = path.join(devenvDir, name);
    if (fs.existsSync(p)) return p;
  }
  return "";
}

function onPath(name) {
  const dirs = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    const candidate = path.join(dir, name);
    if (fs.existsSync(candidate)) return candidate;
  }
  return "";
}

function defaultCaddySource() {
  const candidates = [
    path.join(root, "..", "devenv", "dist", `caddy-${platform}-${arch}${exeSuffix}`),
    path.join(process.env.HOME || process.env.USERPROFILE || "", ".local", "share", "lair", "bin", `caddy${exeSuffix}`),
    "/usr/local/bin/caddy",
    onPath(`caddy${exeSuffix}`),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  return "";
}

function install(source, name) {
  const dest = path.join(outDir, exeName(name));
  fs.copyFileSync(source, dest);
  fs.chmodSync(dest, 0o755);
  console.log(`✓ ${name} sincronizado: ${dest}`);
}

async function downloadDevenv() {
  const release = await getJson(releaseUrl(DEVENV_REPO, DEVENV_VERSION));
  const assets = release.assets || [];
  const asset = findAsset(assets, assetCandidatesForDevenv());
  if (!asset) {
    const names = assets.map((a) => a.name).join(", ") || "(sin assets)";
    throw new Error(
      `No se encontró un asset de devenv para ${devenvPlatformLabel()} en ${DEVENV_REPO}@${DEVENV_VERSION}. Assets: ${names}`,
    );
  }
  const tmp = path.join(outDir, `.devenv-download-${Date.now()}`);
  console.log(`⬇ descargando devenv desde ${asset.browser_download_url} ...`);
  await downloadFile(asset.browser_download_url, tmp);
  install(tmp, "devenv");
  fs.rmSync(tmp, { force: true });
  return release.tag_name;
}

async function downloadCaddy() {
  const release = await getJson(releaseUrl(CADDY_REPO, CADDY_VERSION));
  const assets = release.assets || [];
  const asset = findAsset(assets, assetCandidatesForCaddy());
  if (!asset) {
    const names = assets.map((a) => a.name).join(", ") || "(sin assets)";
    throw new Error(
      `No se encontró un asset de caddy para ${platform}-${arch} en ${CADDY_REPO}@${CADDY_VERSION}. Assets: ${names}`,
    );
  }
  const tmp = path.join(outDir, `.caddy-download-${Date.now()}`);
  console.log(`⬇ descargando caddy desde ${asset.browser_download_url} ...`);
  await downloadFile(asset.browser_download_url, tmp);

  const isArchive = asset.name.toLowerCase().endsWith(".tar.gz") || asset.name.toLowerCase().endsWith(".zip");
  if (isArchive) {
    const extractDir = path.join(outDir, `.caddy-extract-${Date.now()}`);
    fs.mkdirSync(extractDir, { recursive: true });
    let ok = false;
    if (asset.name.toLowerCase().endsWith(".zip")) {
      const r = spawnSync("unzip", ["-o", "-q", tmp, "-d", extractDir]);
      ok = !r.error && r.status === 0;
    } else {
      const r = spawnSync("tar", ["-xzf", tmp, "-C", extractDir]);
      ok = !r.error && r.status === 0;
    }
    if (!ok) {
      fs.rmSync(extractDir, { recursive: true, force: true });
      fs.rmSync(tmp, { force: true });
      throw new Error(`no se pudo extraer el archivo de caddy: ${asset.name}`);
    }
    let caddyBin = "";
    const queue = [extractDir];
    while (queue.length > 0 && !caddyBin) {
      const current = queue.shift();
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) {
          queue.push(full);
          continue;
        }
        if (entry.name === `caddy${exeSuffix}` || (entry.name.startsWith("caddy") && !entry.name.includes("."))) {
          caddyBin = full;
          break;
        }
      }
    }
    if (!caddyBin) {
      fs.rmSync(extractDir, { recursive: true, force: true });
      fs.rmSync(tmp, { force: true });
      throw new Error(`no se encontró el binario caddy dentro de ${asset.name}`);
    }
    install(caddyBin, "caddy");
    fs.rmSync(extractDir, { recursive: true, force: true });
    fs.rmSync(tmp, { force: true });
  } else {
    install(tmp, "caddy");
    fs.rmSync(tmp, { force: true });
  }
  return release.tag_name;
}

fs.mkdirSync(outDir, { recursive: true });

async function main() {
  // ---------- devenv ----------
  let devenvSource = process.argv[2] ? path.resolve(process.argv[2]) : defaultDevenvSource();
  if (devenvSource && fs.existsSync(devenvSource)) {
    install(devenvSource, "devenv");
  } else {
    try {
      await downloadDevenv();
    } catch (error) {
      console.error(`✗ devenv: ${error.message}`);
      console.error("  Compíla con build.sh en ../devenv, pásalo como argumento, o publica un release en GitHub.");
      process.exit(1);
    }
  }

  // ---------- caddy ----------
  const caddySource = CADDY_SOURCE_ENV ? path.resolve(CADDY_SOURCE_ENV) : defaultCaddySource();
  if (caddySource && fs.existsSync(caddySource)) {
    install(caddySource, "caddy");
  } else {
    try {
      await downloadCaddy();
    } catch (error) {
      console.warn(`⚠ caddy: ${error.message}`);
      console.warn("  Los sitios .test no se podrán servir sin caddy. Define CADDY_SOURCE o publica un release de caddyserver/caddy.");
      process.exit(0);
    }
  }

  console.log("✓ sincronización de binarios completada");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
