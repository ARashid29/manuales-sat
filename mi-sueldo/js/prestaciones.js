// Prestaciones de ley (aguinaldo, prima vacacional, PTU), comparador de ahorro y escenarios. Funciones puras.
import { redondear as r2 } from './format.js';
import { isrMensual } from './fiscal.js';

export function diasVacaciones(anios, cfg) {
  const t = cfg.prestaciones.vacacionesPorAnio;
  if (anios < 1) return r2(t[0] * Math.max(0, anios), 1);
  return t[Math.min(Math.floor(anios), t.length) - 1];
}

/** ISR adicional por un ingreso extra gravado (método del Art. 96: se suma al ingreso del mes). */
export function isrAdicional(baseMensual, gravado, cfg) {
  if (gravado <= 0) return 0;
  return r2(isrMensual(baseMensual + gravado, cfg).isr - isrMensual(baseMensual, cfg).isr);
}

function conImpuesto(bruto, exentoUMA, brutoMensual, cfg) {
  const exento = Math.min(bruto, exentoUMA * cfg.uma.diaria);
  const gravado = Math.max(0, bruto - exento);
  const isr = isrAdicional(brutoMensual, gravado, cfg);
  return { bruto: r2(bruto), exento: r2(exento), gravado: r2(gravado), isr, neto: r2(bruto - isr) };
}

/** Aguinaldo: mínimo 15 días de salario, proporcional a los días trabajados en el año. */
export function aguinaldo(brutoMensual, cfg, { dias = 15, diasTrabajados = 365 } = {}) {
  const sd = brutoMensual / cfg.diasMes;
  return { ...conImpuesto(sd * dias * Math.min(365, diasTrabajados) / 365, cfg.prestaciones.aguinaldoExentoUMA, brutoMensual, cfg), salarioDiario: r2(sd), dias };
}

/** Prima vacacional: al menos 25 % del salario de los días de vacaciones. */
export function primaVacacional(brutoMensual, cfg, { anios = 1, pct = 25 } = {}) {
  const sd = brutoMensual / cfg.diasMes, dv = diasVacaciones(anios, cfg);
  return { ...conImpuesto(sd * dv * pct / 100, cfg.prestaciones.primaVacacionalExentaUMA, brutoMensual, cfg), diasVacaciones: dv };
}

/** PTU: el monto lo informa la empresa; aquí se aplica el tope de 3 meses de salario y el ISR estimado. */
export function ptu(montoEstimado, brutoMensual, cfg) {
  const tope = brutoMensual * 3;
  const monto = Math.min(montoEstimado || 0, tope);
  return { ...conImpuesto(monto, cfg.prestaciones.ptuExentaUMA, brutoMensual, cfg), tope: r2(tope), topado: (montoEstimado || 0) > tope };
}

/** Plan sugerido para un ingreso extra: deudas caras, fondo de emergencia, metas y un gusto. */
export function planIngresoExtra(monto, { deudaCara = 0, faltaFondo = 0, tieneMetas = false } = {}) {
  const plan = [];
  let resto = monto;
  const usar = (concepto, pct, tope, por) => {
    const v = r2(Math.min(resto, monto * pct, tope ?? Infinity));
    if (v > 0) { plan.push({ concepto, monto: v, porque: por }); resto = r2(resto - v); }
  };
  if (deudaCara > 0) usar('Pagar deudas caras', 0.5, deudaCara, 'Las deudas con intereses altos cuestan más de lo que gana cualquier ahorro.');
  if (faltaFondo > 0) usar('Fondo de emergencia', 0.3, faltaFondo, 'Te protege de imprevistos sin volver a endeudarte.');
  if (tieneMetas) usar('Tus metas de ahorro', 0.2, null, 'Acerca tus metas sin apretar tu quincena.');
  usar('Un gusto para ti', 0.1, null, 'Disfrutar también es parte del plan.');
  if (resto > 0) plan.push({ concepto: tieneMetas ? 'Más para tus metas' : 'Ahorro o inversión', monto: resto, porque: 'Lo que sobra trabaja para tu futuro.' });
  return plan;
}

/**
 * Comparador: valor futuro con aportaciones mensuales y capitalización mensual.
 * retencion: % anual de ISR retenido sobre el capital (si aplica).
 */
export function valorFuturo(inicial, mensual, meses, tasaAnual, retencion = 0) {
  const i = tasaAnual / 100 / 12, ret = retencion / 100 / 12;
  let s = +inicial || 0, aportado = s, interes = 0, isr = 0;
  for (let m = 0; m < meses; m++) {
    const g = s * i, rt = s * ret;
    s += g - rt + (+mensual || 0); interes += g; isr += rt; aportado += +mensual || 0;
  }
  return { final: r2(s), aportado: r2(aportado), rendimiento: r2(interes - isr), isr: r2(isr) };
}
