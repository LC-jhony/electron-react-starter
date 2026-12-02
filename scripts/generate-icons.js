// Rasterizes resources/icon.svg geometry into PNGs without external deps.
// Keep the numbers below in sync with resources/icon.svg (512x512 viewBox).

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const ROOT = path.join(__dirname, "..");
const SIZES = [16, 24, 32, 48, 64, 128, 256, 512, 1024];
const SAMPLES = 4;

const CORAL = [255, 45, 32];
const WHITE = [255, 255, 255];

const BOX = 512;
const RADIUS = 128;
const STEM = { x0: 168, x1: 216, y0: 140, y1: 372 };
const FOOT = { x0: 168, x1: 344, y0: 324, y1: 372 };

function insideRoundedRect(x, y, box, radius) {
  const clampedX = Math.min(Math.max(x, radius), box - radius);
  const clampedY = Math.min(Math.max(y, radius), box - radius);
  const dx = x - clampedX;
  const dy = y - clampedY;
  return dx * dx + dy * dy <= radius * radius;
}

function insideRect(x, y, rect) {
  return x >= rect.x0 && x <= rect.x1 && y >= rect.y0 && y <= rect.y1;
}

function render(size) {
  const pixels = Buffer.alloc(size * size * 4);
  const background = [];
  for (let i = 0; i < size; i += 1) {
    background.push({ x0: (i * BOX) / size, x1: ((i + 1) * BOX) / size });
  }

  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let covered = 0;
      let letter = 0;

      for (let sy = 0; sy < SAMPLES; sy += 1) {
        const y =
          (py * BOX) / size + ((sy + 0.5) * BOX) / size / SAMPLES;
        for (let sx = 0; sx < SAMPLES; sx += 1) {
          const x =
            (px * BOX) / size + ((sx + 0.5) * BOX) / size / SAMPLES;
          if (!insideRoundedRect(x, y, BOX, RADIUS)) continue;
          covered += 1;
          if (insideRect(x, y, STEM) || insideRect(x, y, FOOT)) letter += 1;
        }
      }

      const total = SAMPLES * SAMPLES;
      const offset = (py * size + px) * 4;
      if (covered === 0) {
        pixels[offset] = 0;
        pixels[offset + 1] = 0;
        pixels[offset + 2] = 0;
        pixels[offset + 3] = 0;
        continue;
      }

      const mix = letter / covered;
      pixels[offset] = Math.round(CORAL[0] + (WHITE[0] - CORAL[0]) * mix);
      pixels[offset + 1] = Math.round(CORAL[1] + (WHITE[1] - CORAL[1]) * mix);
      pixels[offset + 2] = Math.round(CORAL[2] + (WHITE[2] - CORAL[2]) * mix);
      pixels[offset + 3] = Math.round((covered / total) * 255);
    }
  }

  return pixels;
}

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function encodePng(size, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0;
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const iconsDir = path.join(ROOT, "resources", "icons");
fs.mkdirSync(iconsDir, { recursive: true });

for (const size of SIZES) {
  const png = encodePng(size, render(size));
  fs.writeFileSync(path.join(iconsDir, `${size}x${size}.png`), png);
  if (size === 1024) fs.writeFileSync(path.join(ROOT, "resources", "icon.png"), png);
  console.log(`wrote ${size}x${size}.png (${png.length} bytes)`);
}
