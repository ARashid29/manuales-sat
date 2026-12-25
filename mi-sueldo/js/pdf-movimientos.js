// Convierte los renglones de un estado de cuenta en PDF en una tabla (como un CSV) para el asistente de importar.
// Funciones puras: reciben renglones ya agrupados con la posición horizontal de cada texto.
// Un renglón es { piezas: [{ s: 'texto', x: inicio, x2: fin }] } en el orden en que se leen (izquierda a derecha).

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MAX_FILAS = 5000;
const sinAcentos = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const pad = (n) => String(n).padStart(2, '0');

// Fecha al inicio del renglón: 05/12/2026, 05-12-26, 05/12, 05 DIC, 05-DIC-2026, 05DIC
const RE_FECHA_INI = /^(\d{1,2})[^\S\n]?[/.-]?[^\S\n]?(\d{1,2}|[a-z]{3})\.?(?:[^\S\n]?[/.-]?[^\S\n]?(\d{4}|\d{2}))?(?![\d:])/;
// Monto completo de una pieza: 1,234.56 · -1,234.56 · $ 1,234.56 · 1234.56 · (1,234.56)
const RE_MONTO = /^\(?[-−]?\s?\$?\s?(\d{1,3}(?:,\d{3})+|\d{1,9})\.\d{2}\)?(?:\s?[-−]|\s?(?:CR|DB))?$/i;
// Monto al final de una pieza más larga (cuando el PDF junta concepto y monto)
const RE_MONTO_FIN = /\s[-−]?\$?\s?(\d{1,3}(?:,\d{3})+|\d{1,9})\.\d{2}$/;

/**
 * Interpreta la fecha al inicio de un texto. anioBase: año para fechas sin año.
 * tope (aaaa-mm-dd, opcional): fecha completa más reciente del documento. Una fecha sin año que quede
 * más de 31 días después del tope es del año anterior (estado del 15/12/2025 al 14/01/2026: «20 dic» es 2025).
 * Devuelve { iso, largo } o null.
 */
export function fechaInicial(texto, anioBase, tope = null) {
  const m = sinAcentos(texto.slice(0, 20)).match(RE_FECHA_INI);
  if (!m) return null;
  const d = +m[1];
  let mes = +m[2];
  if (Number.isNaN(mes)) mes = MESES.indexOf(m[2]) + 1 || MESES_EN.indexOf(m[2]) + 1;
  if (!mes || mes > 12 || d < 1 || d > 31) return null;
  // Sin separador ni año («05 12») es ambiguo con números: exige año o mes en letras
  if (!m[3] && /^\d+$/.test(m[2]) && !/[/.-]/.test(m[0])) return null;
  let y = m[3] ? +m[3] : anioBase;
  if (!y) return null;
  if (y < 100) y += 2000;
  if (y < 1990 || y > 2100) return null;
  if (!m[3] && tope && `${y}-${pad(mes)}-${pad(d)}` > masDias(tope, 31)) y -= 1;
  return { iso: `${y}-${pad(mes)}-${pad(d)}`, largo: m[0].length };
}

const aNumero = (s) => {
  const t = s.trim();
  const neg = /^\(|^[-−]|^\$\s?[-−]|[-−]$|CR$/i.test(t); // paréntesis, signo o «CR» = abono/negativo
  const v = +t.replace(/(?:CR|DB)$/i, '').replace(/[^\d.]/g, '');
  return Number.isFinite(v) ? (neg ? -v : v) : NaN;
};

const masDias = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); const f = new Date(Date.UTC(y, m - 1, d + n)); return f.toISOString().slice(0, 10); };

/** Fecha completa (con año) más reciente del documento, como aaaa-mm-dd, o null. Suele ser el fin del periodo. */
export function fechaMasRecienteDelDocumento(renglones) {
  let mejor = null;
  for (const r of renglones.slice(0, 400)) {
    for (const m of sinAcentos(r.piezas.map((p) => p.s).join(' ')).matchAll(/(?<!\d)(\d{1,2})[/.-](\d{1,2}|[a-z]{3})[/.-](20\d{2})(?!\d)/g)) {
      const d = +m[1];
      const mes = /^\d+$/.test(m[2]) ? +m[2] : (MESES.indexOf(m[2]) + 1 || MESES_EN.indexOf(m[2]) + 1);
      if (!mes || mes > 12 || d < 1 || d > 31) continue;
      const iso = `${m[3]}-${pad(mes)}-${pad(d)}`;
      if (!mejor || iso > mejor) mejor = iso;
    }
  }
  return mejor;
}

/** Año más probable del estado de cuenta: el de la fecha completa más reciente que aparezca. */
export function anioDelDocumento(renglones) {
  const f = fechaMasRecienteDelDocumento(renglones);
  return f ? +f.slice(0, 4) : null;
}

/** Agrupa posiciones (borde derecho de los montos) en columnas; tolerancia en puntos del PDF. */
function columnas(posiciones, tol = 18) {
  const xs = [...posiciones].sort((a, b) => a - b);
  const grupos = [];
  for (const x of xs) {
    const g = grupos[grupos.length - 1];
    if (g && x - g.max <= tol) { g.max = x; g.n++; g.suma += x; } else grupos.push({ min: x, max: x, n: 1, suma: x });
  }
  // Las 5 columnas con más montos, en orden de izquierda a derecha
  return grupos.sort((a, b) => b.n - a.n).slice(0, 5).map((g) => g.suma / g.n).sort((a, b) => a - b);
}

const NOMBRES = [
  [/cargo|retiro|debito|egreso|salida|compra/, 'Cargo'],
  [/abono|deposito|credito|ingreso|entrada|pago/, 'Abono'],
  [/saldo/, 'Saldo'],
  [/importe|monto|cantidad/, 'Importe'],
];

/**
 * Detecta movimientos en los renglones de un PDF.
 * Devuelve filas tipo CSV: [['Fecha', 'Concepto', 'Cargo', 'Abono', 'Saldo'], ['05/12/2026', 'OXXO', '45.00', '', '1,000.00'], ...]
 * o [] si no encontró una tabla de movimientos.
 */
export function movimientosDePDF(renglones) {
  const tope = fechaMasRecienteDelDocumento(renglones);
  const anio = tope ? +tope.slice(0, 4) : null;
  const candidatos = [];
  for (let i = 0; i < renglones.length && candidatos.length < MAX_FILAS; i++) {
    const piezas = renglones[i].piezas.filter((p) => p.s.trim());
    if (!piezas.length) continue;
    const f = fechaInicial(piezas[0].s.trim(), anio, tope);
    if (!f) continue;
    const montos = [], texto = [];
    piezas.forEach((p, j) => {
      let s = p.s.trim();
      if (j === 0) s = s.slice(f.largo).trim();
      if (!s) return;
      if (RE_MONTO.test(s)) { montos.push({ v: aNumero(s), x2: p.x2 }); return; }
      const mf = s.match(RE_MONTO_FIN);
      if (mf && j === piezas.length - 1) { montos.push({ v: aNumero(mf[0]), x2: p.x2 }); s = s.slice(0, mf.index).trim(); }
      // Segunda fecha (fecha de cargo) al inicio del concepto
      if (!texto.length) { const f2 = fechaInicial(s, anio, tope); if (f2) s = s.slice(f2.largo).trim(); }
      if (s) texto.push(s);
    });
    if (!montos.length || montos.some((m) => !Number.isFinite(m.v))) continue;
    candidatos.push({ i, fecha: f.iso, concepto: texto.join(' ').replace(/\s+/g, ' ').slice(0, 120), montos,
      origen: { pagina: renglones[i].pagina || 0, renglon: i + 1, texto: piezas.map((p) => p.s.trim()).join(' ').slice(0, 200) } });
  }
  if (candidatos.length < 2) return [];
  // 1) Si hay un renglón de encabezado («Cargos», «Abonos», «Saldo»…) antes del primer movimiento, sus posiciones son las columnas
  let cols = [], nombres = [];
  const primero = candidatos[0].i;
  for (let i = primero - 1; i >= Math.max(0, primero - 8) && !cols.length; i--) {
    const enc = renglones[i].piezas.map((p) => ({ n: NOMBRES.find(([re]) => re.test(sinAcentos(p.s)))?.[1], x2: p.x2 })).filter((p) => p.n);
    if (enc.length >= 2) { enc.sort((a, b) => a.x2 - b.x2); cols = enc.map((p) => p.x2).slice(0, 5); nombres = enc.map((p) => p.n).slice(0, 5); }
  }
  // 2) Si no, agrupa los montos por su borde derecho (las columnas de cifras van alineadas a la derecha)
  if (!cols.length) {
    cols = columnas(candidatos.flatMap((c) => c.montos.map((m) => m.x2)));
    nombres = cols.length === 1 ? ['Importe'] : cols.map((_, k) => `Monto ${k + 1}`);
  }
  if (!cols.length) return [];
  // Nombres repetidos: se numeran para que el asistente los distinga
  const vistos = {};
  const enc = ['Fecha', 'Concepto', ...nombres.map((n) => { vistos[n] = (vistos[n] || 0) + 1; return vistos[n] > 1 ? `${n} ${vistos[n]}` : n; })];
  const filas = [enc];
  for (const c of candidatos) {
    const celdas = cols.map(() => '');
    for (const m of c.montos) {
      let k = 0;
      cols.forEach((x, j) => { if (Math.abs(x - m.x2) < Math.abs(cols[k] - m.x2)) k = j; });
      if (!celdas[k]) celdas[k] = m.v.toFixed(2);
    }
    const [y, mes, d] = c.fecha.split('-');
    filas.push([`${d}/${mes}/${y}`, c.concepto, ...celdas]);
  }
  // Origen de cada fila de datos (página, renglón y texto tal cual), alineado con filas.slice(1)
  Object.defineProperty(filas, 'origenes', { value: candidatos.map((c) => c.origen), enumerable: false });
  return filas;
}

/** Texto plano de los renglones (para leer el resumen de tarjeta con las mismas reglas que el texto pegado). */
export function textoDeRenglones(renglones) {
  return renglones.map((r) => r.piezas.map((p) => p.s.trim()).filter(Boolean).join('  ')).join('\n');
}
