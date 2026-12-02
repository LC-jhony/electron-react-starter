// Sincroniza el binario devenv (del repo hermano) dentro de la app, en resources/bin/.
// Uso: node scripts/sync-devenv.js [ruta-al-devenv]
// Por defecto busca ../devenv/dist/devenv-linux-amd64 (Linux), -darwin-* (macOS) o
// devenv-windows-amd64.exe (Windows) según la plataforma actual.
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const outDir = path.join(root, "resources", "bin");
const platform = process.platform; // linux | darwin | win32

function defaultSource() {
  const devenvDir = path.join(root, "..", "devenv", "dist");
  const names = {
    linux: "devenv-linux-amd64",
    darwin: "devenv-darwin-arm64",
    win32: "devenv-windows-amd64.exe",
  };
  const candidates = [names[platform], "devenv-linux-amd64", "devenv-darwin-arm64", "devenv-windows-amd64.exe"];
  for (const name of candidates) {
    const p = path.join(devenvDir, name);
    if (fs.existsSync(p)) return p;
  }
  return "";
}

const source = process.argv[2] ? path.resolve(process.argv[2]) : defaultSource();
if (!source || !fs.existsSync(source)) {
  console.error(
    "No se encontró el binario devenv. Compílalo con build.sh en ../devenv o pásalo como argumento.",
  );
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
const outName = process.platform === "win32" ? "devenv.exe" : "devenv";
const dest = path.join(outDir, outName);
fs.copyFileSync(source, dest);
fs.chmodSync(dest, 0o755);
console.log(`✓ devenv sincronizado: ${dest}`);
