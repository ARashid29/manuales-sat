// Íconos de Material Icons (Google, licencia Apache 2.0) sin dependencias:
// - png(): dibuja un trazo SVG de 24×24 en un PNG (ícono de app, maskable, apple-touch, favicon).
// - css(): clases .mi.i-<nombre> que pintan el ícono con mask-image (toma el color del texto).
const zlib = require('zlib');
const ICONOS = require('../material-icons.json');

/* ---------- Trazo SVG → polígonos ---------- */
function tokens(d) { return d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/g) || []; }
function poligonos(d) {
  const t = tokens(d), polys = []; let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0, cur = null;
  const num = () => parseFloat(t[i++]);
  const nuevo = () => { cur = [[x, y]]; polys.push(cur); };
  const linea = (nx, ny) => { x = nx; y = ny; cur.push([x, y]); };
  const bez = (x1, y1, x2, y2, x3, y3) => { const x0 = x, y0 = y; for (let k = 1; k <= 16; k++) { const s = k / 16, u = 1 - s; linea(u * u * u * x0 + 3 * u * u * s * x1 + 3 * u * s * s * x2 + s * s * s * x3, u * u * u * y0 + 3 * u * u * s * y1 + 3 * u * s * s * y2 + s * s * s * y3); } };
  const arco = (rx, ry, rot, fa, fs, x2, y2) => { // aproximación estándar (SVG F.6) con rotación 0
    const x1 = x, y1 = y; if (!rx || !ry) return linea(x2, y2);
    const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2; let l = dx * dx / (rx * rx) + dy * dy / (ry * ry); if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
    const sg = fa === fs ? -1 : 1, num2 = rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx, den = rx * rx * dy * dy + ry * ry * dx * dx;
    const co = sg * Math.sqrt(Math.max(0, num2 / den)), ccx = co * rx * dy / ry + (x1 + x2) / 2, ccy = -co * ry * dx / rx + (y1 + y2) / 2;
    const a1 = Math.atan2((y1 - ccy) / ry, (x1 - ccx) / rx); let da = Math.atan2((y2 - ccy) / ry, (x2 - ccx) / rx) - a1;
    if (fs && da < 0) da += 2 * Math.PI; if (!fs && da > 0) da -= 2 * Math.PI;
    for (let k = 1; k <= 24; k++) { const a = a1 + da * k / 24; linea(ccx + rx * Math.cos(a), ccy + ry * Math.sin(a)); }
  };
  while (i < t.length) {
    if (/[a-zA-Z]/.test(t[i])) cmd = t[i++];
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), ox = rel ? x : 0, oy = rel ? y : 0;
    if (C === 'M') { x = ox + num(); y = oy + num(); sx = x; sy = y; nuevo(); cmd = rel ? 'l' : 'L'; cx = x; cy = y; }
    else if (C === 'L') { linea(ox + num(), oy + num()); cx = x; cy = y; }
    else if (C === 'H') { linea(ox + num(), y); cx = x; cy = y; }
    else if (C === 'V') { linea(x, oy + num()); cx = x; cy = y; }
    else if (C === 'C') { const a = ox + num(), b = oy + num(), c = ox + num(), e = oy + num(), f = ox + num(), g = oy + num(); bez(a, b, c, e, f, g); cx = c; cy = e; }
    else if (C === 'S') { const a = 2 * x - cx, b = 2 * y - cy, c = ox + num(), e = oy + num(), f = ox + num(), g = oy + num(); bez(a, b, c, e, f, g); cx = c; cy = e; }
    else if (C === 'Q') { const a = ox + num(), b = oy + num(), f = ox + num(), g = oy + num(); bez(x + 2 / 3 * (a - x), y + 2 / 3 * (b - y), f + 2 / 3 * (a - f), g + 2 / 3 * (b - g), f, g); cx = a; cy = b; }
    else if (C === 'A') { const rx = num(), ry = num(), r = num(), fa = num(), fs = num(); arco(rx, ry, r, fa, fs, ox + num(), oy + num()); cx = x; cy = y; }
    else if (C === 'Z') { x = sx; y = sy; cur && cur.push([x, y]); cx = x; cy = y; nuevo(); }
    else throw new Error('Comando SVG no soportado: ' + cmd);
  }
  return polys.filter(p => p.length > 2);
}
function dentro(polys, px, py) { // regla nonzero
  let w = 0;
  for (const p of polys) for (let k = 0; k < p.length - 1; k++) {
    const [x1, y1] = p[k], [x2, y2] = p[k + 1];
    if (y1 <= py) { if (y2 > py && (x2 - x1) * (py - y1) - (px - x1) * (y2 - y1) > 0) w++; }
    else if (y2 <= py && (x2 - x1) * (py - y1) - (px - x1) * (y2 - y1) < 0) w--;
  }
  return w !== 0;
}

/* ---------- PNG ---------- */
function crc32(b) { let c, r = 0xffffffff; for (let n = 0; n < b.length; n++) { c = (r ^ b[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; r = (r >>> 8) ^ c; } return (r ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([l, td, c]); }
function codifica(size, px) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const h = Buffer.alloc(13); h.writeUInt32BE(size, 0); h.writeUInt32BE(size, 4); h[8] = 8; h[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));

/**
 * Ícono de app: fondo de color con el glifo de Material en blanco.
 * @param {string} nombre  clave de material-icons.json
 * @param {number} size    px
 * @param {{bg:string, fg?:string, maskable?:boolean, rounded?:boolean}} o
 */
function png(nombre, size, o) {
  const polys = poligonos(ICONOS[nombre]); if (!polys.length) throw new Error('Ícono vacío ' + nombre);
  const BG = hex(o.bg), FG = hex(o.fg || '#ffffff'), esc = o.maskable ? 0.5 : 0.62, SS = 4, px = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) for (let qx = 0; qx < size; qx++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const u = (qx + (sx + .5) / SS) / size, v = (py + (sy + .5) / SS) / size;
      if (o.rounded && !o.maskable) { const R = .22, cx = Math.min(Math.max(u, R), 1 - R), cy = Math.min(Math.max(v, R), 1 - R); if ((u - cx) ** 2 + (v - cy) ** 2 > R * R) continue; }
      const gx = ((u - .5) / esc + .5) * 24, gy = ((v - .5) / esc + .5) * 24;
      const c = gx >= 0 && gx <= 24 && gy >= 0 && gy <= 24 && dentro(polys, gx, gy) ? FG : BG;
      r += c[0]; g += c[1]; b += c[2]; a++;
    }
    const k = (py * size + qx) * 4; if (a) { px[k] = r / a; px[k + 1] = g / a; px[k + 2] = b / a; } px[k + 3] = 255 * a / (SS * SS);
  }
  return codifica(size, px);
}

/** CSS con las clases de íconos pedidas (mask-image con data: URI; color = currentColor). */
function css(nombres) {
  let s = '.mi{display:inline-block;width:1.25em;height:1.25em;flex:0 0 auto;vertical-align:-.25em;background:currentColor;-webkit-mask:var(--mi) center/contain no-repeat;mask:var(--mi) center/contain no-repeat}\n';
  for (const n of nombres) {
    if (!ICONOS[n]) throw new Error('Falta el ícono ' + n);
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path d='${ICONOS[n]}'/></svg>`;
    s += `.i-${n.replace(/_/g, '-')}{--mi:url("data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27')}")}\n`;
  }
  return s;
}
/** Juego estándar de archivos de ícono para una app. */
function juego(nombre, color) {
  return {
    'icons/icon-192.png': png(nombre, 192, { bg: color, rounded: true }),
    'icons/icon-512.png': png(nombre, 512, { bg: color, rounded: true }),
    'icons/maskable-192.png': png(nombre, 192, { bg: color, maskable: true }),
    'icons/maskable-512.png': png(nombre, 512, { bg: color, maskable: true }),
    'icons/apple-touch-icon.png': png(nombre, 180, { bg: color }),
    'icons/favicon-32.png': png(nombre, 32, { bg: color, rounded: true }),
  };
}
module.exports = { png, css, juego, ICONOS };
