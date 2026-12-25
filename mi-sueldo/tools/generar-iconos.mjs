// Genera los íconos PNG de la app sin dependencias (Node 18+).
// Uso: node tools/generar-iconos.mjs
// Dibujo: fondo índigo, tres barras ascendentes y una moneda.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const BG = [65, 70, 168];      // #4146a8 índigo
const FG = [255, 255, 255];
const COIN = [242, 160, 123];  // #f2a07b durazno
const COIN_DARK = [160, 70, 26];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, pixels) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Devuelve color [r,g,b,a] para coordenadas normalizadas 0..1.
function sample(u, v, { maskable, rounded }) {
  // Fondo
  if (rounded && !maskable) {
    const r = 0.2, cx = Math.min(Math.max(u, r), 1 - r), cy = Math.min(Math.max(v, r), 1 - r);
    if ((u - cx) ** 2 + (v - cy) ** 2 > r * r) return [0, 0, 0, 0];
  }
  // Zona segura: el dibujo se escala al 70 % en maskable.
  const s = maskable ? 0.62 : 0.8;
  const x = (u - 0.5) / s + 0.5, y = (v - 0.5) / s + 0.5;
  // Moneda
  const dc = Math.hypot(x - 0.72, y - 0.22);
  if (dc < 0.14) return dc < 0.10 && Math.abs(x - 0.72) < 0.022 && Math.abs(y - 0.22) < 0.065 ? [...COIN_DARK, 255] : [...COIN, 255];
  // Barras
  const bars = [[0.14, 0.66], [0.36, 0.54], [0.58, 0.42]];
  for (const [bx, top] of bars) if (x >= bx && x <= bx + 0.17 && y >= top && y <= 0.86) return [...FG, 255];
  // Línea base
  if (y >= 0.88 && y <= 0.92 && x >= 0.10 && x <= 0.90) return [...FG, 255];
  return [...BG, 255];
}

function render(size, opts) {
  const SS = 4, px = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) for (let pxi = 0; pxi < size; pxi++) {
    let acc = [0, 0, 0, 0];
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const c = sample((pxi + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size, opts);
      acc[0] += c[0] * c[3]; acc[1] += c[1] * c[3]; acc[2] += c[2] * c[3]; acc[3] += c[3];
    }
    const i = (py * size + pxi) * 4, a = acc[3];
    px[i] = a ? acc[0] / a : 0; px[i + 1] = a ? acc[1] / a : 0; px[i + 2] = a ? acc[2] / a : 0; px[i + 3] = a / (SS * SS);
  }
  return png(size, px);
}

mkdirSync('icons', { recursive: true });
const out = [
  ['icons/icon-192.png', 192, { rounded: true }],
  ['icons/icon-512.png', 512, { rounded: true }],
  ['icons/maskable-512.png', 512, { maskable: true }],
  ['icons/maskable-192.png', 192, { maskable: true }],
  ['icons/apple-touch-icon.png', 180, { maskable: false, rounded: false }],
  ['icons/favicon-32.png', 32, { rounded: true }],
];
for (const [file, size, opts] of out) { writeFileSync(file, render(size, opts)); console.log('ok', file); }
