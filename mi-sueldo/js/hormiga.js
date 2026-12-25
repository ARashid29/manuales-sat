// Gastos hormiga y suscripciones: lo pequeño y frecuente que suma mucho al año. Funciones puras.
import { sumarDias, redondear as r2, mesClave } from './format.js';
import { palabraClave } from './csv.js';
import { categoria } from './presupuesto.js';
import { costoMensualRecurrente } from './finanzas.js';

const claveDe = (m) => palabraClave(m.nota || '') || `cat:${m.categoria}`;
const nombreDe = (m, k) => (k.startsWith('cat:') ? categoria(m.categoria).nombre : (m.nota || k));

/**
 * Gastos pequeños (≤ umbral) que se repiten al menos `minVeces` en los últimos `dias`.
 * Devuelve [{ clave, nombre, veces, promedio, mensual, anual }], de mayor a menor costo anual.
 */
export function detectarHormiga(movimientos, hoy, { umbral = 150, minVeces = 4, dias = 30 } = {}) {
  const desde = sumarDias(hoy, -dias + 1);
  const grupos = Object.create(null);
  for (const m of movimientos) {
    if (m.tipo !== 'gasto' || m.monto > umbral || m.fecha < desde || m.fecha > hoy || m.recurrenteId) continue;
    if (['vivienda', 'deudas', 'ahorro', 'salud', 'educacion'].includes(m.categoria)) continue;
    const k = claveDe(m);
    (grupos[k] ||= { clave: k, nombre: nombreDe(m, k), veces: 0, total: 0, categoria: m.categoria }).veces++;
    grupos[k].total += m.monto;
  }
  return Object.values(grupos).filter((g) => g.veces >= minVeces).map((g) => {
    const mensual = g.total * 30 / dias;
    return { clave: g.clave, nombre: g.nombre, categoria: g.categoria, veces: g.veces, promedio: r2(g.total / g.veces), mensual: r2(mensual), anual: r2(mensual * 12) };
  }).sort((a, b) => b.anual - a.anual);
}

/**
 * Suscripciones: recurrentes de gasto + cargos con el mismo concepto y monto parecido (±5 %) en 2 o más meses distintos
 * dentro de los últimos 100 días.
 */
export function detectarSuscripciones(movimientos, recurrentes, hoy) {
  const res = recurrentes.filter((r) => !r.pausado && (r.tipo || 'gasto') === 'gasto' && ['ocio', 'servicios', 'otros', 'educacion'].includes(r.categoria))
    .map((r) => ({ clave: 'rec:' + r.id, nombre: r.nombre, monto: r.monto, mensual: r2(costoMensualRecurrente(r)), anual: r2(costoMensualRecurrente(r) * 12), origen: 'recurrente' }));
  const desde = sumarDias(hoy, -100);
  const grupos = Object.create(null);
  for (const m of movimientos) {
    if (m.tipo !== 'gasto' || m.fecha < desde || m.recurrenteId || !m.nota) continue;
    const k = palabraClave(m.nota); if (!k) continue;
    (grupos[k] ||= []).push(m);
  }
  for (const [k, ms] of Object.entries(grupos)) {
    const meses = new Set(ms.map((m) => mesClave(m.fecha)));
    if (meses.size < 2 || ms.length > meses.size + 1) continue; // cargos casi 1 por mes
    const prom = ms.reduce((a, m) => a + m.monto, 0) / ms.length;
    if (!ms.every((m) => Math.abs(m.monto - prom) <= prom * 0.05)) continue;
    if (res.some((r) => r.nombre.toLowerCase().includes(k))) continue;
    res.push({ clave: 'sus:' + k, nombre: ms[0].nota, monto: r2(prom), mensual: r2(prom), anual: r2(prom * 12), origen: 'detectada' });
  }
  return res.sort((a, b) => b.anual - a.anual);
}
