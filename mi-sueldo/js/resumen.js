// Resumen del periodo de pago (modo quincena): ingreso, gastos, presupuesto y lo que queda.
import { hoyISO, redondear as r2, sumar } from './format.js';
import { periodoDesplazado } from './periodos.js';
import { netoDelUsuario } from './fiscal.js';
import { presupuestoVigente, gastoPorCategoria, sinCategoria } from './presupuesto.js';

export function ingresoPorPeriodo(e, cfg) {
  return r2(netoDelUsuario(e.config, cfg) + (+e.config.otrosIngresosFijos || 0));
}

export function resumenPeriodo(e, cfg, hoy = hoyISO(), desplazamiento = 0) {
  const periodo = periodoDesplazado(e.config, hoy, desplazamiento);
  const base = ingresoPorPeriodo(e, cfg);
  const enP = (m) => m.fecha >= periodo.inicio && m.fecha <= periodo.fin;
  const sueldoRegistrado = sumar(e.movimientos.filter((m) => m.tipo === 'ingreso' && m.categoria === 'sueldo' && enP(m)));
  const extras = sumar(e.movimientos.filter((m) => m.tipo === 'ingreso' && m.categoria !== 'sueldo' && enP(m)));
  // Si registraste tu sueldo, se usa lo registrado; si no, se toma el sueldo configurado.
  const ingreso = r2((sueldoRegistrado > 0 ? Math.max(sueldoRegistrado, 0) + (+e.config.otrosIngresosFijos || 0) : base) + extras);
  const porCategoria = gastoPorCategoria(e.movimientos, periodo.inicio, periodo.fin);
  const gastos = r2(Object.values(porCategoria).reduce((a, b) => a + b, 0));
  const presupuesto = presupuestoVigente(e, base);
  const queda = r2(ingreso - gastos);
  const esActual = desplazamiento === 0;
  return {
    periodo, ingreso, base, extras: r2(extras), gastos, porCategoria, presupuesto, queda,
    sinCategoria: sinCategoria(e.movimientos, periodo.inicio, periodo.fin),
    porDia: esActual ? r2(Math.max(0, queda) / periodo.diasRestantes) : null,
  };
}
