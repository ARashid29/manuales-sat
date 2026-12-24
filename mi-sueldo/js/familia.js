import { sanear, esFechaISO } from './sanear.js';
// Finanzas en pareja o familia: gastos compartidos, "quién le debe a quién" y presupuesto para compartir. Funciones puras.
import { redondear as r2 } from './format.js';

/** Saldo de cada persona: positivo = le deben, negativo = debe. */
export function balances(personas, movimientos, liquidaciones = []) {
  const b = Object.fromEntries(personas.map((p) => [p, 0]));
  for (const m of movimientos) {
    const c = m.compartido; if (!c || !c.entre?.length) continue;
    const parte = m.monto / c.entre.length;
    if (c.pagoPor in b) b[c.pagoPor] += m.monto;
    for (const p of c.entre) if (p in b) b[p] -= parte;
  }
  for (const l of liquidaciones) { if (l.de in b) b[l.de] += l.monto; if (l.a in b) b[l.a] -= l.monto; }
  for (const p of Object.keys(b)) b[p] = r2(b[p]);
  return b;
}

/** Pagos mínimos para quedar a mano: [{ de, a, monto }] */
export function quienDebe(bal) {
  const deudores = Object.entries(bal).filter(([, v]) => v < -0.005).map(([p, v]) => ({ p, v: -v })).sort((a, b) => b.v - a.v);
  const acreedores = Object.entries(bal).filter(([, v]) => v > 0.005).map(([p, v]) => ({ p, v })).sort((a, b) => b.v - a.v);
  const pagos = [];
  let i = 0, j = 0;
  while (i < deudores.length && j < acreedores.length) {
    const m = Math.min(deudores[i].v, acreedores[j].v);
    pagos.push({ de: deudores[i].p, a: acreedores[j].p, monto: r2(m) });
    deudores[i].v -= m; acreedores[j].v -= m;
    if (deudores[i].v < 0.005) i++;
    if (acreedores[j].v < 0.005) j++;
  }
  return pagos;
}

/** Datos del presupuesto que se comparten (sin movimientos ni cuentas). */
export function paquetePresupuesto(e, montos, ingreso) {
  return {
    app: 'mi-sueldo', tipo: 'presupuesto', v: 1, de: e.nombre, fecha: new Date().toISOString(),
    periodicidad: e.config.periodicidad, ingreso, porcentajes: { ...e.presupuesto.porcentajes }, montos: { ...montos },
  };
}
export function validarPaquetePresupuesto(p) {
  if (!p || p.app !== 'mi-sueldo' || p.tipo !== 'presupuesto' || !p.montos || typeof p.montos !== 'object') throw new Error('El archivo no es un presupuesto compartido de Mi Sueldo.');
  const limpio = sanear(p);
  // Solo montos numéricos no negativos y porcentajes entre 0 y 100.
  for (const k of Object.keys(limpio.montos)) { const v = Number(limpio.montos[k]); limpio.montos[k] = Number.isFinite(v) && v >= 0 ? v : 0; }
  limpio.porcentajes = limpio.porcentajes && typeof limpio.porcentajes === 'object' ? limpio.porcentajes : {};
  for (const k of Object.keys(limpio.porcentajes)) { const v = Number(limpio.porcentajes[k]); limpio.porcentajes[k] = Number.isFinite(v) ? Math.min(Math.max(v, 0), 100) : 0; }
  limpio.de = typeof limpio.de === 'string' && limpio.de ? limpio.de : 'Alguien';
  if (!esFechaISO(limpio.fecha)) limpio.fecha = null;
  for (const k of Object.keys(p)) delete p[k];
  Object.assign(p, limpio);
  return true;
}
