// Sincroniza (o compila) el binario `lair` del repositorio Go dentro de resources/bin.
// La ruta puede overridearse con LAIR_SOURCE. No modifica el repo fuente salvo compilar.
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const targetDir = path.join(root, "resources", "bin");
const target = path.join(targetDir, process.platform === "win32" ? "lair.exe" : "lair");
const home = process.env.HOME || process.env.USERPROFILE || "";

const candidates = [
  process.env.LAIR_SOURCE,
  path.join(home, "Descargas", "lair_0000000-main", "lair"),
  path.join(home, "Lair", "lair", "lair"),
  path.join(home, ".local", "share", "lair", "bin", "lair"),
].filter(Boolean);

fs.mkdirSync(targetDir, { recursive: true });

let source = candidates.find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile());

if (!source && fs.existsSync(target) && fs.statSync(target).isFile()) {
  console.log(`✓ lair ya sincronizado (sin fuente disponible): ${target}`);
  process.exit(0);
}

if (!source) {
  const repo = path.join(home, "Descargas", "lair_0000000-main");
  if (!fs.existsSync(path.join(repo, "go.mod"))) {
    console.error("No se encontró el binario lair ni el repositorio Go (usa LAIR_SOURCE).");
    process.exit(1);
  }
  console.log("Compilando lair desde", repo);
  const built = spawnSync("go", ["build", "-o", target, "."], {
    cwd: path.join(repo, "cmd", "lair"),
    stdio: "inherit",
    shell: false,
  });
  if (built.status !== 0) {
    console.error("No se pudo compilar lair.");
    process.exit(1);
  }
  console.log("✓ lair compilado:", target);
  process.exit(0);
}

fs.copyFileSync(source, target);
if (process.platform !== "win32") fs.chmodSync(target, 0o755);
console.log("✓ lair sincronizado:", target);
