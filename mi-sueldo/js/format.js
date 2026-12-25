// Utilidades de formato (MXN, fechas dd/mm/aaaa) y helpers generales. Sin dependencias del DOM.

const fmtMXN = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtMXN0 = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 0, maximumFractionDigits: 0 });

/** $1,234.56 */
export function mxn(n) {
  const v = Number.isFinite(+n) ? +n : 0;
  return fmtMXN.format(Math.abs(v) < 0.005 ? 0 : v);
}
/** $1,235 (sin centavos, para gráficas) */
export function mxn0(n) { return fmtMXN0.format(Number.isFinite(+n) ? +n : 0); }

export function pct(n, dec = 0) { return `${(Number.isFinite(+n) ? +n : 0).toFixed(dec)} %`; }

export function redondear(n, dec = 2) { const f = 10 ** dec; return Math.round((+n + Number.EPSILON) * f) / f; }

/** Pesos a centavos enteros (420.5 → 42050). Lo que no es número cuenta como 0. */
export function aCentavos(x) { const v = +x; return Number.isFinite(v) ? Math.round((v + Math.sign(v) * Number.EPSILON) * 100) : 0; }
/**
 * Suma montos en centavos enteros y devuelve pesos: sumar([0.1, 0.2]) === 0.3 (no 0.30000000000000004).
 * f elige el monto de cada elemento; por omisión, el número mismo o su campo «monto».
 */
export function sumar(lista, f = (m) => (typeof m === 'number' ? m : m?.monto)) {
  let c = 0;
  for (const m of lista || []) c += aCentavos(f(m));
  return c / 100;
}

/** Convierte texto capturado ("$1,234.50", "1234,5", "1.234,50") a número. Devuelve NaN si no es válido. */
export function parseMonto(txt) {
  if (typeof txt === 'number') return txt;
  if (txt == null) return NaN;
  let s = String(txt).trim().replace(/\s/g, '').replace(/\$|MXN|mxn/g, '');
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (s.startsWith('-')) { neg = true; s = s.slice(1); }
  if (s.endsWith('-')) { neg = true; s = s.slice(0, -1); }
  if (s === '') return NaN;
  const coma = s.lastIndexOf(','), punto = s.lastIndexOf('.');
  if (coma > -1 && punto > -1) {
    // El separador que aparece al final es el decimal.
    s = coma > punto ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (coma > -1) {
    // "1,234" (miles) vs "12,5" (decimal)
    s = /,\d{3}$/.test(s) && !/,\d{3},\d{1,2}$/.test(s) ? s.replace(/,/g, '') : s.replace(/,/g, '.');
  }
  if (!/^\d*\.?\d+$/.test(s)) return NaN;
  const v = parseFloat(s);
  return neg ? -v : v;
}

// ---------- Fechas (se manejan como texto ISO 'aaaa-mm-dd' en hora local) ----------
const pad = (n) => String(n).padStart(2, '0');
export function aISO(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export function deISO(iso) { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); }
export function hoyISO() { return aISO(new Date()); }
/** dd/mm/aaaa */
export function fecha(iso) { const t = String(iso ?? ''); if (!/^\d{4}-\d{2}-\d{2}/.test(t)) return ''; const [y, m, d] = t.slice(0, 10).split('-'); return `${d}/${m}/${y}`; }
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_C = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export function nombreMes(i, corto = false) { return (corto ? MESES_C : MESES)[i]; }
export function fechaLarga(iso) { const d = deISO(iso); return `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`; }
export function sumarDias(iso, n) { const d = deISO(iso); d.setDate(d.getDate() + n); return aISO(d); }
export function sumarMeses(iso, n) {
  const d = deISO(iso), dia = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(dia, diasDelMes(d.getFullYear(), d.getMonth())));
  return aISO(d);
}
export function diasDelMes(y, m) { return new Date(y, m + 1, 0).getDate(); }
/** Días de a hasta b (b - a) */
export function difDias(a, b) { return Math.round((deISO(b) - deISO(a)) / 86400000); }
export function mesClave(iso) { return String(iso).slice(0, 7); }

/** Lee fechas comunes de bancos: dd/mm/aaaa, dd-mm-aa, aaaa-mm-dd, dd/mmm/aaaa, dd mmm aaaa. Devuelve ISO o null. */
export function parseFecha(txt, orden = 'dmy') {
  if (!txt) return null;
  const s = String(txt).trim().toLowerCase();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return valida(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/. ]([a-zé]{3,})\.?[-/. ](\d{2,4})/);
  if (m) {
    const mi = MESES_C.findIndex((x) => m[2].startsWith(x)) + 1 || ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].findIndex((x) => m[2].startsWith(x)) + 1;
    if (!mi) return null;
    return valida(anio(+m[3]), mi, +m[1]);
  }
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) return orden === 'mdy' ? valida(anio(+m[3]), +m[1], +m[2]) : valida(anio(+m[3]), +m[2], +m[1]);
  return null;
}
function anio(y) { return y < 100 ? 2000 + y : y; }
function valida(y, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > diasDelMes(y, m - 1)) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

/** Escapa texto para insertarlo en HTML. */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Normaliza un texto para comparar (minúsculas, sin acentos, sin números de referencia). */
export function normalizar(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
}
