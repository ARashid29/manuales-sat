// Facturas de los gastos: estado (por pedir, pedida, recibida) y datos opcionales. Funciones puras.

export const ESTADOS_FACTURA = {
  pedir: { nombre: 'Por pedir', accion: 'Ya la pedí', siguiente: 'pedida', opcion: 'Debo pedirla' },
  pedida: { nombre: 'Pedida', accion: 'Ya la tengo', siguiente: 'recibida', opcion: 'Ya la pedí, falta recibirla' },
  recibida: { nombre: 'Recibida', accion: null, siguiente: null, opcion: 'Ya la tengo' },
};

const texto = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max) : '');

/** Deja una factura con forma válida o devuelve null. */
export function normalizarFactura(f) {
  if (!f || typeof f !== 'object' || Array.isArray(f) || !Object.hasOwn(ESTADOS_FACTURA, f.estado)) return null;
  const limpia = { estado: f.estado };
  const emisor = texto(f.emisor, 80); if (emisor) limpia.emisor = emisor;
  const folio = texto(f.folio, 40).replace(/[^0-9A-Za-z-]/g, '').toUpperCase(); if (folio) limpia.folio = folio;
  if (f.deducible === true) limpia.deducible = true;
  return limpia;
}

/** Gastos con factura, del más reciente al más antiguo. */
export const gastosConFactura = (movimientos) => movimientos
  .filter((m) => m.tipo === 'gasto' && m.factura && ESTADOS_FACTURA[m.factura.estado])
  .sort((a, b) => b.fecha.localeCompare(a.fecha));

/** Filtra por estado, cuenta, mes ('aaaa-mm') y categoría. Un filtro vacío no filtra. */
export function filtrarFacturas(lista, { estado = '', cuenta = '', mes = '', categoria = '' } = {}) {
  return lista.filter((m) => (!estado || m.factura.estado === estado) && (!cuenta || m.cuentaId === cuenta)
    && (!mes || m.fecha.slice(0, 7) === mes) && (!categoria || m.categoria === categoria));
}

/** Cuántas y cuánto suman por estado, y cuánto es deducible. */
export function resumenFacturas(lista) {
  const r = { total: 0, deducible: 0 };
  for (const k of Object.keys(ESTADOS_FACTURA)) r[k] = { n: 0, monto: 0 };
  for (const m of lista) {
    const s = r[m.factura.estado]; s.n++; s.monto = Math.round((s.monto + m.monto) * 100) / 100;
    r.total = Math.round((r.total + m.monto) * 100) / 100;
    if (m.factura.deducible) r.deducible = Math.round((r.deducible + m.monto) * 100) / 100;
  }
  return r;
}

/** El SAT no acepta en efectivo las deducciones personales como las médicas: aviso si se pagó así. */
export const deducibleEnEfectivo = (m, cuentas) => !!m.factura?.deducible && cuentas.find((c) => c.id === m.cuentaId)?.tipo === 'efectivo';
