// Resumen del periodo de pago (modo quincena): ingreso, gastos, presupuesto y lo que queda.
import { hoyISO, redondear as r2, sumar } from './format.js';
import { periodoDesplazado } from './periodos.js';
import { netoDelUsuario } from './fiscal.js';
import { presupuestoVigente, gastoPorCategoria, sinCategoria } from './presupuesto.js';

export function ingresoPorPeriodo(e, cfg) {
  return r2(netoDelUsuario(e.config, cfg) + (+e.config.otrosIngresosFijos || 0));
}

/**
 * Ingreso variable: promedio de lo que entró en los 3 periodos anteriores al que se ve (solo los que tuvieron
 * ingresos). Sirve de base del presupuesto. Devuelve { promedio, periodos } o null si aún no hay historial.
 */
export function promedioPercibido(e, hoy = hoyISO(), desplazamiento = 0) {
  const sumas = [];
  for (let k = 1; k <= 3; k++) {
    const p = periodoDesplazado(e.config, hoy, desplazamiento - k);
    const s = sumar(e.movimientos.filter((m) => m.tipo === 'ingreso' && m.fecha >= p.inicio && m.fecha <= p.fin));
    if (s > 0) sumas.push(s);
  }
  return sumas.length ? { promedio: r2(sumas.reduce((a, x) => a + x, 0) / sumas.length), periodos: sumas.length } : null;
}

export function resumenPeriodo(e, cfg, hoy = hoyISO(), desplazamiento = 0) {
  const periodo = periodoDesplazado(e.config, hoy, desplazamiento);
  const base = ingresoPorPeriodo(e, cfg);
  const enP = (m) => m.fecha >= periodo.inicio && m.fecha <= periodo.fin;
  const variable = e.config.ingreso === 'variable';
  const percibido = sumar(e.movimientos.filter((m) => m.tipo === 'ingreso' && enP(m)));
  const sueldoRegistrado = sumar(e.movimientos.filter((m) => m.tipo === 'ingreso' && m.categoria === 'sueldo' && enP(m)));
  const extras = sumar(e.movimientos.filter((m) => m.tipo === 'ingreso' && m.categoria !== 'sueldo' && enP(m)));
  // Si registraste tu sueldo, se usa lo registrado; si no, se toma el sueldo configurado.
  // Sin ingreso fijo: solo cuenta lo que de verdad entró (no se supone ningún sueldo).
  const ingreso = variable ? r2(percibido) : r2((sueldoRegistrado > 0 ? Math.max(sueldoRegistrado, 0) + (+e.config.otrosIngresosFijos || 0) : base) + extras);
  const porCategoria = gastoPorCategoria(e.movimientos, periodo.inicio, periodo.fin);
  const gastos = r2(Object.values(porCategoria).reduce((a, b) => a + b, 0));
  const prom = variable ? promedioPercibido(e, hoy, desplazamiento) : null;
  const baseP = prom?.promedio || base;
  const presupuesto = presupuestoVigente(e, baseP);
  const queda = r2(ingreso - gastos);
  const esActual = desplazamiento === 0;
  return {
    periodo, ingreso, base: baseP, estimado: base, variable, percibido: r2(percibido), promedio: prom, extras: r2(extras), gastos, porCategoria, presupuesto, queda,
    sinCategoria: sinCategoria(e.movimientos, periodo.inicio, periodo.fin),
    porDia: esActual ? r2(Math.max(0, queda) / periodo.diasRestantes) : null,
  };
}
