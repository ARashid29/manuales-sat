// Limpieza defensiva de datos que vienen de fuera (respaldos, presupuestos compartidos).
// Aunque toda vista escapa al pintar, aquí se normalizan tipos, ids y longitudes.

import { normalizarEstado as normalizarEstadoCuenta, MAX_ESTADOS } from './ppngi.js';
import { normalizarFactura } from './facturas.js';

const CAMPOS_ID = new Set(['id', 'cuentaId', 'cuentaDestinoId', 'categoria', 'metaId', 'deudaId', 'activo', 'objetivo', 'tipo', 'frecuencia', 'periodicidad']);
const RE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const IDS_PROHIBIDOS = new Set(['__proto__', 'constructor', 'prototype', 'hasOwnProperty', 'toString', 'valueOf', 'isPrototypeOf']);
export const idValido = (v) => typeof v === 'string' && RE_ID.test(v) && !IDS_PROHIBIDOS.has(v);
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
    if (CAMPOS_ID.has(clave)) return idValido(v) ? v : '';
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

// ---------- Esquema del estado: tipos, fechas, enumeraciones y límites ----------
const CLAVES_NUMERO = new Set(['monto', 'saldo', 'saldoInicial', 'limite', 'tasa', 'cat', 'pagoMinimo', 'diaPago', 'diaCorte', 'ahorrado', 'rendimiento', 'tope', 'pagadas', 'limiteCredito', 'diaLimite',
  'salario', 'otrosIngresosFijos', 'diaPagoMensual', 'miParte', 'antiguedadAnios', 'diasAguinaldo', 'primaVacacionalPct', 'ptuEstimada', 'ingreso', 'plazo', 'aportacion', 'aportacionEmpresa']);
const CLAVES_FECHA = new Set(['fecha', 'proxima', 'creada', 'creado', 'fechaAncla', 'ultimoRespaldo', 'inicio', 'vence']);
const RE_MES = /^(19|20)\d{2}-(0[1-9]|1[0-2])$/;
const TIPOS_CUENTA_OK = ['efectivo', 'debito', 'ahorro', 'credito'];
const num = (v, min, max, def = 0) => (Number.isFinite(+v) && +v >= min && +v <= max ? +v : def);

/** De dónde salió un movimiento importado (v1.13.0): archivo, página, renglón, texto original (≤ 200) y saldo. */
function normalizarOrigen(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const r = { renglon: Math.round(num(o.renglon, 1, 1e6, 1)) };
  if (typeof o.archivo === 'string') r.archivo = o.archivo.slice(0, 120);
  if ('pagina' in o) { const p = Math.round(num(o.pagina, 1, 10000, 0)); if (p) r.pagina = p; }
  if (typeof o.textoOriginal === 'string') r.textoOriginal = o.textoOriginal.slice(0, 200);
  if (Number.isFinite(+o.saldo) && o.saldo !== null && o.saldo !== '' && Math.abs(+o.saldo) <= 1e12) r.saldo = +o.saldo;
  return r;
}

/** Campos nuevos de cuentas (v1.8.0): tipo, rendimiento, compras a meses y plan de pagos. */
function normalizarCuenta(c) {
  if (!TIPOS_CUENTA_OK.includes(c.tipo)) c.tipo = 'efectivo';
  if ('rendimiento' in c) c.rendimiento = num(c.rendimiento, 0, 99.99);
  if ('tope' in c) c.tope = num(c.tope, 0, 1e12);
  if ('ultimoInteres' in c && !RE_MES.test(c.ultimoInteres || '')) delete c.ultimoInteres;
  if ('interesAuto' in c) c.interesAuto = c.interesAuto === true;
  // Caja de ahorro de plazo indefinido (v1.14.0)
  if ('disponibilidad' in c && !['libre', 'plazo', 'indefinido'].includes(c.disponibilidad)) c.disponibilidad = 'libre';
  for (const k of ['aportacion', 'aportacionEmpresa']) if (k in c) c[k] = num(c[k], 0, 1e9);
  if ('descuentoNomina' in c) c.descuentoNomina = c.descuentoNomina !== false;
  if ('cuentaOrigenId' in c && !idValido(c.cuentaOrigenId)) delete c.cuentaOrigenId;
  if ('ultimaAportacion' in c && !esFechaISO(c.ultimaAportacion)) delete c.ultimaAportacion;
  if ('comprasMeses' in c) {
    c.comprasMeses = Array.isArray(c.comprasMeses) ? c.comprasMeses.filter((x) => x && typeof x === 'object' && !Array.isArray(x)
      && num(x.monto, 0.01, 1e10, 0) > 0 && RE_MES.test(x.mesInicio || '')).slice(0, 100).map((x) => {
      const meses = Math.round(num(x.meses, 1, 120, 1));
      const o = { ...x, id: idValido(x.id) ? x.id : 'cm' + Math.random().toString(36).slice(2, 12), nombre: (typeof x.nombre === 'string' ? x.nombre : '').slice(0, 60), monto: +x.monto, meses, tasa: num(x.tasa, 0, 199), pagadas: Math.min(meses - 1, Math.round(num(x.pagadas, 0, 120))), incluida: x.incluida !== false };
      if ('movimientoId' in o && !idValido(o.movimientoId)) delete o.movimientoId; // gasto que la creó (v1.10.1)
      return o;
    }) : [];
  }
  // Estados de cuenta de la tarjeta (v1.18.0): fuente oficial del pago para no generar intereses
  if ('estados' in c) c.estados = Array.isArray(c.estados) ? c.estados.slice(0, MAX_ESTADOS).map(normalizarEstadoCuenta).filter(Boolean) : [];
  if ('plan' in c) {
    const p = c.plan;
    if (!p || typeof p !== 'object' || !RE_MES.test(p.desde || '') || !Array.isArray(p.pagos) || !p.pagos.length) delete c.plan;
    else p.pagos = p.pagos.slice(0, 120).map((v) => Math.round(num(v, 0, 1e10) * 100) / 100);
  }
}
const RE_FECHA = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?)?$/;
export const LIMITES = { movimientos: 100000, cuentas: 200, recurrentes: 500, metas: 200, deudas: 200, reducir: 500 };
const FRECUENCIAS_OK = ['semanal', 'catorcenal', 'quincenal', 'mensual', 'bimestral', 'trimestral', 'cuatrimestral', 'semestral', 'anual'];
const ENUMS = {
  periodicidad: ['diario', 'semanal', 'decenal', 'catorcenal', 'quincenal', 'mensual', 'bimestral', 'trimestral', 'cuatrimestral', 'semestral'],
  tipo: ['neto', 'bruto'], ingreso: ['fijo', 'variable'], modo: ['simple', 'detallado'], zona: ['general', 'zlfn'], objetivo: ['ahorrar', 'deudas', 'controlar'], estrategiaDeudas: ['avalancha', 'bola'],
};

export const esFechaISO = (v) => typeof v === 'string' && RE_FECHA.test(v);

/**
 * Convierte números y fechas por nombre de campo en todo el árbol (in situ).
 * Usa Object.keys y recorre los arreglos por índice: con for…in, Chrome tardaba ~12 veces más en perfiles grandes.
 */
function tipar(v, prof = 0) {
  if (prof > 12 || !v || typeof v !== 'object') return;
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { const x = v[i]; if (x && typeof x === 'object') tipar(x, prof + 1); } return; }
  const ks = Object.keys(v);
  for (let i = 0; i < ks.length; i++) {
    const k = ks[i], x = v[k];
    if (x === null) continue;
    if (typeof x === 'object') tipar(x, prof + 1);
    else if (CLAVES_NUMERO.has(k)) { if (typeof x !== 'number' || !Number.isFinite(x)) { const n = Number(x); v[k] = Number.isFinite(n) ? n : 0; } }
    else if (CLAVES_FECHA.has(k) && !esFechaISO(x)) v[k] = null;
  }
}

/**
 * Normaliza un estado de perfil contra el esquema de la app. Corrige o descarta lo inválido
 * para que ningún dato importado rompa el arranque ni llegue a la vista con un tipo inesperado.
 * base: un estadoInicial() con los valores por omisión.
 */
export function normalizarEstado(e, base) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) e = {};
  tipar(e);
  for (const [k, def] of Object.entries(base)) {
    const ok = Array.isArray(def) ? Array.isArray(e[k]) : def && typeof def === 'object' ? e[k] && typeof e[k] === 'object' && !Array.isArray(e[k]) : e[k] !== undefined;
    if (!ok) e[k] = structuredClone(def);
  }
  for (const k of Object.keys(base.config)) if (e.config[k] === undefined || e.config[k] === null) e.config[k] = base.config[k];
  for (const [k, vals] of Object.entries(ENUMS)) if (!vals.includes(e.config[k])) e.config[k] = base.config[k];
  for (const r of e.recurrentes) if (r && !FRECUENCIAS_OK.includes(r.frecuencia)) r.frecuencia = 'mensual';
  e.cuentas = e.cuentas.filter((c) => c && typeof c === 'object' && !Array.isArray(c));
  for (const c of e.cuentas) normalizarCuenta(c);
  if (!esFechaISO(e.config.fechaAncla)) e.config.fechaAncla = base.config.fechaAncla;
  e.config.diaPagoMensual = Math.min(31, Math.max(1, Math.round(e.config.diaPagoMensual) || 30));
  e.nombre = typeof e.nombre === 'string' && e.nombre ? e.nombre : base.nombre;
  e.configurado = e.configurado === true;
  if (!esFechaISO(e.creado)) e.creado = base.creado;
  for (const [k, max] of Object.entries(LIMITES)) e[k] = e[k].slice(0, max);
  const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  const conId = (x) => obj(x) && typeof x.id === 'string' && x.id !== '';
  e.cuentas = e.cuentas.filter(conId);
  if (!e.cuentas.length) e.cuentas = structuredClone(base.cuentas);
  e.movimientos = e.movimientos.filter((m) => conId(m) && esFechaISO(m.fecha) && m.monto > 0 && ['gasto', 'ingreso', 'transferencia'].includes(m.tipo));
  for (const m of e.movimientos) { if ('aportacionCaja' in m && m.aportacionCaja !== true) delete m.aportacionCaja; if ('confirmado' in m && m.confirmado !== true) delete m.confirmado; if ('obligacion' in m && !/^\d{4}-\d{2}-\d{2}$/.test(m.obligacion || '')) delete m.obligacion; if ('origen' in m) { const o = normalizarOrigen(m.origen); if (o) m.origen = o; else delete m.origen; } if ('sumadoAlPlan' in m && m.sumadoAlPlan !== true) delete m.sumadoAlPlan; if ('factura' in m) { const f = m.tipo === 'gasto' ? normalizarFactura(m.factura) : null; if (f) m.factura = f; else delete m.factura; } }
  e.recurrentes = e.recurrentes.filter((r) => conId(r) && r.monto > 0).map((r) => ({ ...r, proxima: esFechaISO(r.proxima) ? r.proxima : null }));
  e.metas = e.metas.filter((m) => conId(m) && m.monto > 0);
  e.deudas = e.deudas.filter((d) => conId(d) && d.saldo >= 0);
  for (const d of e.deudas) { if (d.diaPago) d.diaPago = Math.min(31, Math.max(1, Math.round(d.diaPago))); }
  if (!obj(e.presupuesto.porcentajes)) e.presupuesto.porcentajes = structuredClone(base.presupuesto.porcentajes);
  if (!obj(e.presupuesto.montos)) e.presupuesto.montos = {};
  // Montos y porcentajes del presupuesto: solo números finitos ≥ 0 con claves de id válidas
  for (const k of ['porcentajes', 'montos']) {
    const limpio = k === 'porcentajes' ? { ...base.presupuesto.porcentajes } : {};
    for (const [id, v] of Object.entries(e.presupuesto[k])) if (idValido(id)) limpio[id] = num(v, 0, k === 'porcentajes' ? 100 : 1e10, 0);
    e.presupuesto[k] = limpio;
  }
  for (const c of e.cuentas) { if ('diaLimite' in c) c.diaLimite = Math.round(num(c.diaLimite, 0, 31, 0)) || undefined; }
  if (!Array.isArray(e.familia.personas) || !e.familia.personas.length) e.familia.personas = structuredClone(base.familia.personas);
  e.familia.personas = e.familia.personas.filter((p) => typeof p === 'string').slice(0, 20);
  if (!Array.isArray(e.familia.compartidos)) e.familia.compartidos = [];
  if (!Array.isArray(e.retos.logros)) e.retos.logros = [];
  return e;
}
