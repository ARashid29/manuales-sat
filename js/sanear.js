// Limpieza defensiva de datos que vienen de fuera (respaldos, presupuestos compartidos).
// Aunque toda vista escapa al pintar, aquí se normalizan tipos, ids y longitudes.

const CAMPOS_ID = new Set(['id', 'cuentaId', 'cuentaDestinoId', 'categoria', 'metaId', 'deudaId', 'activo', 'objetivo', 'tipo', 'frecuencia', 'periodicidad']);
const RE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_TEXTO = 500;
const MAX_LISTA = 100000;
const MAX_PROF = 12;

function texto(s) {
  // Quita caracteres de control (salvo salto de línea y tab) y recorta.
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, MAX_TEXTO);
}

export function sanear(v, clave = '', prof = 0) {
  if (prof > MAX_PROF) return null;
  if (v === null || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'string') {
    if (CAMPOS_ID.has(clave)) return RE_ID.test(v) ? v : '';
    return texto(v);
  }
  if (Array.isArray(v)) return v.slice(0, MAX_LISTA).map((x) => sanear(x, '', prof + 1));
  if (typeof v === 'object') {
    const r = {};
    for (const [k, x] of Object.entries(v)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (k.length > 100) continue;
      r[k] = sanear(x, k, prof + 1);
    }
    return r;
  }
  return null;
}
