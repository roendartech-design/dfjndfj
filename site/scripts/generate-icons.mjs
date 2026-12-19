/**
 * Generates the MaceFlix PNG app icons without any image dependency:
 * a crimson "M" on near-black, rendered with 4x supersampling and encoded
 * as PNG by hand (zlib is built into Node).
 *
 * Usage: npm run icons
 */
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public", "icons");
mkdirSync(outDir, { recursive: true });

const BACKGROUND = [5, 5, 7];
const CRIMSON_TOP = [255, 59, 71];
const CRIMSON_BOTTOM = [229, 9, 20];

// "M" polygon in a 512x512 design space.
const M_POINTS = [
  [142, 384],
  [142, 128],
  [196, 128],
  [256, 240],
  [316, 128],
  [370, 128],
  [370, 384],
  [316, 384],
  [316, 226],
  [256, 338],
  [196, 226],
  [196, 384],
];

function insidePolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    const intersects = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function render(size, { maskable = false } = {}) {
  const scale = maskable ? 0.7 : 0.86;
  const offset = (1 - scale) / 2;
  const points = M_POINTS.map(([x, y]) => [(x / 512) * scale + offset, (y / 512) * scale + offset]);

  const ss = 4;
  const big = size * ss;
  const pixels = Buffer.alloc(big * big * 4);

  for (let y = 0; y < big; y += 1) {
    for (let x = 0; x < big; x += 1) {
      const nx = (x + 0.5) / big;
      const ny = (y + 0.5) / big;
      let color = BACKGROUND;
      if (insidePolygon(nx, ny, points)) {
        const t = Math.min(1, Math.max(0, (ny - offset) / scale));
        color = CRIMSON_TOP.map((c, i) => Math.round(c + (CRIMSON_BOTTOM[i] - c) * t));
      }
      const index = (y * big + x) * 4;
      pixels[index] = color[0];
      pixels[index + 1] = color[1];
      pixels[index + 2] = color[2];
      pixels[index + 3] = 255;
    }
  }

  // Box-filter down to the target size.
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sy = 0; sy < ss; sy += 1) {
        for (let sx = 0; sx < ss; sx += 1) {
          const index = ((y * ss + sy) * big + (x * ss + sx)) * 4;
          r += pixels[index];
          g += pixels[index + 1];
          b += pixels[index + 2];
        }
      }
      const count = ss * ss;
      const index = (y * size + x) * 4;
      out[index] = Math.round(r / count);
      out[index + 1] = Math.round(g / count);
      out[index + 2] = Math.round(b / count);
      out[index + 3] = 255;
    }
  }
  return out;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(size, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const targets = [
  { name: "icon-192.png", size: 192 },
  { name: "icon-512.png", size: 512 },
  { name: "maskable-512.png", size: 512, maskable: true },
  { name: "apple-touch-icon.png", size: 180 },
];

for (const target of targets) {
  const png = encodePng(target.size, render(target.size, { maskable: target.maskable }));
  writeFileSync(join(outDir, target.name), png);
  console.log(`wrote icons/${target.name} (${target.size}x${target.size})`);
}
