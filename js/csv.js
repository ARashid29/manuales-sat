// CSV: lectura de estados de cuenta de cualquier banco, mapeo de columnas, categorización, duplicados y exportación.
import { parseMonto, parseFecha, normalizar, fecha as fmtFecha, redondear } from './format.js';

/** Detecta el separador más probable en las primeras líneas. */
export function detectarSeparador(texto) {
  const lineas = texto.split(/\r?\n/).filter((l) => l.trim()).slice(0, 10);
  let mejor = ',', puntos = -1;
  for (const sep of [',', ';', '\t', '|']) {
    const cuentas = lineas.map((l) => { let n = 0, q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) n++; } return n; });
    const moda = cuentas.sort((a, b) => cuentas.filter((x) => x === b).length - cuentas.filter((x) => x === a).length)[0] || 0;
    const consist = cuentas.filter((x) => x === moda).length;
    const p = moda > 0 ? consist * 10 + moda : -1;
    if (p > puntos) { puntos = p; mejor = sep; }
  }
  return mejor;
}

/** Convierte texto CSV a filas (soporta comillas, saltos de línea entre comillas y BOM). */
export function parseCSV(texto, sep = null) {
  texto = String(texto).replace(/^\uFEFF/, '');
  sep = sep || detectarSeparador(texto);
  const filas = []; let fila = [], campo = '', q = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (q) {
      if (ch === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else q = false; }
      else campo += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { fila.push(campo); campo = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && texto[i + 1] === '\n') i++;
      fila.push(campo); campo = '';
      if (fila.some((c) => c.trim() !== '')) filas.push(fila.map((c) => c.trim()));
      fila = [];
    } else campo += ch;
  }
  fila.push(campo);
  if (fila.some((c) => c.trim() !== '')) filas.push(fila.map((c) => c.trim()));
  return filas;
}

const PATRONES = {
  fecha: /fecha|date|^d[ií]a$|f\.? ?operaci/i,
  concepto: /concepto|descrip|detalle|movimiento|referencia|establecimiento|comercio|leyenda/i,
  cargo: /cargo|retiro|d[eé]bito|egreso|salida|gasto/i,
  abono: /abono|dep[oó]sito|cr[eé]dito|ingreso|entrada/i,
  monto: /importe|monto|cantidad|amount|valor/i,
};

/** Busca la fila de encabezados (la primera con una columna tipo "fecha"). */
export function filaEncabezado(filas) {
  for (let i = 0; i < Math.min(15, filas.length); i++) if (filas[i].some((c) => PATRONES.fecha.test(c))) return i;
  return 0;
}

/** Sugiere qué columna es cada dato. Devuelve índices (o -1). */
export function sugerirMapeo(encabezados) {
  const m = { fecha: -1, concepto: -1, cargo: -1, abono: -1, monto: -1 };
  encabezados.forEach((h, i) => {
    for (const k of ['fecha', 'cargo', 'abono', 'concepto', 'monto']) if (m[k] === -1 && PATRONES[k].test(h) && !Object.values(m).includes(i)) { m[k] = i; break; }
  });
  if (m.cargo !== -1 || m.abono !== -1) m.monto = -1;
  return m;
}

/** Detecta si las fechas vienen como mes/día/año. */
export function detectarOrdenFecha(valores) {
  for (const v of valores) {
    const m = String(v).match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/);
    if (m && +m[2] > 12) return 'mdy';
    if (m && +m[1] > 12) return 'dmy';
  }
  return 'dmy';
}

/**
 * Convierte filas de datos a movimientos según el mapeo.
 * opciones.signo: 'negativo_gasto' (monto negativo = gasto, lo más común) o 'positivo_gasto' (tarjetas de crédito).
 */
export function convertirFilas(filas, mapeo, { orden = 'dmy', signo = 'negativo_gasto' } = {}) {
  return filas.map((f, i) => {
    const fechaISO = parseFecha(f[mapeo.fecha], orden);
    const concepto = mapeo.concepto >= 0 ? (f[mapeo.concepto] || '').replace(/\s+/g, ' ').trim() : '';
    let monto = NaN, tipo = 'gasto';
    if (mapeo.cargo >= 0 || mapeo.abono >= 0) {
      const c = mapeo.cargo >= 0 ? parseMonto(f[mapeo.cargo]) : NaN, a = mapeo.abono >= 0 ? parseMonto(f[mapeo.abono]) : NaN;
      if (Math.abs(c) > 0) { monto = Math.abs(c); tipo = 'gasto'; }
      else if (Math.abs(a) > 0) { monto = Math.abs(a); tipo = 'ingreso'; }
    } else if (mapeo.monto >= 0) {
      const v = parseMonto(f[mapeo.monto]);
      if (Number.isFinite(v) && v !== 0) { monto = Math.abs(v); tipo = (v < 0) === (signo === 'negativo_gasto') ? 'gasto' : 'ingreso'; }
    }
    const error = !fechaISO ? 'Fecha no reconocida' : !(monto > 0) ? 'Sin monto' : null;
    return { fila: i, fecha: fechaISO, concepto, monto: redondear(monto || 0), tipo, error };
  });
}

// ---------------- Categorización ----------------
export const PALABRAS = {
  comida: ['oxxo', 'walmart', 'soriana', 'chedraui', 'bodega aurrera', 'aurrera', 'superama', 'la comer', 'city market', 'heb', 'costco', 'sams', "sam's", '7 eleven', '7-eleven', 'restaurante', 'rest ', 'taqueria', 'tacos', 'rappi', 'uber eats', 'didi food', 'starbucks', 'cafe', 'panaderia', 'pizza', 'mcdonald', 'burger', 'kfc', 'carniceria', 'mercado', 'abarrotes', 'super ', 'supermercado', 'tortilleria', 'fruteria'],
  transporte: ['uber', 'didi', 'cabify', 'gasolina', 'gasolinera', 'pemex', 'shell', 'mobil', ' bp ', 'metro', 'metrobus', 'caseta', 'peaje', 'ado ', 'estacionamiento', 'parking', 'iave', 'televia', 'pase urbano', 'autobus', 'taxi', 'verificacion', 'llantera', 'refaccion'],
  servicios: ['cfe', 'telmex', 'izzi', 'totalplay', 'megacable', 'telcel', 'at&t', 'att ', 'movistar', 'bait', 'agua', 'sacmex', 'gas natural', 'naturgy', 'gas lp', 'internet', 'luz', 'telefono', 'recarga'],
  ocio: ['netflix', 'spotify', 'disney', 'hbo', 'max.com', 'prime video', 'youtube', 'cine', 'cinepolis', 'cinemex', 'steam', 'playstation', 'xbox', 'nintendo', 'ticketmaster', 'bar ', 'cerveceria', 'apple.com', 'google play', 'vix', 'crunchyroll', 'boletos'],
  salud: ['farmacia', 'similares', 'benavides', 'del ahorro', 'san pablo', 'hospital', 'doctor', 'medico', 'clinica', 'laboratorio', 'dentista', 'optica', 'consultorio', 'seguro de gastos'],
  educacion: ['colegiatura', 'escuela', 'universidad', 'udemy', 'coursera', 'platzi', 'libreria', 'papeleria', 'gandhi', 'inscripcion', 'utiles'],
  vivienda: ['renta', 'hipoteca', 'infonavit', 'mantenimiento', 'predial', 'home depot', 'ferreteria', 'mueble', 'condominio'],
  deudas: ['pago tarjeta', 'pago tdc', 'pago a tarjeta', 'prestamo', 'abono credito', 'fonacot', 'mensualidad', 'credito personal'],
  otros: ['amazon', 'mercado libre', 'mercadolibre', 'liverpool', 'coppel', 'elektra', 'shein', 'palacio de hierro', 'sears', 'suburbia', 'retiro cajero', 'retiro atm', 'comision'],
};
export const PALABRAS_INGRESO = { sueldo: ['nomina', 'sueldo', 'salario', 'pago de nomina'], otros_ingresos: ['deposito', 'spei recibido', 'transferencia recibida', 'abono', 'reembolso', 'devolucion'] };

const RUIDO = /\b(compra|pago|cargo|abono|spei|tdd|tdc|pos|tarjeta|ref|referencia|folio|aut|mx|mex|mexico|cdmx|sa de cv|s a|de|del|la|el|en|por|con|num|no)\b/g;

/** Palabra clave que representa un concepto (para aprender correcciones). */
export function palabraClave(concepto) {
  const n = normalizar(concepto).replace(/[0-9*#/\\._:-]+/g, ' ').replace(RUIDO, ' ').replace(/\s+/g, ' ').trim();
  return n.split(' ').filter((w) => w.length > 2).slice(0, 2).join(' ');
}

/** Categoría sugerida para un concepto. Primero las reglas aprendidas del usuario, luego las palabras por defecto. */
export function categorizar(concepto, tipo = 'gasto', reglas = {}) {
  const n = ` ${normalizar(concepto)} `;
  let mejor = null, largo = 0;
  for (const [palabra, cat] of Object.entries(reglas)) if (palabra && n.includes(palabra) && palabra.length > largo) { mejor = cat; largo = palabra.length; }
  if (mejor) {
    const esIngreso = Object.keys(PALABRAS_INGRESO).includes(mejor);
    if ((tipo === 'ingreso') === esIngreso) return mejor;
  }
  const dic = tipo === 'ingreso' ? PALABRAS_INGRESO : PALABRAS;
  for (const [cat, palabras] of Object.entries(dic)) for (const p of palabras) if (n.includes(p)) return cat;
  return tipo === 'ingreso' ? 'otros_ingresos' : 'otros';
}

/** Guarda la corrección del usuario como regla (modifica `reglas`). */
export function aprenderRegla(reglas, concepto, categoria) {
  const k = palabraClave(concepto);
  if (k) reglas[k] = categoria;
  return k;
}

// ---------------- Duplicados ----------------
const clave = (m) => `${m.fecha}|${(+m.monto).toFixed(2)}|${m.tipo}`;
/**
 * Marca duplicados: dentro del mismo archivo y contra lo ya registrado.
 * Exacto: misma fecha, monto, tipo y concepto. Posible: misma fecha, monto y tipo.
 */
export function marcarDuplicados(nuevos, existentes) {
  const exactos = new Set(existentes.map((m) => clave(m) + '|' + normalizar(m.nota || m.concepto)));
  const posibles = new Set(existentes.map(clave));
  const vistos = new Set();
  return nuevos.map((m) => {
    if (m.error) return { ...m, duplicado: null };
    const k = clave(m), kc = k + '|' + normalizar(m.concepto);
    let duplicado = null;
    if (exactos.has(kc)) duplicado = 'exacto';
    else if (vistos.has(kc)) duplicado = 'archivo';
    else if (posibles.has(k)) duplicado = 'posible';
    vistos.add(kc);
    return { ...m, duplicado };
  });
}

// ---------------- Exportar ----------------
// Evita inyección de fórmulas al abrir el CSV en Excel o Sheets.
const celda = (v) => {
  let s = String(v ?? '').replace(/[\r\n]+/g, ' ');
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s) && !/^[-+]?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export function movimientosACSV(movimientos, cuentas = [], nombreCat = (id) => id) {
  const nom = (id) => cuentas.find((c) => c.id === id)?.nombre || '';
  const enc = ['Fecha', 'Tipo', 'Categoría', 'Concepto', 'Cargo', 'Abono', 'Cuenta', 'Cuenta destino'];
  const filas = [...movimientos].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((m) => [
    fmtFecha(m.fecha), m.tipo, m.tipo === 'transferencia' ? '' : nombreCat(m.categoria), m.nota || '',
    m.tipo !== 'ingreso' ? m.monto.toFixed(2) : '', m.tipo === 'ingreso' ? m.monto.toFixed(2) : '', nom(m.cuentaId), nom(m.cuentaDestinoId),
  ]);
  return '\uFEFF' + [enc, ...filas].map((f) => f.map(celda).join(',')).join('\r\n');
}
