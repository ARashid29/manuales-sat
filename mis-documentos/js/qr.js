// Código QR (ISO/IEC 18004), modo byte, corrección de errores nivel M. Sin dependencias.
// Basado en el algoritmo público de referencia de Project Nayuki (licencia MIT). Devuelve una matriz de booleanos (true = negro).
const ECC = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
const BLQ = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];

const modulosDatos = v => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const na = Math.floor(v / 7) + 2; r -= (25 * na - 10) * na - 55; if (v >= 7) r -= 36; } return r; };
const cwDatos = v => Math.floor(modulosDatos(v) / 8) - ECC[v] * BLQ[v];
function mul(x, y) { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; }
function divisor(grado) {
  const r = Array(grado - 1).fill(0).concat([1]); let raiz = 1;
  for (let i = 0; i < grado; i++) { for (let j = 0; j < r.length; j++) { r[j] = mul(r[j], raiz); if (j + 1 < r.length) r[j] ^= r[j + 1]; } raiz = mul(raiz, 2); }
  return r;
}
function resto(datos, div) { const r = div.map(() => 0); for (const b of datos) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); } return r; }

export function qrMatriz(texto, mascaraFija = -1) {
  const datos = new TextEncoder().encode(texto);
  let ver = 1;
  for (; ver <= 40; ver++) if (4 + (ver < 10 ? 8 : 16) + datos.length * 8 <= cwDatos(ver) * 8) break;
  if (ver > 40) throw new Error('Texto demasiado largo para un QR.');
  const bits = [], ap = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  ap(4, 4); ap(datos.length, ver < 10 ? 8 : 16); for (const b of datos) ap(b, 8);
  const cap = cwDatos(ver) * 8;
  ap(0, Math.min(4, cap - bits.length)); ap(0, (8 - bits.length % 8) % 8);
  for (let p = 0xEC; bits.length < cap; p ^= 0xEC ^ 0x11) ap(p, 8);
  const cw = []; for (let i = 0; i < bits.length; i += 8) { let x = 0; for (let j = 0; j < 8; j++) x = (x << 1) | bits[i + j]; cw.push(x); }

  const nb = BLQ[ver], ebl = ECC[ver], crudos = Math.floor(modulosDatos(ver) / 8);
  const cortos = nb - crudos % nb, largo = Math.floor(crudos / nb), div = divisor(ebl);
  const bloques = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const d = cw.slice(k, k + largo - ebl + (i < cortos ? 0 : 1)); k += d.length;
    const e = resto(d, div); if (i < cortos) d.push(0); bloques.push(d.concat(e));
  }
  const final = [];
  for (let i = 0; i < bloques[0].length; i++) bloques.forEach((b, j) => { if (i !== largo - ebl || j >= cortos) final.push(b[i]); });

  const n = ver * 4 + 17;
  const m = Array.from({ length: n }, () => Array(n).fill(false));
  const fun = Array.from({ length: n }, () => Array(n).fill(false));
  const pon = (x, y, v) => { m[y][x] = v; fun[y][x] = true; };
  for (let i = 0; i < n; i++) { pon(6, i, i % 2 === 0); pon(i, 6, i % 2 === 0); }
  const buscador = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy; if (x >= 0 && x < n && y >= 0 && y < n) pon(x, y, d !== 2 && d !== 4); } };
  buscador(3, 3); buscador(n - 4, 3); buscador(3, n - 4);
  const al = [];
  if (ver > 1) { const na = Math.floor(ver / 7) + 2, paso = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2; al.push(6); for (let p = n - 7; al.length < na; p -= paso) al.splice(1, 0, p); }
  for (let i = 0; i < al.length; i++) for (let j = 0; j < al.length; j++) {
    if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) pon(al[i] + dx, al[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  const formato = mascara => {
    const d = (0 << 3) | mascara; let r = d;          // nivel M = 00
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const b = ((d << 10) | r) ^ 0x5412, bit = i => ((b >>> i) & 1) !== 0;
    for (let i = 0; i <= 5; i++) pon(8, i, bit(i));
    pon(8, 7, bit(6)); pon(8, 8, bit(7)); pon(7, 8, bit(8));
    for (let i = 9; i < 15; i++) pon(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) pon(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) pon(8, n - 15 + i, bit(i));
    pon(8, n - 8, true);
  };
  formato(0);
  if (ver >= 7) {
    let r = ver; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
    const b = (ver << 12) | r;
    for (let i = 0; i < 18; i++) { const v = ((b >>> i) & 1) !== 0, a = n - 11 + i % 3, c = Math.floor(i / 3); pon(a, c, v); pon(c, a, v); }
  }
  let i = 0;
  for (let der = n - 1; der >= 1; der -= 2) {
    if (der === 6) der = 5;
    for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
      const x = der - j, y = ((der + 1) & 2) === 0 ? n - 1 - vert : vert;
      if (!fun[y][x] && i < final.length * 8) { m[y][x] = ((final[i >>> 3] >>> (7 - (i & 7))) & 1) !== 0; i++; }
    }
  }
  const MASK = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
    (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
  const aplicar = k => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fun[y][x] && MASK[k](x, y) === 0) m[y][x] = !m[y][x]; };
  const castigo = () => {
    let r = 0;
    const agregar = (largo2, h) => { if (h[0] === 0) largo2 += n; h.pop(); h.unshift(largo2); };
    const contar = h => { const k = h[1], nucleo = k > 0 && h[2] === k && h[3] === k * 3 && h[4] === k && h[5] === k; return (nucleo && h[0] >= k * 4 && h[6] >= k ? 1 : 0) + (nucleo && h[6] >= k * 4 && h[0] >= k ? 1 : 0); };
    const terminar = (color, largo2, h) => { if (color) { agregar(largo2, h); largo2 = 0; } largo2 += n; agregar(largo2, h); return contar(h); };
    for (const fila of [true, false]) {
      for (let a = 0; a < n; a++) {
        let color = false, run = 0; const h = [0, 0, 0, 0, 0, 0, 0];
        for (let b = 0; b < n; b++) {
          const v = fila ? m[a][b] : m[b][a];
          if (v === color) { run++; if (run === 5) r += 3; else if (run > 5) r++; }
          else { agregar(run, h); if (!color) r += contar(h) * 40; color = v; run = 1; }
        }
        r += terminar(color, run, h) * 40;
      }
    }
    for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = m[y][x]; if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) r += 3; }
    let oscuros = 0; for (const f of m) for (const c of f) if (c) oscuros++;
    r += (Math.ceil(Math.abs(oscuros * 20 - n * n * 10) / (n * n)) - 1) * 10;
    return r;
  };
  let mejor = mascaraFija;
  if (mejor < 0) {
    let min = Infinity;
    for (let k = 0; k < 8; k++) { aplicar(k); formato(k); const p = castigo(); if (p < min) { min = p; mejor = k; } aplicar(k); }
  }
  aplicar(mejor); formato(mejor);
  return m;
}
